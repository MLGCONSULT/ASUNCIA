import { q } from "@/lib/db";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { requireUser, canAccessClub, canWrite } from "@/lib/auth";
import { loadClub } from "@/lib/data";
import { nextMonthKey } from "@/lib/engine";
import { listCrmClubs, maybeSync } from "@/lib/sync";
import Header from "@/components/Header";
import GroupsTab from "@/components/GroupsTab";
import MembersTab from "@/components/MembersTab";
import CoverageTab from "@/components/CoverageTab";
import AccessTab from "@/components/AccessTab";
import BottomNav from "@/components/BottomNav";
export const dynamic = "force-dynamic";

export default async function ClubPage({ params, searchParams }) {
  const user = await requireUser();
  const id = Number(params.id);
  if (!Number.isInteger(id) || !canAccessClub(user, id)) redirect("/");
  await maybeSync();
  const data = await loadClub(id);
  if (!data) notFound();
  const edit = canWrite(user, id);
  const tabs = [["groupes", "Groupes"], ["membres", "Membres"], ["couverture", "Couverture"]];
  if (edit) tabs.push(["acces", "Accès"]);
  const tab = tabs.some((t) => t[0] === searchParams.tab) ? searchParams.tab : "groupes";
  const keys = Object.keys(data.months).sort();
  const month = /^\d{4}-\d{2}$/.test(searchParams.m || "") ? searchParams.m : keys.length ? keys[keys.length - 1] : nextMonthKey();
  let crmClubs = [];
  let access = [];
  if (tab === "membres" && edit) access = (await q("SELECT member_id, role, invite_token IS NOT NULL AS pending FROM users WHERE club_id=$1 AND member_id IS NOT NULL", [id])).rows;
  if (tab === "membres" && user.role === "super") { try { crmClubs = await listCrmClubs(); } catch { crmClubs = []; } }
  const back = `/clubs/${id}?tab=${tab}` + (tab === "groupes" ? `&m=${month}` : "");
  return (
    <main className="wrap has-nav">
      <Header user={user} title={data.club.name} subtitle="Groupes de rencontre mensuels" />
      {user.role === "super" ? <p className="sub" style={{ margin: "0 0 8px" }}><Link href="/">← Tous les clubs</Link></p> : null}
      {searchParams.err ? <div className="alert" role="alert">{searchParams.err}</div> : null}
      {searchParams.ok ? <div className="alert" role="status">{searchParams.ok}</div> : null}
      {tab === "groupes" ? <GroupsTab user={user} data={data} month={month} canEdit={edit} back={back} /> : null}
      {tab === "membres" ? <MembersTab data={data} access={access} canEdit={edit} back={back} isSuper={user.role === "super"} crmClubs={crmClubs} /> : null}
      {tab === "couverture" ? <CoverageTab data={data} /> : null}
      {tab === "acces" && edit ? <AccessTab user={user} data={data} back={back} /> : null}
      <BottomNav tabs={tabs} current={tab} hrefFor={(k) => `/clubs/${id}?tab=${k}` + (k === "groupes" ? `&m=${month}` : "")} />
    </main>
  );
}
