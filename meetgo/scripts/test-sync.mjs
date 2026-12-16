// Test de la logique de synchronisation sur une base Postgres locale (DATABASE_URL).
import assert from "node:assert/strict";
import pg from "pg";
import schemaSql from "./schema.mjs";
import { applyRows, tidy } from "../lib/sync.js";
assert.equal(tidy("PRÉVOT"), "Prévot"); assert.equal(tidy("MATOS DA COSTA"), "Matos da Costa"); assert.equal(tidy("Isabelle"), "Isabelle"); assert.equal(tidy("SAINT-JEAN D'ARC"), "Saint-Jean D'Arc");
const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });
await pool.query(schemaSql);
const run = (t, p) => pool.query(t, p);
const club = (await run("INSERT INTO clubs(name, crm_club_code) VALUES('TEST SYNC','x') RETURNING id")).rows[0].id;
for (const [n, j, tl] of [["Isabelle Patout", "AIA Paysage", true], ["Cyril Prévot", "Agent immobilier", false], ["Eric Delaplace", "Le Dharma du bonze", false], ["Ancien Membre", "X", false]])
  await run("INSERT INTO members(club_id,name,job,is_tl) VALUES($1,$2,$3,$4)", [club, n, j, tl]);
const id = (n) => `00000000-0000-0000-0000-00000000000${n}`;
const rows1 = [
  { id: id(1), prenom: "Isabelle", nom: "PATOUT", societe: "AIA PAYSAGE", status: "actif" },
  { id: id(2), prenom: "Cyril", nom: "PRÉVOT", societe: "Agent immobilier", status: "actif" },
  { id: id(3), prenom: "Eric", nom: "DELAPLACE", societe: "LE DHARMA DU BONZE", status: "en_attente" },
  { id: id(4), prenom: "Nouvelle", nom: "RECRUE", societe: "STUDIO PHOTO", status: "actif" },
];
let r = await applyRows(club, rows1, run);
assert.deepEqual([r.added, r.linked], [1, 3]);
let ms = (await run("SELECT name, job, is_tl, active, crm_id FROM members WHERE club_id=$1 ORDER BY name", [club])).rows;
assert.equal(ms.length, 5);                                  // aucun doublon
assert.ok(ms.find((m) => m.name === "Isabelle Patout").is_tl); // team leader conservé
assert.equal(ms.find((m) => m.name === "Nouvelle Recrue").job, "Studio Photo");
assert.equal(ms.find((m) => m.name === "Isabelle Patout").job, "AIA Paysage"); // société existante non écrasée
// 2e passage identique : rien ne change
r = await applyRows(club, rows1, run); assert.deepEqual([r.added, r.linked, r.updated, r.deactivated], [0, 0, 0, 0]);
// Eric résilié, la recrue disparaît du CRM : tous deux passent inactifs, rien n'est supprimé
const rows2 = [rows1[0], rows1[1], { ...rows1[2], status: "resilie" }];
r = await applyRows(club, rows2, run); assert.equal(r.deactivated, 2);
ms = (await run("SELECT name, active FROM members WHERE club_id=$1", [club])).rows;
assert.equal(ms.length, 5);
assert.equal(ms.find((m) => m.name === "Eric Delaplace").active, false);
assert.equal(ms.find((m) => m.name === "Nouvelle Recrue").active, false);
assert.equal(ms.find((m) => m.name === "Ancien Membre").active, true);   // non lié au CRM : intact
// Un statut qui ne change pas ne réactive pas ce que l'animateur a mis inactif à la main
await run("UPDATE members SET active=false WHERE club_id=$1 AND name='Cyril Prévot'", [club]);
r = await applyRows(club, rows2, run);
assert.equal((await run("SELECT active FROM members WHERE club_id=$1 AND name='Cyril Prévot'", [club])).rows[0].active, false);
// Eric repasse actif au CRM : il est réactivé
r = await applyRows(club, [rows1[0], rows1[1], rows1[2]], run);
assert.equal((await run("SELECT active FROM members WHERE club_id=$1 AND name='Eric Delaplace'", [club])).rows[0].active, true);
// Sécurité : un CRM vide ne désactive personne
await assert.rejects(() => applyRows(club, [], run), /annulée par sécurité/);
await run("DELETE FROM clubs WHERE id=$1", [club]);
await pool.end();
console.log("synchro OK");
