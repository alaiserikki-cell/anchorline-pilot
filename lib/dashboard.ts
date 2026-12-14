import * as A from "./alpaca";
import { config } from "./config";
import { ensureSchema, getKv, q } from "./db";
import { currentRules, type Rules } from "./rules";

export interface Dash {
  ok: boolean;
  error?: string;
  equity: number;
  cash: number;
  startCapital: number;
  positions: A.Position[];
  trades: any[];
  snapshots: { at: string; equity: number }[];
  costs: { d: string; cost: number; calls: number; tokens: number }[];
  sources: any[];
  rulesVersion: number;
  rules: Rules | null;
  ruleHistory: any[];
  emails: any[];
  events: any[];
  reports: any[];
  lastTick: any;
  news: any[];
}

export async function loadDash(full: boolean): Promise<Dash> {
  const empty: Dash = { ok: false, equity: config.startingCapital, cash: config.startingCapital, startCapital: config.startingCapital, positions: [], trades: [], snapshots: [], costs: [], sources: [], rulesVersion: 0, rules: null, ruleHistory: [], emails: [], events: [], reports: [], lastTick: null, news: [] };
  try {
    await ensureSchema();
    const [trades, snaps, sources] = await Promise.all([
      q(`SELECT * FROM trades WHERE status <> 'cancelled' ORDER BY COALESCE(entry_at, created_at) DESC`),
      q<{ at: string; equity: string }>(`SELECT at, equity FROM snapshots ORDER BY at`),
      q(`SELECT * FROM sources ORDER BY trust DESC`),
    ]);
    let equity = snaps.length ? Number(snaps[snaps.length - 1].equity) : config.startingCapital;
    let cash = equity;
    let positions: A.Position[] = [];
    try {
      const [acct, pos] = await Promise.all([A.getAccount(), A.getPositions()]);
      equity = Number(acct.equity);
      cash = Number(acct.cash);
      positions = pos;
    } catch {
      /* show last snapshot if the broker is unreachable */
    }
    const { version, rules } = await currentRules();
    const d: Dash = {
      ...empty,
      ok: true,
      equity,
      cash,
      positions,
      trades,
      snapshots: snaps.map((s) => ({ at: s.at, equity: Number(s.equity) })),
      sources,
      rulesVersion: version,
      rules,
    };
    if (full) {
      const [costs, ruleHistory, emails, events, reports, lastTick, news] = await Promise.all([
        q<any>(`SELECT to_char(date_trunc('day', at AT TIME ZONE 'Asia/Kolkata'),'YYYY-MM-DD') d, SUM(cost_usd) cost, COUNT(*) calls, SUM(in_tokens+out_tokens) tokens FROM llm_calls GROUP BY 1 ORDER BY 1 DESC`),
        q(`SELECT version, summary, effective_at FROM rules ORDER BY version DESC`),
        q(`SELECT from_addr, subject, kind, action, received_at FROM emails ORDER BY received_at DESC LIMIT 30`),
        q(`SELECT at, level, message FROM events ORDER BY id DESC LIMIT 60`),
        q(`SELECT report_date, kind, subject, delivery, sent_at, body FROM reports ORDER BY sent_at DESC`),
        getKv("last_tick", null),
        q(`SELECT source, headline, url, symbols, decision, decision_reason, published_at FROM news_seen WHERE decision IN ('buy_idea','skip') ORDER BY created_at DESC LIMIT 40`),
      ]);
      Object.assign(d, { costs: costs.map((c) => ({ d: c.d, cost: Number(c.cost), calls: Number(c.calls), tokens: Number(c.tokens) })), ruleHistory, emails, events, reports, lastTick, news });
    }
    return d;
  } catch (e) {
    return { ...empty, error: (e as Error).message };
  }
}
