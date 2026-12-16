import Link from "next/link";
import { logout } from "@/lib/actions";
const ROLE = { super: "Super administrateur", admin: "Animateur", tl: "Team leader" };
export default function Header({ user, title, subtitle }) {
  return (
    <header className="top">
      <div className="brand">
        <Link href="/" aria-label="Accueil"><img src="/koos-logo.webp" alt="KOOS" /></Link>
        <div>
          <div className="eyebrow">Koos &amp; Go</div>
          <h1>{title}</h1>
          {subtitle ? <p className="sub" style={{ margin: "2px 0 0" }}>{subtitle}</p> : null}
        </div>
      </div>
      <div className="who">
        <span>{user.name || user.email} · {ROLE[user.role]}</span>
        <form action={logout}><button className="btn small" type="submit">Se déconnecter</button></form>
      </div>
    </header>
  );
}
