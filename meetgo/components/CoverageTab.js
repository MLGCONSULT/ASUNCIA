import { pairCounts, coverage, simulateMonthsToFull, nextMonthKey, shiftMonth } from "@/lib/engine";
export default function CoverageTab({ data }) {
  const { club, members, months } = data;
  const act = members.filter((m) => m.active);
  const met = pairCounts(months, "met", "");
  const cv = coverage(members, met), pct = cv.total ? Math.round((cv.met / cv.total) * 100) : 0;
  let done = 0, planned = 0, monthsDone = 0;
  for (const k of Object.keys(months)) {
    let did = false;
    for (const g of months[k].groups) { if (g.status === "realise") { done++; did = true; } else if (g.status === "prevu") planned++; }
    if (did) monthsDone++;
  }
  const keys = Object.keys(months).sort();
  const start = keys.length ? shiftMonth(keys[keys.length - 1], 1) : nextMonthKey();
  const sim = simulateMonthsToFull(months, members, club.per_group, start);
  return (
    <>
      <div className="tiles">
        <div className="tile"><b>{pct} %</b><span>des rencontres possibles déjà réalisées ({cv.met} sur {cv.total})</span></div>
        <div className="tile"><b>{done}</b><span>meet and go réalisés sur {monthsDone} mois</span></div>
        <div className="tile"><b>{planned}</b><span>meet and go prévus, pas encore réalisés</span></div>
        <div className="tile"><b>{sim === null ? "—" : sim}</b><span>{sim === null ? "mois estimés pour que tout le monde se soit rencontré (plus de 36, ou pas de team leader)" : "mois estimés pour que tout le monde se soit rencontré, à partir du mois suivant le dernier tirage"}</span></div>
      </div>
      <p className="hint" style={{ margin: "0 0 12px" }}>Les team leaders ne se rencontrent pas entre eux par ce dispositif : ces paires ne comptent pas. Seuls les groupes « Réalisé » comptent, sans les absents.</p>
      <div className="tablewrap"><table>
        <thead><tr><th>Membre</th><th className="num">Rencontrés</th><th>Progression</th><th>Pas encore rencontrés</th></tr></thead>
        <tbody>
          {act.map((m) => {
            const tgt = act.filter((o) => o.id !== m.id && !(o.tl && m.tl));
            const key = (a, b) => (a < b ? a + "|" + b : b + "|" + a);
            const seen = tgt.filter((o) => met[key(m.id, o.id)]);
            const unmet = tgt.filter((o) => !met[key(m.id, o.id)]);
            const p = tgt.length ? Math.round((seen.length / tgt.length) * 100) : 0;
            return (
              <tr key={m.id}>
                <td><strong>{m.name}</strong>{m.tl ? <> <span className="pill tl">TL</span></> : null}<div className="sub">{m.job}</div></td>
                <td className="num">{seen.length} / {tgt.length}</td>
                <td><div className="meter" role="img" aria-label={p + " pour cent"}><i style={{ width: p + "%" }} /></div></td>
                <td className="sub">{unmet.length ? unmet.map((o) => o.name.split(" ")[0]).join(", ") : "Tout le monde"}</td>
              </tr>
            );
          })}
        </tbody>
      </table></div>
      {!act.length ? <p className="hint">Ajoute des membres pour voir la couverture.</p> : null}
    </>
  );
}
