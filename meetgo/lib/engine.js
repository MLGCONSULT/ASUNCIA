// Moteur de tirage : fonctions pures, sans accès base de données.
// members : [{id, name, job, tl, active}]
// months  : { "2027-01": { groups: [{tl, members:[], absent:[], status}], unavailable:[] } }

export function pk(a, b) { return a < b ? a + "|" + b : b + "|" + a; }

function shuffle(a) {
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

// mode "met" : groupes réalisés ; "plan" : réalisés + prévus. Les absents ne comptent pas.
export function pairCounts(months, mode, skipKey) {
  const c = {};
  for (const k of Object.keys(months)) {
    if (k === skipKey) continue;
    for (const g of months[k].groups) {
      if (g.status === "annule") continue;
      if (mode === "met" && g.status !== "realise") continue;
      const ppl = [g.tl, ...g.members].filter((id) => !g.absent.includes(id));
      for (let i = 0; i < ppl.length; i++) for (let j = i + 1; j < ppl.length; j++) {
        const key = pk(ppl[i], ppl[j]); c[key] = (c[key] || 0) + 1;
      }
    }
  }
  return c;
}

function lastMonthOf(months, id, skipKey) {
  let best = "";
  for (const k of Object.keys(months)) {
    if (k === skipKey) continue;
    for (const g of months[k].groups) {
      if (g.status !== "annule" && g.members.includes(id) && k > best) best = k;
    }
  }
  return best;
}

function rank(months, cand, counts, monthKey) {
  const tot = {};
  cand.forEach((m) => { tot[m.id] = 0; });
  for (const k of Object.keys(counts)) for (const id of k.split("|").map(Number)) if (tot[id] !== undefined) tot[id] += counts[k];
  return shuffle(cand.slice()).sort((a, b) => {
    const la = lastMonthOf(months, a.id, monthKey), lb = lastMonthOf(months, b.id, monthKey);
    if (la !== lb) return la < lb ? -1 : 1; // jamais invité, puis le plus ancien
    return tot[a.id] - tot[b.id];
  });
}

// Tirage complet du mois : tous les team leaders, tous les membres disponibles sont placés.
export function generateAll(months, members, perGroup, monthKey, unavailable = []) {
  const tls = members.filter((m) => m.active && m.tl);
  const cand = members.filter((m) => m.active && !m.tl && !unavailable.includes(m.id));
  if (!tls.length) return { groups: [], pool: cand.map((m) => m.id) };
  const counts = pairCounts(months, "plan", monthKey);
  const ranked = rank(months, cand, counts, monthKey);
  // Tous les membres disponibles sont tirés : les groupes sont équilibrés, certains comptent un membre de plus.
  const chosen = shuffle(ranked.map((m) => m.id));
  const pool = [];
  const n = tls.length;
  const groups = tls.map((t) => ({ tl: t.id, members: [] }));
  chosen.forEach((id, i) => groups[i % n].members.push(id));
  const cost = () => {
    let s = 0;
    for (const g of groups) {
      const ppl = [g.tl, ...g.members];
      for (let i = 0; i < ppl.length; i++) for (let j = i + 1; j < ppl.length; j++) {
        const x = counts[pk(ppl[i], ppl[j])] || 0; s += x * x * 10 + x;
      }
    }
    return s;
  };
  let best = cost();
  for (let it = 0; it < 6000 && best > 0 && n > 1; it++) {
    const a = Math.floor(Math.random() * n), b = Math.floor(Math.random() * n);
    if (a === b || !groups[a].members.length || !groups[b].members.length) continue;
    const ia = Math.floor(Math.random() * groups[a].members.length), ib = Math.floor(Math.random() * groups[b].members.length);
    const t = groups[a].members[ia];
    groups[a].members[ia] = groups[b].members[ib]; groups[b].members[ib] = t;
    const c2 = cost();
    if (c2 <= best) best = c2; else { groups[b].members[ib] = groups[a].members[ia]; groups[a].members[ia] = t; }
  }
  return { groups, pool };
}

// Nouveau tirage pour un seul team leader, parmi les membres encore libres ce mois-ci.
// Ses membres actuels passent en dernier choix : le tirage change s'il existe une alternative.
export function generateForTL(months, members, perGroup, monthKey, tlId) {
  const md = months[monthKey] || { groups: [], unavailable: [] };
  const own = (md.groups.find((g) => g.tl === tlId) || { members: [] }).members;
  const taken = new Set();
  md.groups.forEach((g) => { if (g.tl !== tlId) g.members.forEach((id) => taken.add(id)); });
  const cand = members.filter((m) => m.active && !m.tl && !taken.has(m.id) && !(md.unavailable || []).includes(m.id));
  // Ce team leader prend sa part équitable des membres encore libres ; le dernier à tirer prend tous ceux qui restent.
  const pending = members.filter((m) => m.active && m.tl && m.id !== tlId && !md.groups.some((g) => g.tl === m.id)).length;
  const share = Math.ceil(cand.length / (pending + 1));
  const counts = pairCounts(months, "plan", monthKey);
  const ranked = rank(months, cand, counts, monthKey);
  const fresh = ranked.filter((m) => !own.includes(m.id));
  const old = ranked.filter((m) => own.includes(m.id));
  const order = fresh.concat(old);
  const chosen = [];
  const remaining = order.slice();
  while (chosen.length < share && remaining.length) {
    const window = remaining.slice(0, Math.min(remaining.length, share + 3));
    let bestI = 0, bestC = Infinity;
    window.forEach((m, i) => {
      let c = 0;
      for (const o of [tlId, ...chosen.map((x) => x.id)]) { const x = counts[pk(o, m.id)] || 0; c += x * x * 10 + x; }
      c += i * 0.5 + Math.random() * 0.4;
      if (c < bestC) { bestC = c; bestI = i; }
    });
    chosen.push(window[bestI]);
    remaining.splice(remaining.indexOf(window[bestI]), 1);
  }
  return chosen.map((m) => m.id);
}

// Cible de couverture : toutes les paires actives sauf team leader / team leader.
export function targetPairs(members) {
  const act = members.filter((m) => m.active), out = [];
  for (let i = 0; i < act.length; i++) for (let j = i + 1; j < act.length; j++) {
    if (act[i].tl && act[j].tl) continue;
    out.push(pk(act[i].id, act[j].id));
  }
  return out;
}
export function coverage(members, counts) {
  const t = targetPairs(members);
  return { met: t.filter((k) => counts[k]).length, total: t.length };
}

export function shiftMonth(k, n) {
  const [y, m] = k.split("-").map(Number); const d = new Date(y, m - 1 + n, 1);
  return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0");
}
export function monthLabel(k) {
  const [y, m] = k.split("-").map(Number);
  const s = new Date(y, m - 1, 1).toLocaleDateString("fr-FR", { month: "long", year: "numeric" });
  return s.charAt(0).toUpperCase() + s.slice(1);
}
export function nextMonthKey() { const d = new Date(); return shiftMonth(d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0"), 1); }

// Nombre de mois avant que tout le monde se soit rencontré, en simulant les tirages à venir.
export function simulateMonthsToFull(months, members, perGroup, startKey) {
  if (!members.some((m) => m.active && m.tl) || !members.some((m) => m.active && !m.tl)) return null;
  const copy = JSON.parse(JSON.stringify(months));
  let k = startKey;
  for (let step = 1; step <= 36; step++) {
    const r = generateAll(copy, members, perGroup, k, []);
    copy[k] = { groups: r.groups.map((g) => ({ tl: g.tl, members: g.members.slice(), absent: [], status: "realise" })), unavailable: [] };
    const cv = coverage(members, pairCounts(copy, "plan", ""));
    if (cv.met >= cv.total) return step;
    k = shiftMonth(k, 1);
  }
  return null;
}

// "19:30" -> "19h30"
export function hourLabel(t) { return t ? t.replace(":", "h") : ""; }
