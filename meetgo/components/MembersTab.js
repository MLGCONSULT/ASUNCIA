import { addMember, bulkAddMembers, setMemberFlag, removeMember, setClubRole, inviteTlFromMember, syncClubNow, linkCrmClub } from "@/lib/actions";
const ROLE = { animateur: "Animateur", co_animateur: "Co-animateur", animation: "Animation" };
export default function MembersTab({ data, access = [], canEdit, back, isSuper, crmClubs }) {
  const { club, members } = data;
  const tlCount = members.filter((m) => m.active && m.tl).length;
  return (
    <>
      {club.crm_club_code || isSuper ? (
        <div className="card gap" style={{ marginBottom: 14 }}>
          <div><strong>Synchronisation avec le CRM</strong></div>
          {club.crm_club_code ? (
            <>
              <div className="sub">Club CRM : {club.crm_club_code.toUpperCase()} · {club.last_sync_at ? "dernière synchro le " + new Date(club.last_sync_at).toLocaleString("fr-FR", { dateStyle: "short", timeStyle: "short", timeZone: "Europe/Paris" }) : "pas encore synchronisé"}</div>
              {club.last_sync_note ? <div className="sub">{club.last_sync_note}</div> : null}
              <div className="sub">Automatique chaque nuit. Les team leaders, les groupes et les statuts ne sont jamais modifiés.</div>
              {canEdit ? (
                <form action={syncClubNow.bind(null, club.id)}><input type="hidden" name="back" value={back} />
                  <button className="btn" type="submit">Synchroniser maintenant</button></form>
              ) : null}
            </>
          ) : <div className="sub">Ce club n'est pas encore lié à un club du CRM.</div>}
          {isSuper ? (
            <form action={linkCrmClub.bind(null, club.id)} className="settings">
              <input type="hidden" name="back" value={back} />
              <label className="field" htmlFor="crm_club_code"><span>Club du CRM</span>
                <select id="crm_club_code" name="crm_club_code" defaultValue={club.crm_club_code || ""}>
                  <option value="">Aucun (pas de synchronisation)</option>
                  {(crmClubs || []).map((c) => <option key={c.club_code} value={c.club_code}>{c.club_label} ({c.n})</option>)}
                </select></label>
              <button className="btn" type="submit">Lier</button>
            </form>
          ) : null}
        </div>
      ) : null}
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
              <div><strong>{m.name}</strong>{m.tl ? <> <span className="pill tl">TL</span></> : null}{m.club_role ? <> <span className="pill done">{ROLE[m.club_role]}</span></> : null}{!m.active ? <> <span className="pill cancel">Inactif</span></> : null}</div>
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
            {isSuper ? (
              <form action={setClubRole.bind(null, club.id, m.id)} className="settings">
                <input type="hidden" name="back" value={back} />
                <label className="field" htmlFor={"cr" + m.id}><span>Rôle dans le club</span>
                  <select id={"cr" + m.id} name="club_role" defaultValue={m.club_role === "animateur" || m.club_role === "co_animateur" ? m.club_role : ""}>
                    <option value="">{m.club_role === "animation" ? "À préciser (animation)" : "Membre"}</option>
                    <option value="animateur">Animateur</option>
                    <option value="co_animateur">Co-animateur</option>
                  </select></label>
                <button className="btn" type="submit">Enregistrer</button>
              </form>
            ) : null}
            {canEdit && m.tl && m.active ? (() => {
              const acc = access.find((a) => a.role === "tl" && a.member_id === m.id);
              if (acc) return <div className="sub">{acc.pending ? "Accès créé · invitation en attente (lien dans l'onglet Accès)" : "Accès actif"}</div>;
              return (
                <form action={inviteTlFromMember.bind(null, club.id, m.id)} className="settings">
                  <input type="hidden" name="back" value={back} />
                  <label className="field" htmlFor={"te" + m.id}><span>Email du team leader</span><input id={"te" + m.id} name="email" type="email" required /></label>
                  <button className="btn" type="submit">Donner l'accès</button>
                </form>);
            })() : null}
          </div>
        ))}
      </div>
      {!members.length ? <p className="hint">Aucun membre pour l'instant.</p> : null}
    </>
  );
}
