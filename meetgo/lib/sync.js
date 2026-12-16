// Synchronisation des membres d'un club depuis le CRM (vue en lecture seule koos_go_members_v).
// La synchro ne touche jamais aux team leaders, aux groupes ni aux statuts des meet and go.
import pg from "pg";
import { q, tx } from "./db.js";

const g = globalThis;
function crmPool() {
  const url = process.env.CRM_DATABASE_URL;
  if (!url) throw new Error("CRM_DATABASE_URL manquant");
  return (g.__mgCrm ||= new pg.Pool({ connectionString: url, max: 2, ssl: /localhost|127\.0\.0\.1/.test(url) ? false : { rejectUnauthorized: false } }));
}

export async function listCrmClubs() {
  const r = await crmPool().query("SELECT club_code, club_label, count(*)::int AS n FROM public.koos_go_members_v GROUP BY 1,2 ORDER BY 2");
  return r.rows;
}
async function fetchCrmRows(code) {
  const r = await crmPool().query("SELECT id, club_code, prenom, nom, societe, status FROM public.koos_go_members_v WHERE club_code = $1", [code]);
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

// rows : lignes du CRM pour ce club. Exportée pour les tests.
export async function applyRows(clubId, rows, run) {
  const existing = (await run("SELECT id, name, job, active, crm_id, crm_status FROM members WHERE club_id=$1", [clubId])).rows;
  const linkedCount = existing.filter((m) => m.crm_id).length;
  if (!rows.length && linkedCount) throw new Error("Le CRM ne renvoie aucun membre pour ce club : synchronisation annulée par sécurité.");
  const res = { added: 0, updated: 0, deactivated: 0, linked: 0 };
  const seen = new Set();
  for (const r of rows) {
    const name = (tidy(r.prenom) + " " + tidy(r.nom)).trim();
    const m = existing.find((x) => x.crm_id === r.id) || existing.find((x) => !x.crm_id && !seen.has(x.id) && norm(x.name) === norm(name));
    if (!m) {
      await run("INSERT INTO members(club_id, name, job, active, crm_id, crm_status) VALUES($1,$2,$3,$4,$5,$6)", [clubId, name, tidy(r.societe), live(r.status), r.id, r.status]);
      res.added++; continue;
    }
    seen.add(m.id);
    const wasLinked = !!m.crm_id;
    let active = m.active;
    if (!live(r.status) && (m.crm_status !== r.status || !wasLinked)) active = false;
    else if (live(r.status) && wasLinked && m.crm_status !== r.status) active = true;
    const job = m.job || tidy(r.societe);
    const changed = !wasLinked || name !== m.name || job !== m.job || active !== m.active || r.status !== m.crm_status;
    if (changed) {
      await run("UPDATE members SET name=$1, job=$2, active=$3, crm_id=$4, crm_status=$5 WHERE id=$6", [name, job, active, r.id, r.status, m.id]);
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
    const note = `${rows.length} membres au CRM · ${r.added} ajoutés, ${r.linked} rattachés, ${r.updated} mis à jour, ${r.deactivated} désactivés`;
    await run("UPDATE clubs SET last_sync_at=now(), last_sync_note=$1 WHERE id=$2", [note, clubId]);
    return { ...r, note };
  });
  return res;
}

export async function syncAll() {
  const clubs = (await q("SELECT id, name FROM clubs WHERE crm_club_code IS NOT NULL ORDER BY id")).rows;
  const out = [];
  for (const c of clubs) {
    try { out.push({ club: c.name, ...(await syncClub(c.id)) }); }
    catch (e) { out.push({ club: c.name, error: e.message }); }
  }
  return out;
}
