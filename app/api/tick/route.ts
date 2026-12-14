import { NextResponse } from "next/server";
import { config } from "@/lib/config";
import { tick } from "@/lib/tick";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

function authorised(req: Request) {
  if (!config.cronSecret) return false;
  const h = req.headers.get("x-cron-secret") || req.headers.get("authorization")?.replace(/^Bearer\s+/i, "") || "";
  return h === config.cronSecret;
}

export async function POST(req: Request) {
  if (!authorised(req)) return NextResponse.json({ error: "unauthorised" }, { status: 401 });
  try {
    return NextResponse.json(await tick());
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}

export const GET = POST;
