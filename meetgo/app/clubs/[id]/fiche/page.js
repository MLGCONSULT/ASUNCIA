import Link from "next/link";
import { redirect, notFound } from "next/navigation";
import { requireUser, canAccessClub } from "@/lib/auth";
import { loadClub } from "@/lib/data";
import { monthLabel, shiftMonth, nextMonthKey, hourLabel } from "@/lib/engine";
import Header from "@/components/Header";
import PrintButton from "@/components/PrintButton";
export const dynamic = "force-dynamic";

const first = (n) => String(n).split(" ")[0];
const fmt = (d) => new Date(d + "T12:00:00").toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" });

export default async function FichePage({ params, searchParams }) {
  const user = await requireUser();
  const id = Number(params.id);
  if (!Number.isInteger(id) || !canAccessClub(user, id)) redirect("/");
  const data = await loadClub(id);
  if (!data) notFound();
  const { members, months, club } = data;
  const keys = Object.keys(months).sort();
  const start = /^\d{4}-\d{2}$/.test(searchParams.m || "") ? searchParams.m : keys[0] || nextMonthKey();
  const n = Math.min(Math.max(Number(searchParams.n) || 3, 1), 12);
  const list = Array.from({ length: n }, (_, i) => shiftMonth(start, i));
  const byId = (i) => members.find((m) => m.id === i);
  const all = members.filter((m) => m.tl && m.active);
  const mine = user.role === "tl" ? all.filter((m) => m.id === user.member_id) : all;
  const picked = searchParams.tl ? mine.filter((m) => String(m.id) === searchParams.tl) : mine;
  const label = `${monthLabel(list[0])}${n > 1 ? " → " + monthLabel(list[n - 1]) : ""}`;
  const url = (extra) => `/clubs/${id}/fiche?m=${start}&n=${n}${extra || ""}`;

  return (
    <main className="wrap">
      <div className="noprint"><Header user={user} title={club.name} subtitle="Fiches team leader" /></div>
      <p className="sub noprint" style={{ margin: "0 0 8px" }}><Link href={`/clubs/${id}?tab=groupes&m=${start}`}>← Retour aux groupes</Link></p>

      <form method="get" className="card noprint stack" style={{ marginBottom: 14 }}>
        <div className="row2">
          <label className="field" htmlFor="fm"><span>À partir de</span><input id="fm" type="month" name="m" defaultValue={start} /></label>
          <label className="field" htmlFor="fn"><span>Durée</span>
            <select id="fn" name="n" defaultValue={String(n)}>
              <option value="1">1 mois</option><option value="2">2 mois</option><option value="3">3 mois (trimestre)</option><option value="6">6 mois</option><option value="12">12 mois</option>
            </select></label>
        </div>
        {user.role !== "tl" ? (
          <label className="field" htmlFor="ft"><span>Team leader</span>
            <select id="ft" name="tl" defaultValue={searchParams.tl || ""}><option value="">Tous les team leaders</option>{all.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}</select></label>
        ) : null}
        <button className="btn" type="submit">Afficher</button>
        <PrintButton />
      </form>

      {!picked.length ? <p className="hint">Aucun team leader.</p> : picked.map((tl) => (
        <section className="card fiche" key={tl.id} style={{ marginBottom: 16 }}>
          <div className="card-head">
            <div><h3>{tl.name}</h3><div className="sub">Tes Meet and Go · {label}</div></div>
            <span className="pill tl">Team leader</span>
          </div>
          {list.map((mk) => {
            const g = (months[mk]?.groups || []).find((x) => x.tl === tl.id);
            return (
              <div className="fiche-month" key={mk}>
                <strong>{monthLabel(mk)}</strong>
                {g && g.status !== "annule" ? (
                  <>
                    <div className="sub">{g.date ? fmt(g.date) + (g.time ? " à " + hourLabel(g.time) : "") : "Date à fixer"}{g.place ? " · " + g.place : ""}</div>
                    <ul className="list">
                      {g.members.map((mid) => { const m = byId(mid); return m ? <li key={mid}><span><span className="nm">{m.name}</span><small>{m.job}</small></span></li> : null; })}
                    </ul>
                  </>
                ) : <div className="sub">{g ? "Annulé" : "Pas encore tiré"}</div>}
              </div>
            );
          })}
        </section>
      ))}
    </main>
  );
}
