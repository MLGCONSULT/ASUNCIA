import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { requireUser, canAccessClub, canWrite } from "@/lib/auth";
import { loadClub } from "@/lib/data";
import { nextMonthKey } from "@/lib/engine";
import Header from "@/components/Header";
import GroupsTab from "@/components/GroupsTab";
import MembersTab from "@/components/MembersTab";
import CoverageTab from "@/components/CoverageTab";
import AccessTab from "@/components/AccessTab";
export const dynamic = "force-dynamic";

export default async function ClubPage({ params, searchParams }) {
  const user = await requireUser();
  const id = Number(params.id);
  if (!Number.isInteger(id) || !canAccessClub(user, id)) redirect("/");
  const data = await loadClub(id);
  if (!data) notFound();
  const edit = canWrite(user, id);
  const tabs = [["groupes", "Groupes du mois"], ["membres", "Membres"], ["couverture", "Couverture"]];
  if (edit) tabs.push(["acces", "Accès"]);
  const tab = tabs.some((t) => t[0] === searchParams.tab) ? searchParams.tab : "groupes";
  const keys = Object.keys(data.months).sort();
  const month = /^\d{4}-\d{2}$/.test(searchParams.m || "") ? searchParams.m : keys.length ? keys[keys.length - 1] : nextMonthKey();
  const back = `/clubs/${id}?tab=${tab}` + (tab === "groupes" ? `&m=${month}` : "");
  return (
    <main className="wrap">
      <Header user={user} title={data.club.name} subtitle="Meet and Go · groupes de rencontre mensuels" />
      {user.role === "super" ? <p className="sub" style={{ margin: "0 0 8px" }}><Link href="/">← Tous les clubs</Link></p> : null}
      <nav className="tabs" aria-label="Sections">
        {tabs.map(([k, label]) => <Link key={k} href={`/clubs/${id}?tab=${k}` + (k === "groupes" ? `&m=${month}` : "")} aria-current={k === tab ? "page" : undefined}>{label}</Link>)}
      </nav>
      {searchParams.err ? <div className="alert" role="alert">{searchParams.err}</div> : null}
      {tab === "groupes" ? <GroupsTab user={user} data={data} month={month} canEdit={edit} back={back} /> : null}
      {tab === "membres" ? <MembersTab data={data} canEdit={edit} back={back} /> : null}
      {tab === "couverture" ? <CoverageTab data={data} /> : null}
      {tab === "acces" && edit ? <AccessTab user={user} data={data} back={back} /> : null}
    </main>
  );
}
