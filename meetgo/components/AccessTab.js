import { headers } from "next/headers";
import { inviteUser, revokeUser, resetUser } from "@/lib/actions";
import { q } from "@/lib/db";
const ROLE = { admin: "Animateur", tl: "Team leader", super: "Super administrateur" };
export default async function AccessTab({ user, data, back }) {
  const { club, members } = data;
  const h = headers();
  const origin = (h.get("x-forwarded-proto") || "https") + "://" + (h.get("x-forwarded-host") || h.get("host"));
  const users = (await q("SELECT id, email, name, role, member_id, invite_token FROM users WHERE club_id=$1 ORDER BY role, email", [club.id])).rows;
  const linked = new Set(users.map((u) => u.member_id).filter(Boolean));
  const freeTl = members.filter((m) => m.tl && m.active && !linked.has(m.id));
  return (
    <>
      <div className="rows">
        {users.map((u) => {
          const mem = members.find((m) => m.id === u.member_id);
          return (
            <div className="rowcard col" key={u.id}>
              <div className="rc-top">
                <div><strong>{u.name || u.email}</strong><div className="sub">{u.email}{mem ? " · " + mem.name : ""}</div></div>
                <span className="pill tl">{ROLE[u.role]}</span>
              </div>
              {u.invite_token ? (<div><span className="pill cancel">Invitation en attente</span><div className="linkbox">{origin}/invite/{u.invite_token}</div></div>) : <div><span className="pill done">Actif</span></div>}
              {(u.role === "tl" || user.role === "super") ? (
                <details className="inline"><summary className="btn small">Mot de passe perdu</summary>
                  <form action={resetUser.bind(null, club.id, u.id)}><input type="hidden" name="back" value={back} />
                    <p className="hint" style={{ margin: "6px 0" }}>L'ancien mot de passe sera supprimé et un nouveau lien sera généré.</p>
                    <button className="btn small" type="submit">Générer un nouveau lien</button></form></details>) : null}
              {(u.role === "tl" || user.role === "super") ? (
                <details className="inline"><summary className="btn small danger">Retirer l'accès</summary>
                  <form action={revokeUser.bind(null, club.id, u.id)}><input type="hidden" name="back" value={back} />
                    <button className="btn small danger" type="submit">Confirmer</button></form></details>) : null}
            </div>
          );
        })}
      </div>
      {!users.length ? <p className="hint">Aucun accès créé pour ce club.</p> : null}
      <section className="sec">
        <h2>Inviter quelqu'un</h2>
        <form action={inviteUser.bind(null, club.id)} className="stack card">
          <input type="hidden" name="back" value={back} />
          <label className="field" htmlFor="iname"><span>Nom</span><input id="iname" name="name" required /></label>
          <label className="field" htmlFor="iemail"><span>Email</span><input id="iemail" name="email" type="email" required /></label>
          <label className="field" htmlFor="irole"><span>Rôle</span>
            <select id="irole" name="role" defaultValue="tl">
              <option value="tl">Team leader (consultation + son tirage)</option>
              {user.role === "super" ? <option value="admin">Animateur (gestion du club)</option> : null}
            </select></label>
          <label className="field" htmlFor="imember"><span>Team leader concerné</span>
            <select id="imember" name="member_id"><option value="">—</option>{freeTl.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}</select></label>
          <button className="btn primary" type="submit">Créer l'invitation</button>
        </form>
        <p className="hint">Aucun email n'est envoyé. L'invitation apparaît dans le tableau avec un lien à copier et à transmettre à la personne, qui choisit son mot de passe. Pour un team leader, choisis son nom dans la liste ; pour un animateur, laisse le champ vide.</p>
      </section>
    </>
  );
}
