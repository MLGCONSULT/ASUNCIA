import Link from "next/link";
import { monthLabel, shiftMonth } from "@/lib/engine";
import { generateMonth, regenerateGroup, updateGroup, toggleAbsent, moveMember, toggleUnavailable, setPerGroup } from "@/lib/actions";

const first = (n) => String(n).split(" ")[0];
const STATUS = { prevu: "Prévu", realise: "Réalisé", annule: "Annulé" };

function invite(group, tl, members, month) {
  const names = group.members.map((id) => first(members.find((m) => m.id === id)?.name || ""));
  const list = names.length > 1 ? names.slice(0, -1).join(", ") + " et " + names[names.length - 1] : names[0] || "";
  const when = group.date ? " le " + new Date(group.date + "T12:00:00").toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" }) : " ce mois-ci";
  const where = group.place ? " (" + group.place + ")" : "";
  return `Salut ${list} !\n\nVotre Meet and Go de ${monthLabel(month).toLowerCase()} est animé par ${first(tl.name)}.\nRendez-vous${when}${where}, pour un moment simple entre membres du club, hors réunion.\nAu programme : se découvrir, échanger sur vos activités et repartir avec des idées de recommandations.\n\nMerci de confirmer ta présence à ${first(tl.name)}. À très vite !`;
}

export default function GroupsTab({ user, data, month, canEdit, back }) {
  const { club, members, months } = data;
  const md = months[month] || { groups: [], unavailable: [] };
  const byId = (id) => members.find((m) => m.id === id);
  const tls = members.filter((m) => m.active && m.tl);
  const placed = new Set(md.groups.flatMap((g) => g.members));
  const pool = members.filter((m) => m.active && !m.tl && !placed.has(m.id) && !md.unavailable.includes(m.id));
  const base = `/clubs/${club.id}?tab=groupes&m=`;
  const myTl = user.role === "tl" ? user.member_id : null;
  const myGroup = myTl ? md.groups.find((g) => g.tl === myTl) : null;
  const gen = generateMonth.bind(null, club.id);
  const regen = (tlId) => regenerateGroup.bind(null, club.id, tlId);
  const regenLabel = "Nouveau tirage de ce groupe";

  return (
    <>
      <div className="bar">
        <div className="field"><span>Mois</span>
          <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
            <Link className="btn small" href={base + shiftMonth(month, -1)} aria-label="Mois précédent">←</Link>
            <strong style={{ minWidth: 130, textAlign: "center" }}>{monthLabel(month)}</strong>
            <Link className="btn small" href={base + shiftMonth(month, 1)} aria-label="Mois suivant">→</Link>
          </div>
        </div>
        {canEdit ? (
          <>
            <form action={setPerGroup.bind(null, club.id)} className="bar" style={{ margin: 0 }}>
              <input type="hidden" name="back" value={back} />
              <label className="field" htmlFor="per_group"><span>Membres par team leader</span>
                <select id="per_group" name="per_group" defaultValue={club.per_group}>{[3, 4, 5].map((n) => <option key={n} value={n}>{n}</option>)}</select>
              </label>
              <button className="btn small" type="submit">Appliquer</button>
            </form>
            <form action={gen}>
              <input type="hidden" name="back" value={back} /><input type="hidden" name="month" value={month} />
              <button className="btn primary" type="submit">{md.groups.length ? "Régénérer tous les groupes" : "Générer les groupes"}</button>
            </form>
          </>
        ) : null}
      </div>

      {myTl && !myGroup && tls.some((t) => t.id === myTl) ? (
        <div className="card" style={{ marginBottom: 16 }}>
          <strong>Ton groupe de {monthLabel(month).toLowerCase()} n'est pas encore tiré.</strong>
          <form action={regen(myTl)}>
            <input type="hidden" name="back" value={back} /><input type="hidden" name="month" value={month} />
            <button className="btn primary" type="submit">Tirer mon groupe</button>
          </form>
          <p className="hint" style={{ margin: 0 }}>Le tirage prend parmi les membres pas encore placés ce mois-ci, en évitant les rencontres déjà faites.</p>
        </div>
      ) : null}

      {canEdit ? (
        <details>
          <summary>Indisponibles ce mois-ci ({md.unavailable.length})</summary>
          <div className="chips" style={{ marginTop: 8 }}>
            {members.filter((m) => m.active && !m.tl).map((m) => (
              <form key={m.id} action={toggleUnavailable.bind(null, club.id, m.id)}>
                <input type="hidden" name="back" value={back} /><input type="hidden" name="month" value={month} />
                <button type="submit" className={"chip" + (md.unavailable.includes(m.id) ? " off" : "")} aria-pressed={md.unavailable.includes(m.id)}>{m.name}</button>
              </form>
            ))}
          </div>
          <p className="hint">Un membre indisponible n'est pas convoqué au prochain tirage.</p>
        </details>
      ) : null}

      {!md.groups.length ? (
        <p className="hint">{canEdit ? "Aucun groupe pour ce mois. Clique sur « Générer les groupes »." : "Les groupes de ce mois ne sont pas encore tirés."}</p>
      ) : (
        <div className="cards">
          {md.groups.map((g) => {
            const tl = byId(g.tl); if (!tl) return null;
            const mine = myTl === g.tl;
            const canRegen = (canEdit || mine) && g.status !== "realise";
            return (
              <section key={g.id} className={"card" + (g.status === "annule" ? " annule" : "") + (mine ? " mine" : "")} aria-label={"Groupe de " + tl.name}>
                <div className="card-head">
                  <div><h3>{tl.name}</h3><div className="sub">{tl.job}</div></div>
                  <span className="pill tl">Team leader</span>
                </div>
                <ul className="list">
                  {g.members.map((id) => { const m = byId(id); if (!m) return null; const abs = g.absent.includes(id); return (
                    <li key={id} className={abs ? "absent" : ""}>
                      <span><span className="nm">{m.name}</span><small>{m.job}</small></span>
                      {canEdit ? (
                        <span style={{ display: "flex", gap: 6, flexWrap: "wrap", justifyContent: "flex-end" }}>
                          <form action={toggleAbsent.bind(null, club.id, g.id, id)}><input type="hidden" name="back" value={back} />
                            <button className="btn small" type="submit">{abs ? "Présent" : "Absent"}</button></form>
                          <form action={moveMember.bind(null, club.id, id)}><input type="hidden" name="back" value={back} /><input type="hidden" name="month" value={month} />
                            <select name="target" defaultValue={g.id} aria-label={"Déplacer " + m.name}>
                              {md.groups.map((o) => <option key={o.id} value={o.id}>{first(byId(o.tl)?.name || "")}</option>)}
                              <option value="pool">Non convoqué</option>
                            </select>
                            <button className="btn small" type="submit">Déplacer</button></form>
                        </span>
                      ) : abs ? <span className="pill cancel">Absent</span> : null}
                    </li>); })}
                  {!g.members.length ? <li><span className="sub">Aucun membre dans ce groupe</span></li> : null}
                </ul>

                {canEdit ? (
                  <form action={updateGroup.bind(null, club.id, g.id)} style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                    <input type="hidden" name="back" value={back} />
                    <div className="row2">
                      <label className="field" htmlFor={"d" + g.id}><span>Date</span><input id={"d" + g.id} type="date" name="date" defaultValue={g.date} /></label>
                      <label className="field" htmlFor={"p" + g.id}><span>Lieu</span><input id={"p" + g.id} name="place" defaultValue={g.place} placeholder="Café, adresse…" /></label>
                    </div>
                    <label className="field" htmlFor={"s" + g.id}><span>Statut</span>
                      <select id={"s" + g.id} name="status" defaultValue={g.status}>{Object.entries(STATUS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
                    <button className="btn small" type="submit">Enregistrer</button>
                  </form>
                ) : (
                  <div className="sub">
                    <span className={"pill " + (g.status === "realise" ? "done" : g.status === "annule" ? "cancel" : "")}>{STATUS[g.status]}</span>
                    {g.date ? " · " + new Date(g.date + "T12:00:00").toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" }) : ""}{g.place ? " · " + g.place : ""}
                  </div>
                )}

                {canRegen ? (
                  <form action={regen(g.tl)}><input type="hidden" name="back" value={back} /><input type="hidden" name="month" value={month} />
                    <button className="btn small" type="submit">{mine ? "Nouveau tirage de mon groupe" : regenLabel}</button></form>
                ) : null}
                {(canEdit || mine) && g.members.length ? (
                  <details style={{ margin: 0 }}><summary>Message d'invitation</summary>
                    <textarea readOnly rows={9} defaultValue={invite(g, tl, members, month)} aria-label="Message d'invitation" style={{ marginTop: 8 }} /></details>
                ) : null}
              </section>
            );
          })}
        </div>
      )}

      {canEdit && md.groups.length ? (
        <div className="pool">
          <h3>Pas convoqués ce mois-ci ({pool.length})</h3>
          {pool.length ? (
            <ul className="list">
              {pool.map((m) => (
                <li key={m.id}><span><span className="nm">{m.name}</span><small>{m.job}</small></span>
                  <form action={moveMember.bind(null, club.id, m.id)}><input type="hidden" name="back" value={back} /><input type="hidden" name="month" value={month} />
                    <select name="target" aria-label={"Placer " + m.name}>{md.groups.map((o) => <option key={o.id} value={o.id}>{first(byId(o.tl)?.name || "")}</option>)}</select>
                    <button className="btn small" type="submit">Placer</button></form></li>
              ))}
            </ul>
          ) : <p className="hint" style={{ margin: 0 }}>Tout le monde est convoqué ce mois-ci.</p>}
        </div>
      ) : null}
    </>
  );
}
