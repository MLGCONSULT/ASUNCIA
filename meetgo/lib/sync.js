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

const CLUB_NAMES = {
  draguignan: "Draguignan", frejus: "Fréjus", hyeres: "Hyères", "la-farlede": "La Farlède", "la-garde": "La Garde",
  "la-seyne-sur-mer": "La Seyne-sur-Mer", "saint-tropez": "Golfe de Saint-Tropez", "six-fours": "Six-Fours",
  "toulon-centre": "Toulon Centre", vidauban: "Vidauban",
};

// Crée dans Koos & Go les clubs du CRM qui n'existent pas encore (au moins un membre non résilié).
export async function ensureClubs() {
  const crm = (await crmPool().query("SELECT club_code, club_label FROM public.koos_go_members_v WHERE status NOT IN ('resilie','archive') GROUP BY 1,2")).rows;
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
