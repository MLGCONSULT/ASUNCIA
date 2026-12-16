import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { SignJWT, jwtVerify } from "jose";
import { q } from "./db";

const COOKIE = "mg_session";
function key() {
  const s = process.env.SESSION_SECRET;
  if (!s || s.length < 32) throw new Error("SESSION_SECRET manquant ou trop court (32 caractères minimum)");
  return new TextEncoder().encode(s);
}

export async function startSession(userId) {
  const token = await new SignJWT({ uid: userId }).setProtectedHeader({ alg: "HS256" }).setExpirationTime("30d").sign(key());
  cookies().set(COOKIE, token, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: 60 * 60 * 24 * 30 });
}
export function endSession() { cookies().delete(COOKIE); }

export async function currentUser() {
  const t = cookies().get(COOKIE)?.value;
  if (!t) return null;
  try {
    const { payload } = await jwtVerify(t, key());
    const r = await q("SELECT id, email, name, role, club_id, member_id FROM users WHERE id=$1 AND password_hash IS NOT NULL", [payload.uid]);
    return r.rows[0] || null;
  } catch { return null; }
}
export async function requireUser() {
  const u = await currentUser();
  if (!u) redirect("/login");
  return u;
}

// Niveaux : "read" (tous les rôles du club), "write" (animateur et super admin), "super".
export function canAccessClub(user, clubId) { return user.role === "super" || user.club_id === clubId; }
export function canWrite(user, clubId) { return user.role === "super" || (user.role === "admin" && user.club_id === clubId); }
export async function assertAccess(clubId, level) {
  const user = await requireUser();
  const ok = level === "super" ? user.role === "super" : level === "write" ? canWrite(user, clubId) : canAccessClub(user, clubId);
  if (!ok) throw new Error("Accès refusé");
  return user;
}
