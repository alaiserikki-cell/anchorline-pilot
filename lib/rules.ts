import { one, q } from "./db";

/** The pilot's conditions. Version 0 = the brief. Karthik's emails create new versions. */
export interface Rules {
  maxPositionPct: number; // no single stock above this % of the portfolio (brief: 10)
  targetPositionPct: number; // size of a new position, kept below the cap so price moves don't breach it
  maxHoldTradingDays: number; // sell within N trading days (brief: 3; entry day counts as day 1)
  minCashPct: number; // keep at least this much cash; the account must never run out
  maxNewTradesPerDay: number;
  maxNewTradesPerRun: number;
  minConfidence: number; // model confidence needed, before adjusting for source trust
  stopLossPct: number;
  takeProfitPct: number;
  maxDrawdownPct: number; // kill switch: no new buys if equity falls this far below the start
  bannedSymbols: string[];
  allowedSymbols: string[]; // empty = any US stock
  tradingPaused: boolean;
  closeAllRequested: boolean;
  noEntriesFirstMinutes: number;
  noEntriesLastMinutes: number;
  minPrice: number;
  instructions: string[]; // Karthik's free-text conditions, given to the model on every decision
}

export const DEFAULT_RULES: Rules = {
  maxPositionPct: 10,
  targetPositionPct: 8,
  maxHoldTradingDays: 3,
  minCashPct: 5,
  maxNewTradesPerDay: 8,
  maxNewTradesPerRun: 2,
  minConfidence: 0.65,
  stopLossPct: 4,
  takeProfitPct: 6,
  maxDrawdownPct: 8,
  bannedSymbols: [],
  allowedSymbols: [],
  tradingPaused: false,
  closeAllRequested: false,
  noEntriesFirstMinutes: 5,
  noEntriesLastMinutes: 30,
  minPrice: 5,
  instructions: [],
};

export async function currentRules(): Promise<{ version: number; rules: Rules }> {
  const r = await one<{ version: number; params: Rules }>(`SELECT version, params FROM rules ORDER BY version DESC LIMIT 1`);
  if (!r) return { version: 0, rules: DEFAULT_RULES };
  return { version: r.version, rules: { ...DEFAULT_RULES, ...r.params } };
}

export interface RuleChange {
  max_position_pct?: number | null;
  max_hold_trading_days?: number | null;
  min_cash_pct?: number | null;
  max_new_trades_per_day?: number | null;
  stop_loss_pct?: number | null;
  take_profit_pct?: number | null;
  ban_symbols?: string[] | null;
  unban_symbols?: string[] | null;
  only_symbols?: string[] | null;
  pause_trading?: boolean | null;
  resume_trading?: boolean | null;
  close_all_positions?: boolean | null;
  other_instruction?: string | null;
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const syms = (a?: string[] | null) => (a || []).map((s) => s.trim().toUpperCase()).filter((s) => /^[A-Z.]{1,6}$/.test(s));

/** Code applies the change, inside bounds that keep the account safe whatever an email says. */
export function applyChange(base: Rules, c: RuleChange): { rules: Rules; notes: string[] } {
  const r: Rules = { ...base, bannedSymbols: [...base.bannedSymbols], allowedSymbols: [...base.allowedSymbols], instructions: [...base.instructions] };
  const notes: string[] = [];
  const setNum = (key: keyof Rules, v: number | null | undefined, lo: number, hi: number, label: string) => {
    if (v === null || v === undefined || !Number.isFinite(v)) return;
    const b = clamp(v, lo, hi);
    (r as any)[key] = b;
    notes.push(b === v ? `${label} set to ${b}` : `${label} requested ${v}, applied ${b} (safety bound ${lo} to ${hi})`);
  };
  setNum("maxPositionPct", c.max_position_pct, 1, 20, "Max position size (% of portfolio)");
  if (c.max_position_pct) r.targetPositionPct = Math.max(0.5, Math.min(r.targetPositionPct, r.maxPositionPct * 0.8));
  setNum("maxHoldTradingDays", c.max_hold_trading_days, 1, 5, "Max holding period (trading days)");
  setNum("minCashPct", c.min_cash_pct, 2, 100, "Minimum cash (% of portfolio)");
  setNum("maxNewTradesPerDay", c.max_new_trades_per_day, 0, 20, "Max new trades per day");
  setNum("stopLossPct", c.stop_loss_pct, 0.5, 20, "Stop loss (%)");
  setNum("takeProfitPct", c.take_profit_pct, 0.5, 50, "Take profit (%)");
  const ban = syms(c.ban_symbols);
  if (ban.length) {
    r.bannedSymbols = [...new Set([...r.bannedSymbols, ...ban])];
    notes.push(`No new buys in: ${ban.join(", ")}`);
  }
  const unban = syms(c.unban_symbols);
  if (unban.length) {
    r.bannedSymbols = r.bannedSymbols.filter((s) => !unban.includes(s));
    notes.push(`Allowed again: ${unban.join(", ")}`);
  }
  const only = syms(c.only_symbols);
  if (only.length) {
    r.allowedSymbols = only;
    notes.push(`Only trade: ${only.join(", ")}`);
  }
  if (c.pause_trading) {
    r.tradingPaused = true;
    notes.push("New buys paused (existing positions still sold on schedule)");
  }
  if (c.resume_trading) {
    r.tradingPaused = false;
    notes.push("New buys resumed");
  }
  if (c.close_all_positions) {
    r.closeAllRequested = true;
    notes.push("Close all open positions at the next market session");
  }
  const instr = (c.other_instruction || "").trim();
  if (instr) {
    r.instructions.push(instr.slice(0, 400));
    notes.push(`Standing instruction added: "${instr.slice(0, 200)}"`);
  }
  return { rules: r, notes };
}

export async function saveRules(rules: Rules, summary: string, emailId: string | null) {
  const r = await one<{ version: number }>(`INSERT INTO rules(params, summary, email_id) VALUES($1,$2,$3) RETURNING version`, [JSON.stringify(rules), summary, emailId]);
  return r!.version;
}

export async function ruleHistory() {
  return q<{ version: number; summary: string; effective_at: string; params: Rules }>(`SELECT version, summary, effective_at, params FROM rules ORDER BY version DESC`);
}
