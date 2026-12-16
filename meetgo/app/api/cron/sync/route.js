import { NextResponse } from "next/server";
import { syncAll } from "@/lib/sync";
export const dynamic = "force-dynamic";
// Appelée chaque jour par Vercel Cron (en-tête Authorization: Bearer CRON_SECRET).
export async function GET(request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) return NextResponse.json({ error: "Accès refusé" }, { status: 401 });
  const result = await syncAll();
  return NextResponse.json({ ok: true, ...result });
}
