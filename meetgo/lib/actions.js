"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import crypto from "node:crypto";
import bcrypt from "bcryptjs";
import { q, tx } from "./db";
import { assertAccess, requireUser, startSession, endSession, canWrite } from "./auth";
import { loadClub } from "./data";
import { generateAll, generateForTL, shiftMonth } from "./engine";
import { syncClub } from "./sync";

const num = (v) => { const n = Number(v); if (!Number.isInteger(n)) throw new Error("Valeur invalide"); return n; };
const str = (v) => String(v ?? "").trim();
const monthOk = (m) => { if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(m)) throw new Error("Mois invalide"); return m; };

function back(fd, extra) {
  let b = str(fd.get("back"));
  if (!b.startsWith("/clubs/")) b = "/";
  if (extra) b += (b.includes("?") ? "&" : "?") + extra;
  return b;
}
function fail(fd, msg) { redirect(back(fd, "err=" + encodeURIComponent(msg))); }

/* ---------- Connexion ---------- */
export async function login(fd) {
  const email = str(fd.get("email")).toLowerCase(), pw = String(fd.get("password") ?? "");
  const r = await q("SELECT id, password_hash FROM users WHERE email=$1", [email]);
  const u = r.rows[0];
  const ok = u && u.password_hash && (await bcrypt.compare(pw, u.password_hash));
  if (!ok) redirect("/login?err=" + encodeURIComponent("Email ou mot de passe incorrect"));
  await startSession(u.id);
  redirect("/");
}
export async function logout() { endSession(); redirect("/login"); }

export async function acceptInvite(token, fd) {
  const pw = String(fd.get("password") ?? ""), pw2 = String(fd.get("password2") ?? "");
  const here = "/invite/" + encodeURIComponent(token);
  if (pw.length < 8) redirect(here + "?err=" + encodeURIComponent("8 caractères minimum"));
  if (pw !== pw2) redirect(here + "?err=" + encodeURIComponent("Les deux mots de passe sont différents"));
  const hash = await bcrypt.hash(pw, 10);
  const r = await q("UPDATE users SET password_hash=$1, invite_token=NULL WHERE invite_token=$2 RETURNING id", [hash, token]);
  if (!r.rows[0]) redirect("/login?err=" + encodeURIComponent("Lien d'invitation expiré ou déjà utilisé"));
  await startSession(r.rows[0].id);
  redirect("/");
}

/* ---------- Clubs (super admin) ---------- */
export async function createClub(fd) {
  const user = await requireUser();
  if (user.role !== "super") throw new Error("Accès refusé");
  const name = str(fd.get("name")); if (!name) redirect("/?err=" + encodeURIComponent("Nom du club requis"));
  const r = await q("INSERT INTO clubs(name) VALUES($1) RETURNING id", [name]);
  redirect("/clubs/" + r.rows[0].id + "?tab=membres");
}

/* ---------- Membres (animateur, super admin) ---------- */
export async function addMember(clubId, fd) {
  await assertAccess(clubId, "write");
  const name = str(fd.get("name")); if (!name) return fail(fd, "Nom requis");
  await q("INSERT INTO members(club_id, name, job) VALUES($1,$2,$3)", [clubId, name, str(fd.get("job"))]);
  revalidatePath("/clubs/" + clubId); redirect(back(fd));
}
export async function bulkAddMembers(clubId, fd) {
  await assertAccess(clubId, "write");
  const lines = String(fd.get("bulk") ?? "").split("\n").map((l) => l.trim()).filter(Boolean).slice(0, 300);
  for (const l of lines) {
    const p = l.split(/;|\t| - | — /);
    await q("INSERT INTO members(club_id, name, job) VALUES($1,$2,$3)", [clubId, p[0].trim(), (p[1] || "").trim()]);
  }
  revalidatePath("/clubs/" + clubId); redirect(back(fd));
}
async function memberOf(clubId, memberId) {
  const r = await q("SELECT id FROM members WHERE id=$1 AND club_id=$2", [memberId, clubId]);
  if (!r.rows[0]) throw new Error("Membre introuvable");
}
export async function setMemberFlag(clubId, memberId, flag, fd) {
  await assertAccess(clubId, "write"); await memberOf(clubId, memberId);
  const col = flag === "tl" ? "is_tl" : "active";
  await q(`UPDATE members SET ${col} = NOT ${col} WHERE id=$1`, [memberId]);
  revalidatePath("/clubs/" + clubId); redirect(back(fd));
}
export async function removeMember(clubId, memberId, fd) {
  await assertAccess(clubId, "write"); await memberOf(clubId, memberId);
  await q("DELETE FROM members WHERE id=$1", [memberId]);
  revalidatePath("/clubs/" + clubId); redirect(back(fd));
}
export async function setPerGroup(clubId, fd) {
  await assertAccess(clubId, "write");
  const n = num(fd.get("per_group")); if (n < 2 || n > 6) return fail(fd, "Entre 2 et 6");
  await q("UPDATE clubs SET per_group=$1 WHERE id=$2", [n, clubId]);
  revalidatePath("/clubs/" + clubId); redirect(back(fd));
}

/* ---------- Tirages ---------- */
export async function generateMonth(clubId, fd) {
  await assertAccess(clubId, "write");
  const month = monthOk(str(fd.get("month")));
  const data = await loadClub(clubId);
  const md = data.months[month] || { groups: [], unavailable: [] };
  const r = generateAll(data.months, data.members, data.club.per_group, month, md.unavailable);
  await tx(async (t) => {
    const old = (await t("SELECT tl_member_id, date, time, place FROM groups WHERE club_id=$1 AND month=$2", [clubId, month])).rows;
    await t("DELETE FROM groups WHERE club_id=$1 AND month=$2", [clubId, month]);
    for (const g of r.groups) {
      const prev = old.find((o) => o.tl_member_id === g.tl);
      const gid = (await t("INSERT INTO groups(club_id, month, tl_member_id, date, time, place) VALUES($1,$2,$3,$4,$5,$6) RETURNING id", [clubId, month, g.tl, prev?.date || "", prev?.time || "", prev?.place || ""])).rows[0].id;
      for (const mid of g.members) await t("INSERT INTO group_members(group_id, member_id) VALUES($1,$2)", [gid, mid]);
    }
  });
  revalidatePath("/clubs/" + clubId); redirect(back(fd));
}

// Génère plusieurs mois d'affilée (ex. un trimestre) : chaque mois tient compte des précédents.
export async function generatePeriod(clubId, fd) {
  await assertAccess(clubId, "write");
  const start = monthOk(str(fd.get("month")));
  const n = Math.min(Math.max(num(fd.get("count")) || 1, 1), 12);
  const data = await loadClub(clubId);
  const months = data.months;
  let done = 0, skipped = 0;
  for (let i = 0; i < n; i++) {
    const month = shiftMonth(start, i);
    const md = months[month] || { groups: [], unavailable: [] };
    if (md.groups.some((g) => g.status === "realise")) { skipped++; continue; }
    const r = generateAll(months, data.members, data.club.per_group, month, md.unavailable);
    await tx(async (t) => {
      const old = (await t("SELECT tl_member_id, date, time, place FROM groups WHERE club_id=$1 AND month=$2", [clubId, month])).rows;
      await t("DELETE FROM groups WHERE club_id=$1 AND month=$2", [clubId, month]);
      for (const g of r.groups) {
        const prev = old.find((o) => o.tl_member_id === g.tl);
        const gid = (await t("INSERT INTO groups(club_id, month, tl_member_id, date, time, place) VALUES($1,$2,$3,$4,$5,$6) RETURNING id", [clubId, month, g.tl, prev?.date || "", prev?.time || "", prev?.place || ""])).rows[0].id;
        for (const mid of g.members) await t("INSERT INTO group_members(group_id, member_id) VALUES($1,$2)", [gid, mid]);
      }
    });
    months[month] = { groups: r.groups.map((g) => ({ tl: g.tl, members: g.members.slice(), absent: [], status: "prevu" })), unavailable: md.unavailable };
    done++;
  }
  revalidatePath("/clubs/" + clubId);
  redirect(back(fd, "ok=" + encodeURIComponent(`${done} mois générés` + (skipped ? ` · ${skipped} ignoré(s) car déjà réalisés` : ""))));
}

export async function regenerateGroup(clubId, tlMemberId, fd) {
  const user = await requireUser();
  const month = monthOk(str(fd.get("month")));
  const own = user.role === "tl" && user.club_id === clubId && user.member_id === tlMemberId;
  if (!own && !canWrite(user, clubId)) throw new Error("Accès refusé");
  const data = await loadClub(clubId);
  const tl = data.members.find((m) => m.id === tlMemberId && m.tl && m.active);
  if (!tl) return fail(fd, "Team leader introuvable");
  const md = data.months[month] || { groups: [], unavailable: [] };
  const cur = md.groups.find((g) => g.tl === tlMemberId);
  if (cur && cur.status === "realise") return fail(fd, "Ce meet and go est déjà réalisé");
  const ids = generateForTL(data.months, data.members, data.club.per_group, month, tlMemberId);
  if (!ids.length) return fail(fd, "Aucun membre libre ce mois-ci");
  await tx(async (t) => {
    let gid = cur?.id;
    if (gid) { await t("DELETE FROM group_members WHERE group_id=$1", [gid]); await t("UPDATE groups SET status='prevu' WHERE id=$1", [gid]); }
    else gid = (await t("INSERT INTO groups(club_id, month, tl_member_id) VALUES($1,$2,$3) RETURNING id", [clubId, month, tlMemberId])).rows[0].id;
    for (const mid of ids) await t("INSERT INTO group_members(group_id, member_id) VALUES($1,$2)", [gid, mid]);
  });
  revalidatePath("/clubs/" + clubId); redirect(back(fd));
}

/* ---------- Édition des groupes (animateur, super admin) ---------- */
async function groupOf(clubId, groupId) {
  const r = await q("SELECT id, month FROM groups WHERE id=$1 AND club_id=$2", [groupId, clubId]);
  if (!r.rows[0]) throw new Error("Groupe introuvable");
  return r.rows[0];
}
export async function updateGroup(clubId, groupId, fd) {
  await assertAccess(clubId, "write"); await groupOf(clubId, groupId);
  const status = str(fd.get("status")); if (!["prevu", "realise", "annule"].includes(status)) throw new Error("Statut invalide");
  const date = str(fd.get("date")); if (date && !/^\d{4}-\d{2}-\d{2}$/.test(date)) return fail(fd, "Date invalide");
  const time = str(fd.get("time")); if (time && !/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) return fail(fd, "Heure invalide");
  await q("UPDATE groups SET date=$1, time=$2, place=$3, status=$4 WHERE id=$5", [date, time, str(fd.get("place")).slice(0, 200), status, groupId]);
  revalidatePath("/clubs/" + clubId); redirect(back(fd));
}
export async function setAttendance(clubId, groupId, memberId, fd) {
  await assertAccess(clubId, "write"); await groupOf(clubId, groupId);
  const v = str(fd.get("value"));
  if (!["prevu", "present", "absent"].includes(v)) throw new Error("Valeur invalide");
  // absent ne compte pas comme une rencontre (colonne absent lue par le moteur)
  await q("UPDATE group_members SET attendance=$1, absent=$2 WHERE group_id=$3 AND member_id=$4", [v, v === "absent", groupId, memberId]);
  revalidatePath("/clubs/" + clubId); redirect(back(fd));
}
export async function moveMember(clubId, memberId, fd) {
  await assertAccess(clubId, "write"); await memberOf(clubId, memberId);
  const month = monthOk(str(fd.get("month"))), target = str(fd.get("target"));
  await tx(async (t) => {
    await t("DELETE FROM group_members WHERE member_id=$1 AND group_id IN (SELECT id FROM groups WHERE club_id=$2 AND month=$3)", [memberId, clubId, month]);
    if (target !== "pool") {
      const g = (await t("SELECT id FROM groups WHERE id=$1 AND club_id=$2 AND month=$3", [num(target), clubId, month])).rows[0];
      if (!g) throw new Error("Groupe introuvable");
      await t("INSERT INTO group_members(group_id, member_id) VALUES($1,$2)", [g.id, memberId]);
    }
  });
  revalidatePath("/clubs/" + clubId); redirect(back(fd));
}
export async function toggleUnavailable(clubId, memberId, fd) {
  await assertAccess(clubId, "write"); await memberOf(clubId, memberId);
  const month = monthOk(str(fd.get("month")));
  const r = await q("DELETE FROM unavailable WHERE club_id=$1 AND month=$2 AND member_id=$3", [clubId, month, memberId]);
  if (!r.rowCount) await q("INSERT INTO unavailable(club_id, month, member_id) VALUES($1,$2,$3)", [clubId, month, memberId]);
  revalidatePath("/clubs/" + clubId); redirect(back(fd));
}

/* ---------- Accès : invitations ---------- */
export async function inviteUser(clubId, fd) {
  const user = await assertAccess(clubId, "write");
  const role = str(fd.get("role")), email = str(fd.get("email")).toLowerCase(), name = str(fd.get("name"));
  if (!/^\S+@\S+\.\S+$/.test(email)) return fail(fd, "Email invalide");
  if (!["admin", "tl"].includes(role)) throw new Error("Rôle invalide");
  if (role === "admin" && user.role !== "super") throw new Error("Seul le super administrateur crée un animateur");
  let memberId = null;
  if (role === "tl") {
    memberId = num(fd.get("member_id"));
    const m = (await q("SELECT id FROM members WHERE id=$1 AND club_id=$2 AND is_tl", [memberId, clubId])).rows[0];
    if (!m) return fail(fd, "Choisis un membre team leader");
  }
  if ((await q("SELECT 1 FROM users WHERE email=$1", [email])).rows[0]) return fail(fd, "Cet email a déjà un accès");
  const token = crypto.randomBytes(24).toString("hex");
  await q("INSERT INTO users(email, name, role, club_id, member_id, invite_token) VALUES($1,$2,$3,$4,$5,$6)", [email, name, role, clubId, memberId, token]);
  revalidatePath("/clubs/" + clubId); redirect(back(fd));
}
// Depuis la fiche d'un membre : crée l'accès « team leader » lié à ce membre.
export async function inviteTlFromMember(clubId, memberId, fd) {
  await assertAccess(clubId, "write");
  const email = str(fd.get("email")).toLowerCase();
  if (!/^\S+@\S+\.\S+$/.test(email)) return fail(fd, "Email invalide");
  const m = (await q("SELECT id, name FROM members WHERE id=$1 AND club_id=$2 AND is_tl", [memberId, clubId])).rows[0];
  if (!m) return fail(fd, "Ce membre n'est pas team leader");
  if ((await q("SELECT 1 FROM users WHERE email=$1", [email])).rows[0]) return fail(fd, "Cet email a déjà un accès");
  if ((await q("SELECT 1 FROM users WHERE member_id=$1 AND role='tl'", [memberId])).rows[0]) return fail(fd, "Ce team leader a déjà un accès");
  await q("INSERT INTO users(email, name, role, club_id, member_id, invite_token) VALUES($1,$2,'tl',$3,$4,$5)", [email, m.name, clubId, memberId, crypto.randomBytes(24).toString("hex")]);
  revalidatePath("/clubs/" + clubId); redirect(back(fd, "ok=" + encodeURIComponent("Invitation créée : lien dans l'onglet Accès")));
}
// Mot de passe perdu : l'ancien est supprimé et un nouveau lien d'invitation est généré.
export async function resetUser(clubId, userId, fd) {
  const me = await assertAccess(clubId, "write");
  const t = (await q("SELECT role FROM users WHERE id=$1 AND club_id=$2", [userId, clubId])).rows[0];
  if (!t || t.role === "super") throw new Error("Utilisateur introuvable");
  if (t.role === "admin" && me.role !== "super") throw new Error("Accès refusé");
  await q("UPDATE users SET password_hash=NULL, invite_token=$1 WHERE id=$2", [crypto.randomBytes(24).toString("hex"), userId]);
  revalidatePath("/clubs/" + clubId); redirect(back(fd, "ok=" + encodeURIComponent("Nouveau lien généré : copie-le ci-dessous et envoie-le")));
}
export async function revokeUser(clubId, userId, fd) {
  const me = await assertAccess(clubId, "write");
  const t = (await q("SELECT role FROM users WHERE id=$1 AND club_id=$2", [userId, clubId])).rows[0];
  if (!t) throw new Error("Utilisateur introuvable");
  if (t.role === "admin" && me.role !== "super") throw new Error("Accès refusé");
  await q("DELETE FROM users WHERE id=$1", [userId]);
  revalidatePath("/clubs/" + clubId); redirect(back(fd));
}

/* ---------- Synchronisation avec le CRM ---------- */
export async function syncClubNow(clubId, fd) {
  await assertAccess(clubId, "write");
  let msg;
  try { msg = "ok=" + encodeURIComponent("Synchronisé : " + (await syncClub(clubId)).note); }
  catch (e) { msg = "err=" + encodeURIComponent(e.message); }
  revalidatePath("/clubs/" + clubId); redirect(back(fd, msg));
}
export async function linkCrmClub(clubId, fd) {
  await assertAccess(clubId, "super");
  const code = str(fd.get("crm_club_code")) || null;
  await q("UPDATE clubs SET crm_club_code=$1 WHERE id=$2", [code, clubId]);
  if (!code) { revalidatePath("/clubs/" + clubId); redirect(back(fd)); }
  let msg;
  try { msg = "ok=" + encodeURIComponent("Club lié au CRM. " + (await syncClub(clubId)).note); }
  catch (e) { msg = "err=" + encodeURIComponent(e.message); }
  revalidatePath("/clubs/" + clubId); redirect(back(fd, msg));
}
