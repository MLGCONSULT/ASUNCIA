import Link from "next/link";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { q } from "@/lib/db";
import { createClub } from "@/lib/actions";
import Header from "@/components/Header";
import { maybeSync } from "@/lib/sync";
export const dynamic = "force-dynamic";
export default async function Home({ searchParams }) {
  const user = await requireUser();
  if (user.role !== "super") {
    if (user.club_id) redirect("/clubs/" + user.club_id);
    return <main className="wrap"><Header user={user} title="Koos & Go" /><div className="alert">Ton compte n'est rattaché à aucun club. Contacte ton responsable.</div></main>;
  }
  if (user.role === "super") await maybeSync();
  const clubs = (await q(`SELECT c.id, c.name,
      (SELECT count(*) FROM members m WHERE m.club_id=c.id AND m.active)::int AS members,
      (SELECT count(*) FROM members m WHERE m.club_id=c.id AND m.active AND m.is_tl)::int AS tls,
      (SELECT count(*) FROM groups g WHERE g.club_id=c.id AND g.status='realise')::int AS done
    FROM clubs c ORDER BY c.name`)).rows;
  return (
    <main className="wrap">
      <Header user={user} title="Tous les clubs" subtitle="Vue départementale" />
      {searchParams.err ? <div className="alert" role="alert">{searchParams.err}</div> : null}
      <div className="cards">
        {clubs.map((c) => (
          <Link key={c.id} href={"/clubs/" + c.id} className="card clubcard">
            <div className="card-head"><h3>{c.name}</h3></div>
            <div className="sub">{c.members} membres · {c.tls} team leader{c.tls > 1 ? "s" : ""}</div>
            {c.tls === 0 ? <div><span className="pill cancel">À configurer : nomme les team leaders</span></div> : null}
            <div className="sub">{c.done} meet and go réalisés</div>
          </Link>
        ))}
      </div>
      {!clubs.length ? <p className="hint">Aucun club pour l'instant. Crée le premier ci-dessous.</p> : null}
      <section className="sec">
        <h2>Nouveau club</h2>
        <form action={createClub} className="bar">
          <label className="field" htmlFor="name"><span>Nom du club</span><input id="name" name="name" placeholder="KOOS Hyères" required /></label>
          <button className="btn primary" type="submit">Créer le club</button>
        </form>
      </section>
    </main>
  );
}
