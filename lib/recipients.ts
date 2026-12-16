import { config } from "./config";
import { getKv, log, setKv } from "./db";

const KEY = "report_recipients";
export const MAX_EXTRA = 5;
const EMAIL = /^[^\s@<>",;]+@[^\s@<>",;]+\.[^\s@<>",;]{2,}$/;

/** Extra people who also get the report. Karthik is always a recipient and cannot be removed. */
export async function extraRecipients(): Promise<string[]> {
  const l = await getKv<string[]>(KEY, []);
  const k = await getKarthik();
  return l.filter((e) => e !== k);
}
export async function allRecipients(): Promise<string[]> {
  const k = await getKarthik();
  return [...new Set([k, ...config.reportCc, ...(await extraRecipients())])];
}
export async function addRecipient(raw: string): Promise<string> {
  const e = raw.trim().toLowerCase();
  if (!EMAIL.test(e) || e.length > 120) return "That does not look like an email address.";
  if (e === (await getKarthik())) return "Karthik already gets every report.";
  const cur = await extraRecipients();
  if (cur.includes(e)) return "Already on the list.";
  if (cur.length >= MAX_EXTRA) return `At most ${MAX_EXTRA} extra recipients. Remove one first.`;
  await setKv(KEY, [...cur, e]);
  await log("info", `Report recipient added: ${e}`);
  return `Added ${e}.`;
}
export async function removeRecipient(raw: string): Promise<string> {
  const e = raw.trim().toLowerCase();
  const cur = await extraRecipients();
  if (!cur.includes(e)) return "Not on the list.";
  await setKv(KEY, cur.filter((x) => x !== e));
  await log("info", `Report recipient removed: ${e}`);
  return `Removed ${e}.`;
}

const AUTH_KEY = "authorised_senders";
export const MAX_AUTH = 10;

/** Addresses besides Karthik whose emails count as Karthik's (for example the examiner's own address). Set from /settings with the access code. */
export async function extraSenders(): Promise<string[]> {
  const l = await getKv<string[]>(AUTH_KEY, []);
  const k = await getKarthik();
  return l.filter((e) => e !== k);
}
/** Only these addresses can change the pilot's rules or get questions answered. */
export async function isAuthorised(from: string): Promise<boolean> {
  const f = from.trim().toLowerCase();
  return f === (await getKarthik()) || (await extraSenders()).includes(f);
}
export async function addSender(raw: string): Promise<string> {
  const e = raw.trim().toLowerCase();
  if (!EMAIL.test(e) || e.length > 120) return "That does not look like an email address.";
  if (e === (await getKarthik())) return "Karthik is always authorised.";
  const cur = await extraSenders();
  if (cur.includes(e)) return "Already authorised.";
  if (cur.length >= MAX_AUTH) return `At most ${MAX_AUTH} extra authorised senders. Remove one first.`;
  await setKv(AUTH_KEY, [...cur, e]);
  await log("warn", `Authorised sender added (can change pilot rules): ${e}`);
  return `${e} can now change the pilot's rules and ask questions.`;
}
export async function removeSender(raw: string): Promise<string> {
  const e = raw.trim().toLowerCase();
  const cur = await extraSenders();
  if (!cur.includes(e)) return "Not on the list.";
  await setKv(AUTH_KEY, cur.filter((x) => x !== e));
  await log("warn", `Authorised sender removed: ${e}`);
  return `Removed ${e}.`;
}

const KARTHIK_KEY = "karthik_email";
/** Karthik's address: set on /settings if it was changed there, otherwise KARTHIK_EMAIL / the default from the brief. */
export async function getKarthik(): Promise<string> {
  const v = await getKv<string>(KARTHIK_KEY, "");
  return v || config.karthikEmail;
}
export async function setKarthik(raw: string): Promise<string> {
  const e = raw.trim().toLowerCase();
  if (!EMAIL.test(e) || e.length > 120) return "That does not look like an email address.";
  if (e === (await getKarthik())) return "That is already Karthik's address.";
  await setKv(KARTHIK_KEY, e);
  await log("warn", `Karthik's address changed to ${e}: reports go there and only this address (plus authorised senders) can change the pilot`);
  return `Karthik's address is now ${e}.`;
}
export async function resetKarthik(): Promise<string> {
  await setKv(KARTHIK_KEY, "");
  await log("warn", `Karthik's address reset to ${config.karthikEmail}`);
  return `Reset to ${config.karthikEmail}.`;
}
