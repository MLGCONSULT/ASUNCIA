import Link from "next/link";
import { monthLabel, shiftMonth, hourLabel } from "@/lib/engine";
import { generateMonth, generatePeriod, regenerateGroup, updateGroup, setAttendance, moveMember, toggleUnavailable } from "@/lib/actions";

const first = (n) => String(n).split(" ")[0];
const ATT = { present: "Présent", absent: "Absent" };
const STATUS = { prevu: "Prévu", realise: "Réalisé", annule: "Annulé" };

function invite(group, tl, members, month) {
  const names = group.members.map((id) => first(members.find((m) => m.id === id)?.name || ""));
  const list = names.length > 1 ? names.slice(0, -1).join(", ") + " et " + names[names.length - 1] : names[0] || "";
  const when = group.date ? " le " + new Date(group.date + "T12:00:00").toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" }) + (group.time ? " à " + hourLabel(group.time) : "") : " ce mois-ci";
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
      <div className="monthnav gap" style={{ marginBottom: 14 }}>
        <Link href={base + shiftMonth(month, -1)} aria-label="Mois précédent">←</Link>
        <strong>{monthLabel(month)}</strong>
        <Link href={base + shiftMonth(month, 1)} aria-label="Mois suivant">→</Link>
      </div>
      {canEdit ? (
        <div className="stack gap">
          <form action={gen}>
            <input type="hidden" name="back" value={back} /><input type="hidden" name="month" value={month} />
            <button className="btn primary" type="submit">{md.groups.length ? "Régénérer tous les groupes" : "Générer les groupes"}</button>
          </form>
          <details>
            <summary>Générer plusieurs mois (trimestre…)</summary>
            <form action={generatePeriod.bind(null, club.id)} className="stack" style={{ marginTop: 8 }}>
              <input type="hidden" name="back" value={back} /><input type="hidden" name="month" value={month} />
              <label className="field" htmlFor="gcount"><span>À partir de {monthLabel(month).toLowerCase()}, sur</span>
                <select id="gcount" name="count" defaultValue="3"><option value="2">2 mois</option><option value="3">3 mois (trimestre)</option><option value="6">6 mois</option><option value="12">12 mois</option></select></label>
              <button className="btn" type="submit">Générer la période</button>
              <p className="hint" style={{ margin: 0 }}>Chaque mois tient compte des précédents pour que les rencontres ne se répètent pas. Les mois déjà réalisés ne sont pas touchés.</p>
            </form>
          </details>
        </div>
      ) : null}
      <p style={{ margin: "0 0 14px" }}><Link className="btn" href={`/clubs/${club.id}/fiche?m=${month}&n=3`}>Fiches team leader (3 mois)</Link></p>

      {myTl && !myGroup && tls.some((t) => t.id === myTl) ? (
        <div className="card" style={{ marginBottom: 16 }}>
          <strong>Ton groupe de {monthLabel(month).toLowerCase()} n'est pas encore tiré.</strong>
          <form action={regen(myTl)}>
            <input type="hidden" name="back" value={back} /><input type="hidden" name="month" value={month} />
            <button className="btn primary" type="submit">Tirer mon groupe</button>
          </form>
          <p className="hint" style={{ margin: 0 }}>Le tirage répartit les membres pas encore placés ce mois-ci, en évitant les rencontres déjà faites.</p>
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
          {md.groups.map((g, gi) => {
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
                  {g.members.map((id) => { const m = byId(id); if (!m) return null; const att = g.attendance?.[id] || "prevu"; const prev = md.groups[gi - 1], next = md.groups[gi + 1]; return (
                    <li key={id} className={att === "absent" ? "absent" : ""}>
                      <span><span className="nm">{m.name}</span><small>{m.job}</small></span>
                      {canEdit ? (
                        <span className="rowtools">
                          <span className="seg" role="group" aria-label={"Présence de " + m.name}>
                            {Object.entries(ATT).map(([k, label]) => (
                              <form key={k} action={setAttendance.bind(null, club.id, g.id, id)}>
                                <input type="hidden" name="back" value={back} /><input type="hidden" name="value" value={att === k ? "prevu" : k} />
                                <button type="submit" className={"segbtn " + k + (att === k ? " on" : "")} aria-pressed={att === k}>{label}</button></form>
                            ))}
                          </span>
                          <span className="arrows">
                            {[["up", prev, "↑", "Passer dans le groupe précédent"], ["down", next, "↓", "Passer dans le groupe suivant"]].map(([k, tgt, sym, lab]) => (
                              <form key={k} action={moveMember.bind(null, club.id, id)}><input type="hidden" name="back" value={back} /><input type="hidden" name="month" value={month} />
                                <input type="hidden" name="target" value={tgt ? tgt.id : g.id} />
                                <button type="submit" className="arrowbtn" disabled={!tgt} aria-label={lab + " (" + m.name + ")"} title={tgt ? lab + " : " + first(byId(tgt.tl)?.name || "") : ""}>{sym}</button></form>
                            ))}
                          </span>
                        </span>
                      ) : att !== "prevu" ? <span className={"pill " + (att === "present" ? "done" : "cancel")}>{ATT[att]}</span> : null}
                    </li>); })}
                  {!g.members.length ? <li><span className="sub">Aucun membre dans ce groupe</span></li> : null}
                </ul>

                {canEdit ? (
                  <form action={updateGroup.bind(null, club.id, g.id)} style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                    <input type="hidden" name="back" value={back} />
                    <div className="row2">
                      <label className="field" htmlFor={"d" + g.id}><span>Date</span><input id={"d" + g.id} type="date" name="date" defaultValue={g.date} /></label>
                      <label className="field" htmlFor={"h" + g.id}><span>Heure</span><input id={"h" + g.id} type="time" name="time" defaultValue={g.time} /></label>
                    </div>
                    <div className="row2" style={{ gridTemplateColumns: "1fr" }}>
                      <label className="field" htmlFor={"p" + g.id}><span>Lieu</span><input id={"p" + g.id} name="place" defaultValue={g.place} placeholder="Café, adresse…" /></label>
                    </div>
                    <label className="field" htmlFor={"s" + g.id}><span>Statut</span>
                      <select id={"s" + g.id} name="status" defaultValue={g.status}>{Object.entries(STATUS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
                    <button className="btn small" type="submit">Enregistrer</button>
                  </form>
                ) : (
                  <div className="sub">
                    <span className={"pill " + (g.status === "realise" ? "done" : g.status === "annule" ? "cancel" : "")}>{STATUS[g.status]}</span>
                    {g.date ? " · " + new Date(g.date + "T12:00:00").toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" }) + (g.time ? " à " + hourLabel(g.time) : "") : ""}{g.place ? " · " + g.place : ""}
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
          <h3>Pas encore placés ({pool.length})</h3>
          {pool.length ? (
            <ul className="list">
              {pool.map((m) => (
                <li key={m.id}><span><span className="nm">{m.name}</span><small>{m.job}</small></span>
                  <form action={moveMember.bind(null, club.id, m.id)}><input type="hidden" name="back" value={back} /><input type="hidden" name="month" value={month} />
                    <select name="target" aria-label={"Placer " + m.name}>{md.groups.map((o) => <option key={o.id} value={o.id}>{first(byId(o.tl)?.name || "")}</option>)}</select>
                    <button className="btn small" type="submit">Placer</button></form></li>
              ))}
            </ul>
          ) : <p className="hint" style={{ margin: 0 }}>Tous les membres sont dans un groupe.</p>}
        </div>
      ) : null}
    </>
  );
}
