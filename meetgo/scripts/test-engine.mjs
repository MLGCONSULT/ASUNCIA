import assert from "node:assert/strict";
import { generateAll, generateForTL, pairCounts, coverage, simulateMonthsToFull } from "../lib/engine.js";
const members = [];
for (let i = 1; i <= 13; i++) members.push({ id: i, name: "M" + i, job: "", tl: i <= 3, active: true });
// tirage complet : tout le monde placé une seule fois
const r = generateAll({}, members, 4, "2027-01", []);
const all = r.groups.flatMap((g) => g.members);
assert.equal(new Set(all).size, 10); assert.equal(all.length, 10); assert.equal(r.groups.length, 3);
assert.ok(r.groups.every((g) => g.members.length >= 3 && g.members.length <= 4));
// beaucoup de membres : personne n'est laissé de côté, les groupes grossissent
const big = []; for (let i = 1; i <= 25; i++) big.push({ id: i, name: 'B' + i, job: '', tl: i <= 3, active: true });
const rb = generateAll({}, big, 4, '2027-01', []);
assert.equal(rb.groups.flatMap((g) => g.members).length, 22); assert.deepEqual(rb.pool, []);
assert.ok(Math.max(...rb.groups.map((g) => g.members.length)) - Math.min(...rb.groups.map((g) => g.members.length)) <= 1);
// 5 mois réalisés : aucune paire ne se répète tant qu'il reste des nouvelles
const months = {}; let k = 0;
for (const mk of ["2027-01", "2027-02", "2027-03"]) {
  const g = generateAll(months, members, 4, mk, []);
  months[mk] = { groups: g.groups.map((x) => ({ ...x, absent: [], status: "realise" })), unavailable: [] };
}
const c = pairCounts(months, "met", ""); const cv = coverage(members, c);
assert.ok(cv.met / cv.total > 0.5, "couverture après 3 mois : " + cv.met + "/" + cv.total);
// nouveau tirage d'un team leader : ne reprend que des membres libres, groupe différent
const m4 = { groups: r.groups.map((x) => ({ ...x, absent: [], status: "prevu" })), unavailable: [] };
const own = m4.groups[0].members.slice();
const ids = generateForTL({ "2027-04": m4 }, members, 4, "2027-04", m4.groups[0].tl);
const others = new Set(m4.groups.slice(1).flatMap((g) => g.members));
assert.ok(ids.every((i) => !others.has(i)), "ne prend jamais un membre d'un autre groupe");
assert.ok(ids.length > 0);
// le premier team leader sans groupe prend sa part, pas tout le reste
const only = { groups: [], unavailable: [] };
const first = generateForTL({ '2027-05': only }, members, 4, '2027-05', 1);
assert.equal(first.length, Math.ceil(10 / 3));
console.log("moteur OK · couverture 3 mois:", cv.met + "/" + cv.total, "· mois pour tout couvrir:", simulateMonthsToFull({}, members, 4, "2027-01"), "· regen TL:", own.join(",") + " -> " + ids.join(","));
