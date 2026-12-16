import { NextResponse } from "next/server";
import { ensureSchema } from "@/lib/db";
import { processInbox } from "@/lib/inbox";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * Mail arrives here the moment it is delivered (point an AgentMail webhook for "message.received" at this URL),
 * so replies do not wait for the scheduler. The payload is ignored: we only use it as a nudge and read the
 * real inbox ourselves, so a forged request can do nothing except make the system check its mail.
 */
export async function POST() {
  try {
    await ensureSchema();
    return NextResponse.json({ processed: await processInbox() });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}
export const GET = POST;
