import { q } from "@/lib/db";
import { acceptInvite } from "@/lib/actions";
export const dynamic = "force-dynamic";
export default async function InvitePage({ params, searchParams }) {
  const u = (await q("SELECT email, name, role FROM users WHERE invite_token=$1", [params.token])).rows[0];
  if (!u) return <main className="wrap"><div className="login"><img className="logo" src="/koos-logo.webp" alt="KOOS" /><div className="card"><h1>Lien expiré</h1><p className="sub">Ce lien d'invitation est invalide ou déjà utilisé. Demande-en un nouveau à ton animateur.</p><a className="btn" href="/login">Aller à la connexion</a></div></div></main>;
  const action = acceptInvite.bind(null, params.token);
  return (
    <main className="wrap">
      <div className="login">
        <img className="logo" src="/koos-logo.webp" alt="KOOS" />
        <div><h1>Bienvenue{u.name ? " " + u.name.split(" ")[0] : ""}</h1><p className="sub">Choisis ton mot de passe pour {u.email}.</p></div>
        <form action={action} className="card">
          {searchParams.err ? <div className="alert" role="alert">{searchParams.err}</div> : null}
          <label className="field" htmlFor="password"><span>Mot de passe (8 caractères minimum)</span><input id="password" name="password" type="password" minLength={8} autoComplete="new-password" required /></label>
          <label className="field" htmlFor="password2"><span>Confirme le mot de passe</span><input id="password2" name="password2" type="password" minLength={8} autoComplete="new-password" required /></label>
          <button className="btn primary" type="submit">Créer mon accès</button>
        </form>
      </div>
    </main>
  );
}
