import { redirect } from "next/navigation";
import { currentUser } from "@/lib/auth";
import { login } from "@/lib/actions";
export const dynamic = "force-dynamic";
export default async function LoginPage({ searchParams }) {
  if (await currentUser()) redirect("/");
  return (
    <main className="wrap">
      <div className="login">
        <img className="logo" src="/koos-logo.webp" alt="KOOS" />
        <div><h1>Meet &amp; Go</h1><p className="sub">Connecte-toi pour accéder à ton club.</p></div>
        <form action={login} className="card">
          {searchParams.err ? <div className="alert" role="alert">{searchParams.err}</div> : null}
          <label className="field" htmlFor="email"><span>Email</span><input id="email" name="email" type="email" autoComplete="email" required /></label>
          <label className="field" htmlFor="password"><span>Mot de passe</span><input id="password" name="password" type="password" autoComplete="current-password" required /></label>
          <button className="btn primary" type="submit">Se connecter</button>
        </form>
      </div>
    </main>
  );
}
