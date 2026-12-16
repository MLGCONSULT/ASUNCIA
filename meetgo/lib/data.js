import { q } from "./db";

export async function loadClub(clubId) {
  const club = (await q("SELECT id, name, per_group, crm_club_code, last_sync_at, last_sync_note FROM clubs WHERE id=$1", [clubId])).rows[0];
  if (!club) return null;
  const members = (await q("SELECT id, name, job, is_tl AS tl, active, club_role FROM members WHERE club_id=$1 ORDER BY name", [clubId])).rows;
  const groups = (await q("SELECT id, month, tl_member_id AS tl, date, time, place, status FROM groups WHERE club_id=$1 ORDER BY id", [clubId])).rows;
  const gm = (await q("SELECT gm.group_id, gm.member_id, gm.absent, gm.attendance FROM group_members gm JOIN groups g ON g.id=gm.group_id WHERE g.club_id=$1", [clubId])).rows;
  const un = (await q("SELECT month, member_id FROM unavailable WHERE club_id=$1", [clubId])).rows;
  const months = {};
  const byId = {};
  for (const g of groups) {
    months[g.month] ||= { groups: [], unavailable: [] };
    const o = { ...g, members: [], absent: [], attendance: {} };
    byId[g.id] = o; months[g.month].groups.push(o);
  }
  for (const r of gm) { const g = byId[r.group_id]; g.members.push(r.member_id); if (r.absent) g.absent.push(r.member_id); g.attendance[r.member_id] = r.attendance; }
  for (const r of un) { months[r.month] ||= { groups: [], unavailable: [] }; months[r.month].unavailable.push(r.member_id); }
  return { club, members, months };
}
