import { addMember, bulkAddMembers, setMemberFlag, removeMember } from "@/lib/actions";
export default function MembersTab({ data, canEdit, back }) {
  const { club, members } = data;
  const tlCount = members.filter((m) => m.active && m.tl).length;
  return (
    <>
      {canEdit ? (
        <>
          <form action={addMember.bind(null, club.id)} className="stack card">
            <input type="hidden" name="back" value={back} />
            <label className="field" htmlFor="nm"><span>Nom</span><input id="nm" name="name" placeholder="Prénom Nom" required /></label>
            <label className="field" htmlFor="jb"><span>Métier</span><input id="jb" name="job" placeholder="Métier exclusif dans le club" /></label>
            <button className="btn primary" type="submit">Ajouter un membre</button>
          </form>
          <details className="gap"><summary>Ajouter plusieurs membres d'un coup</summary>
            <form action={bulkAddMembers.bind(null, club.id)} className="stack" style={{ marginTop: 8 }}>
              <input type="hidden" name="back" value={back} />
              <textarea name="bulk" aria-label="Liste des membres" placeholder={"Un membre par ligne : Prénom Nom ; Métier"} />
              <button className="btn" type="submit">Importer la liste</button>
            </form>
          </details>
        </>
      ) : null}
      <p className="hint gap">{members.filter((m) => m.active).length} membres actifs · {tlCount} team leader{tlCount > 1 ? "s" : ""}. Les team leaders sont fixes pour l'année.</p>
      <div className="rows">
        {members.map((m) => (
          <div className="rowcard" key={m.id}>
            <div className="rc-main">
              <div><strong>{m.name}</strong>{m.tl ? <> <span className="pill tl">TL</span></> : null}{!m.active ? <> <span className="pill cancel">Inactif</span></> : null}</div>
              <div className="sub">{m.job || "—"}</div>
            </div>
            {canEdit ? (
              <div className="rc-actions">
                <form action={setMemberFlag.bind(null, club.id, m.id, "tl")}><input type="hidden" name="back" value={back} />
                  <button className="btn small" type="submit" aria-pressed={m.tl}>{m.tl ? "Retirer team leader" : "Nommer team leader"}</button></form>
                <form action={setMemberFlag.bind(null, club.id, m.id, "active")}><input type="hidden" name="back" value={back} />
                  <button className="btn small" type="submit" aria-pressed={m.active}>{m.active ? "Mettre inactif" : "Réactiver"}</button></form>
                <details className="inline"><summary className="btn small danger">Retirer</summary>
                  <form action={removeMember.bind(null, club.id, m.id)}><input type="hidden" name="back" value={back} />
                    <button className="btn small danger" type="submit">Confirmer la suppression</button></form></details>
              </div>
            ) : null}
          </div>
        ))}
      </div>
      {!members.length ? <p className="hint">Aucun membre pour l'instant.</p> : null}
    </>
  );
}
