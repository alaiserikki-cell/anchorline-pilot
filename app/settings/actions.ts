"use server";
import { timingSafeEqual } from "node:crypto";
import { redirect } from "next/navigation";
import { config } from "@/lib/config";
import { ensureSchema } from "@/lib/db";
import { processInbox } from "@/lib/inbox";
import { addRecipient, addSender, removeRecipient, removeSender, resetKarthik, setKarthik } from "@/lib/recipients";
import { sendReportNow } from "@/lib/report";

function codeOk(c: string) {
  if (!config.adminCode) return false;
  const a = Buffer.from(c), b = Buffer.from(config.adminCode);
  return a.length === b.length && timingSafeEqual(a, b);
}

export async function act(form: FormData) {
  const op = String(form.get("op") || "");
  let msg: string;
  if (!codeOk(String(form.get("code") || ""))) msg = config.adminCode ? "Wrong access code." : "Changes are switched off: ADMIN_CODE is not set.";
  else {
    await ensureSchema();
    const email = String(form.get("email") || "");
    try {
      if (op === "add") msg = await addRecipient(email);
      else if (op === "remove") msg = await removeRecipient(email);
      else if (op === "set_karthik") msg = await setKarthik(email);
      else if (op === "reset_karthik") msg = await resetKarthik();
      else if (op === "add_auth") msg = await addSender(email);
      else if (op === "remove_auth") msg = await removeSender(email);
      else if (op === "send") msg = await sendReportNow(email || undefined);
      else if (op === "check") msg = `Checked mail now: ${(await processInbox()).join("; ") || "nothing new"}`;
      else msg = "Unknown action.";
    } catch (e) {
      msg = `Failed: ${(e as Error).message.slice(0, 200)}`;
    }
  }
  redirect(`/settings?m=${encodeURIComponent(msg)}`);
}
