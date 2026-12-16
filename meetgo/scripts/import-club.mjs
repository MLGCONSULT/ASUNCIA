// Usage : DATABASE_URL=... node scripts/import-club.mjs chemin/vers/club.json
// Format : { "club": "KOOS Hyères", "members": [{ "name": "Prénom Nom", "job": "Société ou métier", "tl": false }] }
// Le fichier contient des données de personnes : ne le versionne jamais dans git.
import fs from "node:fs";
import pg from "pg";
import schemaSql from "./schema.mjs";
const file = process.argv[2];
if (!file) { console.error("Usage : node scripts/import-club.mjs club.json"); process.exit(1); }
const data = JSON.parse(fs.readFileSync(file, "utf8"));
const url = process.env.DATABASE_URL; if (!url) { console.error("DATABASE_URL manquant"); process.exit(1); }
const local = /localhost|127\.0\.0\.1/.test(url);
const pool = new pg.Pool({ connectionString: url, ssl: local ? false : { rejectUnauthorized: false } });
const c = await pool.connect();
try {
  await c.query(schemaSql);
  await c.query("BEGIN");
  if ((await c.query("SELECT 1 FROM clubs WHERE name=$1", [data.club])).rows[0]) throw new Error("Le club « " + data.club + " » existe déjà");
  const clubId = (await c.query("INSERT INTO clubs(name) VALUES($1) RETURNING id", [data.club])).rows[0].id;
  for (const m of data.members) await c.query("INSERT INTO members(club_id, name, job, is_tl, active) VALUES($1,$2,$3,$4,$5)", [clubId, m.name, m.job || "", !!m.tl, m.active !== false]);
  await c.query("COMMIT");
  console.log("Club importé :", data.club, "·", data.members.length, "membres ·", data.members.filter((m) => m.tl).length, "team leaders · id", clubId);
} catch (e) { await c.query("ROLLBACK"); console.error("Échec :", e.message); process.exitCode = 1; } finally { c.release(); await pool.end(); }
