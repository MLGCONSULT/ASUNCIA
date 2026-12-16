// Synchronisation des membres d'un club depuis le CRM (vue en lecture seule koos_go_members_v).
// La synchro ne touche jamais aux team leaders, aux groupes ni aux statuts des meet and go.
import pg from "pg";
import crypto from "node:crypto";
import { q, tx } from "./db.js";

const g = globalThis;
function crmPool() {
  const url = process.env.CRM_DATABASE_URL;
  if (!url) throw new Error("CRM_DATABASE_URL manquant");
  return (g.__mgCrm ||= new pg.Pool({ connectionString: url, max: 2, ssl: /localhost|127\.0\.0\.1/.test(url) ? false : { rejectUnauthorized: false } }));
}

export async function listCrmClubs() {
  const r = await crmPool().query("SELECT c.code AS club_code, c.label AS club_label, (SELECT count(*)::int FROM public.koos_go_members_v m WHERE m.club_code=c.code) AS n FROM public.koos_go_clubs_v c ORDER BY c.sort_order, c.label");
  return r.rows;
}
async function fetchCrmRows(code) {
  const r = await crmPool().query("SELECT id, club_code, prenom, nom, societe, status, email, club_role FROM public.koos_go_members_v WHERE club_code = $1", [code]);
  return r.rows;
}

const SMALL = new Set(["da", "de", "du", "des", "la", "le", "van", "von", "di", "del"]);
// Met en forme les textes saisis en MAJUSCULES dans le CRM, sans toucher à ceux déjà bien écrits.
export function tidy(s) {
  s = String(s ?? "").trim().replace(/\s+/g, " ");
  if (!s || s !== s.toUpperCase()) return s;
  return s.toLowerCase().replace(/(^|[\s\-'’])(\p{L})/gu, (m, sep, ch, off, str) => {
    const word = str.slice(off + sep.length).split(/[\s\-'’]/)[0];
    return sep + (off > 0 && SMALL.has(word) ? ch : ch.toUpperCase());
  });
}
export const norm = (s) => String(s ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/\s+/g, " ").trim();
const live = (status) => status !== "resilie" && status !== "archive";

// Crée l'accès « animateur » (rôle admin) quand un membre devient animateur / co-animateur au CRM.
// Une seule fois par changement de rôle : si l'accès est retiré à la main, il n'est pas recréé.
async function ensureAnimateur(run, clubId, memberId, name, r, previousRole) {
  if (!r.club_role || !r.email || !live(r.status) || previousRole === r.club_role) return false;
  const email = String(r.email).trim().toLowerCase();
  if (!/^\S+@\S+\.\S+$/.test(email)) return false;
  if ((await run("SELECT 1 FROM users WHERE email=$1", [email])).rows[0]) return false;
  await run("INSERT INTO users(email, name, role, club_id, member_id, invite_token) VALUES($1,$2,'admin',$3,$4,$5)", [email, name, clubId, memberId, crypto.randomBytes(24).toString("hex")]);
  return true;
}

// rows : lignes du CRM pour ce club. Exportée pour les tests.
export async function applyRows(clubId, rows, run) {
  const existing = (await run("SELECT id, name, job, active, crm_id, crm_status, club_role, club_role_manual FROM members WHERE club_id=$1", [clubId])).rows;
  const linkedCount = existing.filter((m) => m.crm_id).length;
  if (!rows.length && linkedCount) throw new Error("Le CRM ne renvoie aucun membre pour ce club : synchronisation annulée par sécurité.");
  const res = { added: 0, updated: 0, deactivated: 0, linked: 0, animateurs: 0 };
  const seen = new Set();
  for (const r of rows) {
    const name = (tidy(r.prenom) + " " + tidy(r.nom)).trim();
    const m = existing.find((x) => x.crm_id === r.id) || existing.find((x) => !x.crm_id && !seen.has(x.id) && norm(x.name) === norm(name));
    if (!m) {
      const ins = await run("INSERT INTO members(club_id, name, job, active, crm_id, crm_status, club_role, email) VALUES($1,$2,$3,$4,$5,$6,$7,$8) RETURNING id", [clubId, name, tidy(r.societe), live(r.status), r.id, r.status, r.club_role || null, r.email || null]);
      res.added++;
      if (await ensureAnimateur(run, clubId, ins.rows[0].id, name, r, null)) res.animateurs++;
      continue;
    }
    seen.add(m.id);
    const wasLinked = !!m.crm_id;
    let active = m.active;
    if (!live(r.status) && (m.crm_status !== r.status || !wasLinked)) active = false;
    else if (live(r.status) && wasLinked && m.crm_status !== r.status) active = true;
    const job = m.job || tidy(r.societe);
    const role = m.club_role_manual ? (m.club_role || null) : (r.club_role || null);
    const changed = !wasLinked || name !== m.name || job !== m.job || active !== m.active || r.status !== m.crm_status || role !== (m.club_role || null);
    if (changed) {
      await run("UPDATE members SET name=$1, job=$2, active=$3, crm_id=$4, crm_status=$5, club_role=$6, email=$7 WHERE id=$8", [name, job, active, r.id, r.status, role, r.email || null, m.id]);
      if (await ensureAnimateur(run, clubId, m.id, name, r, m.club_role)) res.animateurs++;
      if (!wasLinked) res.linked++; else res.updated++;
      if (m.active && !active) res.deactivated++;
    }
  }
  const crmIds = new Set(rows.map((r) => r.id));
  for (const m of existing) {
    if (m.crm_id && !crmIds.has(m.crm_id) && m.active) {
      await run("UPDATE members SET active=false, crm_status='absent' WHERE id=$1", [m.id]);
      res.deactivated++;
    }
  }
  return res;
}

export async function syncClub(clubId) {
  const club = (await q("SELECT id, name, crm_club_code FROM clubs WHERE id=$1", [clubId])).rows[0];
  if (!club?.crm_club_code) throw new Error("Ce club n'est pas lié au CRM");
  const rows = await fetchCrmRows(club.crm_club_code);
  const res = await tx(async (run) => {
    const r = await applyRows(clubId, rows, run);
    const note = `${rows.length} membres au CRM · ${r.added} ajoutés, ${r.linked} rattachés, ${r.updated} mis à jour, ${r.deactivated} désactivés${r.animateurs ? `, ${r.animateurs} accès animateur créés` : ""}`;
    await run("UPDATE clubs SET last_sync_at=now(), last_sync_note=$1 WHERE id=$2", [note, clubId]);
    return { ...r, note };
  });
  return res;
}

const CLUB_NAMES = {
  draguignan: "Draguignan", frejus: "Fréjus", hyeres: "Hyères", "la-farlede": "La Farlède", "la-garde": "La Garde",
  "la-seyne-sur-mer": "La Seyne-sur-Mer", "saint-tropez": "Golfe de Saint-Tropez", "six-fours": "Six-Fours",
  "toulon-centre": "Toulon Centre", vidauban: "Vidauban",
};

// Crée dans Koos & Go tous les clubs actifs du CRM qui n'existent pas encore.
export async function ensureClubs() {
  const crm = (await crmPool().query("SELECT code AS club_code, label AS club_label FROM public.koos_go_clubs_v WHERE is_active")).rows;
  const clubs = (await q("SELECT id, name, crm_club_code FROM clubs")).rows;
  const created = [];
  for (const c of crm) {
    if (clubs.some((x) => x.crm_club_code === c.club_code)) continue;
    const display = CLUB_NAMES[c.club_code] || tidy(c.club_label);
    const name = "KOOS " + display;
    const twin = clubs.find((x) => !x.crm_club_code && norm(x.name) === norm(name)); // club saisi à la main
    if (twin) { await q("UPDATE clubs SET crm_club_code=$1 WHERE id=$2", [c.club_code, twin.id]); twin.crm_club_code = c.club_code; continue; }
    const r = await q("INSERT INTO clubs(name, crm_club_code) VALUES($1,$2) RETURNING id", [name, c.club_code]);
    clubs.push({ id: r.rows[0].id, name, crm_club_code: c.club_code });
    created.push(name);
  }
  return created;
}

export async function syncAll() {
  const out = [];
  let created = [];
  try { created = await ensureClubs(); } catch (e) { out.push({ error: e.message }); }
  const clubs = (await q("SELECT id, name FROM clubs WHERE crm_club_code IS NOT NULL ORDER BY id")).rows;
  for (const c of clubs) {
    try { out.push({ club: c.name, ...(await syncClub(c.id)) }); }
    catch (e) { out.push({ club: c.name, error: e.message }); }
  }
  await q("INSERT INTO app_state(key, value) VALUES('last_sync', $1) ON CONFLICT (key) DO UPDATE SET value=EXCLUDED.value", [String(Date.now())]);
  return { created, clubs: out };
}

// Synchro à l'ouverture de l'appli : si la dernière date de plus de 10 minutes, on la relance.
// Un changement fait dans le CRM apparaît donc dès que quelqu'un ouvre Koos & Go, sans attendre la nuit.
export async function maybeSync(maxAgeMs = 10 * 60 * 1000) {
  if (!process.env.CRM_DATABASE_URL) return null;
  const now = Date.now();
  // Réserve le créneau d'abord : une seule ouverture déclenche la synchro, les autres passent leur chemin.
  const r = await q(
    `INSERT INTO app_state(key, value) VALUES('last_sync', $1)
     ON CONFLICT (key) DO UPDATE SET value=EXCLUDED.value WHERE app_state.value::bigint < $2 RETURNING value`,
    [String(now), now - maxAgeMs]);
  if (!r.rows[0]) return null;
  try { return await syncAll(); } catch { return null; }
}
