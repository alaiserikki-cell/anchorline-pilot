import nodemailer from "nodemailer";
import { config } from "./config";

/** Same email setup as the Glowleaf mid-term: AgentMail (preferred) or Gmail SMTP/IMAP. */
const AM = "https://api.agentmail.to/v0";
const useAgentMail = () => !!config.agentmailKey;
const gmailLive = () => !useAgentMail() && !!(config.gmailUser && config.gmailPass);
export const mailLive = () => useAgentMail() || gmailLive();

async function am(path: string, init: RequestInit = {}) {
  const r = await fetch(AM + path, {
    ...init,
    headers: { authorization: `Bearer ${config.agentmailKey}`, "content-type": "application/json", ...(init.headers || {}) },
    signal: AbortSignal.timeout(20000),
  });
  const text = await r.text();
  if (!r.ok) throw new Error(`AgentMail ${init.method || "GET"} ${path.split("?")[0]} -> HTTP ${r.status} ${text.slice(0, 200)}`);
  return text ? JSON.parse(text) : {};
}

let inbox: { id: string; email: string } | null = null;
async function ensureInbox() {
  if (inbox) return inbox;
  if (config.agentmailInbox) {
    inbox = { id: config.agentmailInbox.toLowerCase(), email: config.agentmailInbox.toLowerCase() };
    return inbox;
  }
  const list = await am("/inboxes?limit=50");
  const found = (list.inboxes || []).find((i: { inbox_id: string }) => /anchorline/i.test(i.inbox_id)) || null;
  if (found) inbox = { id: found.inbox_id, email: found.email || found.inbox_id };
  else {
    const created = await am("/inboxes", { method: "POST", body: JSON.stringify({ username: `anchorline-pilot-${Math.random().toString(36).slice(2, 6)}`, display_name: "Anchorline Pilot" }) });
    inbox = { id: created.inbox_id, email: created.email || created.inbox_id };
  }
  return inbox;
}

export async function systemAddress() {
  if (useAgentMail()) return (await ensureInbox()).email;
  return gmailLive() ? config.gmailUser : "(email not configured)";
}

function toHtml(text: string) {
  const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const linkify = (s: string) => s.replace(/(https?:\/\/[^\s<]+)/g, '<a href="$1">$1</a>');
  const paras = linkify(esc(text.trim()))
    .split(/\n{2,}/)
    .map((p) => `<p style="margin:0 0 12px">${p.replace(/\n/g, "<br>")}</p>`)
    .join("");
  return `<!doctype html><html><body><div style="font-family:Arial,Helvetica,sans-serif;font-size:14px;line-height:1.5;color:#1f1f1f;max-width:680px">${paras}</div></body></html>`;
}

export interface SendResult { delivery: "sent" | "simulated" | "failed"; messageId?: string; error?: string }

export async function sendMail(o: { to: string; subject: string; text: string; inReplyTo?: string | null }): Promise<SendResult> {
  if (!mailLive()) return { delivery: "simulated" };
  try {
    if (useAgentMail()) {
      const ib = await ensureInbox();
      const headers = o.inReplyTo ? { "In-Reply-To": o.inReplyTo, References: o.inReplyTo } : undefined;
      const r = await am(`/inboxes/${encodeURIComponent(ib.id)}/messages/send`, {
        method: "POST",
        body: JSON.stringify({ to: o.to, subject: o.subject, text: o.text, html: toHtml(o.text), ...(headers ? { headers } : {}) }),
      });
      return { delivery: "sent", messageId: r.message_id };
    }
    const tx = nodemailer.createTransport({ host: "smtp.gmail.com", port: 465, secure: true, auth: { user: config.gmailUser, pass: config.gmailPass } });
    const info = await tx.sendMail({
      from: `Anchorline Pilot <${config.gmailUser}>`,
      to: o.to,
      subject: o.subject,
      text: o.text,
      html: toHtml(o.text),
      ...(o.inReplyTo ? { inReplyTo: o.inReplyTo, references: [o.inReplyTo] } : {}),
    });
    return { delivery: "sent", messageId: info.messageId };
  } catch (e) {
    return { delivery: "failed", error: (e as Error).message.slice(0, 300) };
  }
}

export interface InboundMail { messageId: string; from: string; subject: string; text: string; date: Date }

export function stripQuoted(text: string) {
  const lines = text.replace(/\r/g, "").split("\n");
  const out: string[] = [];
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i];
    if (/^\s*>/.test(l)) continue;
    if (/^\s*On\s/.test(l) && (/wrote:\s*$/i.test(l) || /wrote:\s*$/i.test(lines[i + 1] ?? ""))) break;
    if (/^-{2,}\s*Original Message/i.test(l)) break;
    if (/^\s*From:\s.+/i.test(l) && out.length) break;
    out.push(l);
  }
  return out.join("\n").trim();
}

const addr = (from: string) => (from.match(/<([^>]+)>/)?.[1] || from).trim().toLowerCase();

/** All unread mail since `since` (any sender: other emails may arrive too). Skips ids already handled. */
export async function fetchUnread(since: Date, alreadyDone: (ids: string[]) => Promise<Set<string>>, max = 10): Promise<InboundMail[]> {
  if (!mailLive()) return [];
  if (useAgentMail()) {
    const ib = await ensureInbox();
    const after = new Date(since.getTime() - 86400000).toISOString();
    const list = await am(`/inboxes/${encodeURIComponent(ib.id)}/messages?limit=100&labels=unread&after=${encodeURIComponent(after)}`);
    const cands = ((list.messages || []) as { message_id: string; from: string; labels?: string[] }[])
      .filter((m) => !(m.labels || []).includes("sent") && addr(m.from || "") !== ib.email)
      .reverse();
    const done = await alreadyDone(cands.map((m) => m.message_id));
    const out: InboundMail[] = [];
    for (const m of cands.filter((x) => !done.has(x.message_id)).slice(0, max)) {
      const full = await am(`/inboxes/${encodeURIComponent(ib.id)}/messages/${encodeURIComponent(m.message_id)}`);
      out.push({
        messageId: m.message_id,
        from: addr(m.from || ""),
        subject: full.subject || "",
        text: stripQuoted(String(full.extracted_text || full.text || full.preview || "")),
        date: new Date(full.timestamp || Date.now()),
      });
      // Not marked read here: the emails table is the record of what was handled, so a failed read is retried.
    }
    return out;
  }
  const { ImapFlow } = await import("imapflow");
  const { simpleParser } = await import("mailparser");
  const client = new ImapFlow({ host: "imap.gmail.com", port: 993, secure: true, auth: { user: config.gmailUser, pass: config.gmailPass }, logger: false });
  const out: InboundMail[] = [];
  await client.connect();
  try {
    const lock = await client.getMailboxLock("INBOX");
    try {
      const uids = (await client.search({ seen: false, since: new Date(since.getTime() - 86400000) }, { uid: true })) || [];
      for (const uid of uids.slice(-max)) {
        const m = await client.fetchOne(String(uid), { source: true }, { uid: true });
        if (!m || !m.source) continue;
        const p = await simpleParser(m.source);
        const id = p.messageId || `uid-${uid}`;
        if ((await alreadyDone([id])).has(id)) continue;
        out.push({ messageId: id, from: (p.from?.value?.[0]?.address || "").toLowerCase(), subject: p.subject || "", text: stripQuoted(p.text || ""), date: p.date || new Date() });
        await client.messageFlagsAdd(String(uid), ["\\Seen"], { uid: true });
      }
    } finally {
      lock.release();
    }
  } finally {
    await client.logout().catch(() => {});
  }
  return out;
}
