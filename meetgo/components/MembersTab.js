import { addMember, bulkAddMembers, setMemberFlag, removeMember } from "@/lib/actions";
export default function MembersTab({ data, canEdit, back }) {
  const { club, members } = data;
  const tlCount = members.filter((m) => m.active && m.tl).length;
  return (
    <>
      {canEdit ? (
        <>
          <form action={addMember.bind(null, club.id)} className="addform">
            <input type="hidden" name="back" value={back} />
            <label className="field" htmlFor="nm"><span>Nom</span><input id="nm" name="name" placeholder="Prénom Nom" required /></label>
            <label className="field" htmlFor="jb"><span>Métier</span><input id="jb" name="job" placeholder="Métier exclusif dans le club" /></label>
            <button className="btn primary" type="submit">Ajouter</button>
          </form>
          <details><summary>Ajouter plusieurs membres d'un coup</summary>
            <form action={bulkAddMembers.bind(null, club.id)} style={{ marginTop: 8, display: "flex", flexDirection: "column", gap: 8 }}>
              <input type="hidden" name="back" value={back} />
              <textarea name="bulk" aria-label="Liste des membres" placeholder={"Un membre par ligne : Prénom Nom ; Métier"} />
              <div><button className="btn small" type="submit">Importer la liste</button></div>
            </form>
          </details>
        </>
      ) : null}
      <p className="hint" style={{ margin: "0 0 10px" }}>{members.filter((m) => m.active).length} membres actifs · {tlCount} team leader{tlCount > 1 ? "s" : ""}. Les team leaders sont fixes pour l'année.</p>
      <div className="tablewrap"><table>
        <thead><tr><th>Nom</th><th>Métier</th><th>Rôle</th><th>Statut</th>{canEdit ? <th></th> : null}</tr></thead>
        <tbody>
          {members.map((m) => (
            <tr key={m.id}>
              <td><strong>{m.name}</strong></td><td>{m.job}</td>
              <td>{canEdit ? (
                <form action={setMemberFlag.bind(null, club.id, m.id, "tl")}><input type="hidden" name="back" value={back} />
                  <button className="btn small" type="submit" aria-pressed={m.tl}>{m.tl ? "Team leader ✓" : "Membre"}</button></form>
              ) : (m.tl ? <span className="pill tl">Team leader</span> : "Membre")}</td>
              <td>{canEdit ? (
                <form action={setMemberFlag.bind(null, club.id, m.id, "active")}><input type="hidden" name="back" value={back} />
                  <button className="btn small" type="submit" aria-pressed={m.active}>{m.active ? "Actif" : "Inactif"}</button></form>
              ) : (m.active ? "Actif" : "Inactif")}</td>
              {canEdit ? <td>
                <details style={{ margin: 0 }}><summary className="btn small danger">Retirer</summary>
                  <form action={removeMember.bind(null, club.id, m.id)} style={{ marginTop: 6 }}><input type="hidden" name="back" value={back} />
                    <button className="btn small danger" type="submit">Confirmer la suppression</button></form></details>
              </td> : null}
            </tr>
          ))}
        </tbody>
      </table></div>
      {!members.length ? <p className="hint">Aucun membre pour l'instant.</p> : null}
    </>
  );
}
