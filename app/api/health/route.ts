import { NextResponse } from "next/server";
import { config } from "@/lib/config";
import { getKv } from "@/lib/db";
import { getKarthik } from "@/lib/recipients";
import { mailLive, systemAddress } from "@/lib/mail";

export const dynamic = "force-dynamic";

/** Shows what is configured (never the values) and when the loop last ran. */
export async function GET() {
  let lastTick: unknown = null;
  let db = "not configured";
  if (config.databaseUrl) {
    try {
      lastTick = await getKv("last_tick", null);
      db = "ok";
    } catch (e) {
      db = `error: ${(e as Error).message.slice(0, 120)}`;
    }
  }
  let karthik = config.karthikEmail;
  if (db === "ok") karthik = await getKarthik().catch(() => config.karthikEmail);
  let email = "not configured";
  if (mailLive()) {
    try {
      email = await systemAddress();
    } catch (e) {
      email = `error: ${(e as Error).message.slice(0, 120)}`;
    }
  }
  return NextResponse.json({
    alpaca_paper: !!(config.alpacaKey && config.alpacaSecret) && /paper-api/.test(config.alpacaBase),
    gemini: !!config.geminiKey,
    portkey: !!config.portkeyKey,
    langfuse: !!(config.langfusePublic && config.langfuseSecret),
    cron_secret: !!config.cronSecret,
    database: db,
    system_email: email,
    reports_to: karthik,
    pilot: `${config.pilotStart} to ${config.pilotEnd}`,
    last_tick: lastTick,
  });
}
