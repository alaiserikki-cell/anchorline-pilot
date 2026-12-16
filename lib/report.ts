import * as A from "./alpaca";
import { config } from "./config";
import { getKv, log, one, q, setKv } from "./db";
import { allRecipients, getKarthik } from "./recipients";
import { sendMail } from "./mail";
import { currentRules } from "./rules";
import { dayStats } from "./trader";
import { addDays, etDate, etString } from "./time";

const usd = (n: number) => `$${n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const pct = (n: number) => `${n >= 0 ? "+" : ""}${n.toFixed(2)}%`;

export function appUrl() {
  const u = process.env.APP_URL || (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : "");
  return u.replace(/\/$/, "");
}

/** Build the evening report: what happened since the last one, and what is still open. */
export async function buildReport(kind: "daily" | "final") {
  const last = await one<{ sent_at: string }>(`SELECT sent_at FROM reports ORDER BY sent_at DESC LIMIT 1`);
  const since = last?.sent_at || "2000-01-01";
  const account = await A.getAccount();
  const positions = await A.getPositions();
  const equity = Number(account.equity);
  const opened = await q<any>(`SELECT * FROM trades WHERE entry_at > $1 AND status <> 'cancelled' ORDER BY entry_at`, [since]);
  const closed = await q<any>(`SELECT * FROM trades WHERE exit_at > $1 AND status='closed' ORDER BY exit_at`, [since]);
  const stillOpen = await q<any>(`SELECT *, entry_trade_date::text AS entry_day FROM trades WHERE status IN ('open','pending_exit') ORDER BY entry_at`);
  const all = await q<any>(`SELECT status, pnl FROM trades WHERE status='closed'`);
  const rules = await q<any>(`SELECT version, summary, effective_at FROM rules WHERE effective_at > $1 ORDER BY version`, [since]);
  const emails = await q<any>(`SELECT from_addr, subject, action FROM emails WHERE created_at > $1 ORDER BY created_at`, [since]);
  const cost = await q<any>(`SELECT date_trunc('day', at)::date d, SUM(cost_usd) c, COUNT(*) n FROM llm_calls WHERE at > $1 GROUP BY 1 ORDER BY 1`, [since]);
  const sources = await q<any>(`SELECT source, trust, n, wins FROM sources ORDER BY trust DESC`);
  const { version, rules: r } = await currentRules();

  const lastSession = etDate(new Date(Date.now() - 12 * 3600 * 1000));
  const stats = await dayStats(lastSession);
  const ret = ((equity - config.startingCapital) / config.startingCapital) * 100;
  const realised = all.reduce((s, t) => s + Number(t.pnl || 0), 0);

  const lines: string[] = [];
  lines.push(`Hi Karthik,`, ``);
  lines.push(kind === "final" ? `Final report for the news-driven pilot (paper account, no real money).` : `Evening report before today's US open (paper account, no real money).`, ``);
  lines.push(`PORTFOLIO`);
  lines.push(`- Value: ${usd(equity)} (${pct(ret)} since the start of ${usd(config.startingCapital)})`);
  lines.push(`- Cash: ${usd(Number(account.cash))} | Open positions: ${positions.length}`);
  lines.push(`- Completed trades so far: ${all.length} (target for the pilot: 20) | Realised P&L: ${usd(realised)}`, ``);

  lines.push(`BOUGHT SINCE THE LAST REPORT (${opened.length})`);
  if (!opened.length) {
    lines.push(`- Nothing bought. Why: ${stats.reviewed} news items reviewed, ${stats.sentToModel} screened by the model, ${stats.buyIdeas} cleared the confidence bar.${stats.blocked.length ? ` Blocks: ${stats.blocked.join("; ")}.` : ""} No trade is better than a trade without a good reason.`);
  }
  for (const t of opened) {
    lines.push(`- ${t.symbol}: ${Number(t.qty)} shares @ ${usd(Number(t.entry_price))} (${etString(t.entry_at)}). Reason: ${t.reason}`);
    lines.push(`  News: "${t.news_headline}" (${t.source}) ${t.news_url}`);
  }
  lines.push(``, `SOLD SINCE THE LAST REPORT (${closed.length})`);
  if (!closed.length) lines.push(`- Nothing sold.`);
  for (const t of closed) {
    lines.push(`- ${t.symbol}: ${pct(Number(t.pnl_pct))} (${usd(Number(t.pnl))}), ${pct(Number(t.excess_pct || 0))} vs SPY. Exit: ${t.exit_reason}`);
  }
  lines.push(``, `STILL OPEN (${stillOpen.length})`);
  if (!stillOpen.length) lines.push(`- None.`);
  for (const t of stillOpen) {
    const p = positions.find((x) => x.symbol === t.symbol);
    lines.push(`- ${t.symbol}: bought ${t.entry_day}, ${p ? pct(Number(p.unrealized_plpc) * 100) : "n/a"} so far. Must be sold by the close of trading day ${r.maxHoldTradingDays}.`);
  }
  if (rules.length || emails.length) {
    lines.push(``, `EMAILS AND CONDITION CHANGES`);
    for (const e of emails) lines.push(`- From ${e.from_addr}, "${e.subject}": ${e.action}`);
    for (const x of rules) lines.push(`- Conditions v${x.version} (${etString(x.effective_at)}): ${x.summary}`);
  }
  lines.push(``, `CONDITIONS IN FORCE (v${version})`);
  lines.push(`- Max ${r.maxPositionPct}% per stock, sell within ${r.maxHoldTradingDays} trading days, keep ${r.minCashPct}%+ cash, max ${r.maxNewTradesPerDay} new trades a day${r.tradingPaused ? ", NEW BUYS PAUSED" : ""}${r.bannedSymbols.length ? `, not buying ${r.bannedSymbols.join(", ")}` : ""}${r.allowedSymbols.length ? `, only ${r.allowedSymbols.join(", ")}` : ""}.`);
  for (const i of r.instructions) lines.push(`- ${i}`);
  lines.push(``, `SOURCE TRUST (learned from closed trades)`);
  for (const s of sources) lines.push(`- ${s.source}: ${Number(s.trust).toFixed(2)} (${s.wins}/${s.n} beat SPY)`);
  lines.push(``, `RUNNING COST`);
  if (!cost.length) lines.push(`- No model calls since the last report.`);
  for (const c of cost) lines.push(`- ${String(c.d).slice(0, 10)}: ${usd(Number(c.c))} across ${c.n} model calls (hosting, database and data feeds are on free tiers)`);
  const url = appUrl();
  if (url) lines.push(``, `Full dashboard: ${url}/karthik`);
  lines.push(``, `Anchorline Pilot (automated). A learning exercise; nothing here is investment advice.`);

  const date = kind === "final" ? addDays(config.pilotEnd, 1) : etDate();
  const subject = kind === "final" ? `Anchorline pilot: final report` : `Anchorline pilot: evening report for ${date}`;
  return { date, subject, body: lines.join("\n") };
}

export async function sendReport(kind: "daily" | "final") {
  const { date, subject, body } = await buildReport(kind);
  const karthik = await getKarthik();
  const res = await sendMail({ to: karthik, subject, text: body });
  for (const to of (await allRecipients()).filter((r) => r !== karthik)) {
    const x = await sendMail({ to, subject, text: body });
    await log(x.delivery === "failed" ? "warn" : "info", `Report copy to ${to}: ${x.delivery}${x.error ? ` (${x.error})` : ""}`);
  }
  await q(`INSERT INTO reports(report_date, kind, subject, body, delivery) VALUES($1,$2,$3,$4,$5) ON CONFLICT(report_date) DO UPDATE SET body=$4, delivery=$5, sent_at=now()`, [
    date, kind, subject, body, res.delivery + (res.error ? `: ${res.error}` : ""),
  ]);
  return res;
}

/**
 * A report sent whenever someone asks (settings page). It does not use the reports table, so it can never
 * stand in for the scheduled evening report. Limited to one every 2 minutes.
 */
export async function sendReportNow(extraTo?: string): Promise<string> {
  const last = await getKv<number>("report_now_at", 0);
  if (Date.now() - last < 120000) return "A report was just sent. Please wait two minutes.";
  await setKv("report_now_at", Date.now());
  const { subject, body } = await buildReport("daily");
  const to = [...new Set([...(await allRecipients()), ...(extraTo ? [extraTo.trim().toLowerCase()] : [])])];
  const out: string[] = [];
  for (const t of to) {
    const r = await sendMail({ to: t, subject: `${subject} (sent on request)`, text: body });
    out.push(`${t}: ${r.delivery}${r.error ? ` (${r.error})` : ""}`);
  }
  await log("info", `Report sent on request: ${out.join("; ")}`);
  return `Sent. ${out.join("; ")}`;
}

/** Daily: in the 90 minutes before the open on a trading day. Final: after the close on the last pilot day. */
export async function maybeReport(clock: A.Clock) {
  const now = new Date(clock.timestamp);
  if (!clock.is_open) {
    const toOpen = (new Date(clock.next_open).getTime() - now.getTime()) / 60000;
    const day = etDate(new Date(clock.next_open));
    if (toOpen <= 90 && toOpen > 0 && day >= config.pilotStart && day <= config.pilotEnd) {
      const done = await one(`SELECT 1 FROM reports WHERE report_date=$1`, [day]);
      if (!done) return { sent: "daily", ...(await sendReport("daily")) };
    }
    const today = etDate(now);
    if (today >= config.pilotEnd && now.getTime() > new Date(`${config.pilotEnd}T21:05:00Z`).getTime()) {
      const done = await one(`SELECT 1 FROM reports WHERE kind='final'`);
      if (!done) return { sent: "final", ...(await sendReport("final")) };
    }
  }
  return null;
}
