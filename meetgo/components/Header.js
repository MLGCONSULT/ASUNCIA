import Link from "next/link";
import { logout } from "@/lib/actions";
const ROLE = { super: "Super administrateur", admin: "Animateur", tl: "Team leader" };
export default function Header({ user, title, subtitle }) {
  return (
    <header className="top">
      <div>
        <h1><Link href="/" style={{ color: "inherit", textDecoration: "none" }}>{title}</Link></h1>
        {subtitle ? <p>{subtitle}</p> : null}
      </div>
      <div className="who">
        <span>{user.name || user.email} · {ROLE[user.role]}</span>
        <form action={logout}><button className="btn small" type="submit">Se déconnecter</button></form>
      </div>
    </header>
  );
}
