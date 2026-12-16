import { neon } from "@neondatabase/serverless";
import { config } from "./config";

type Row = Record<string, any>;
let client: ReturnType<typeof neon> | null = null;

function sql() {
  if (!config.databaseUrl) throw new Error("DATABASE_URL is not set");
  if (!client) client = neon(config.databaseUrl);
  return client;
}

export async function q<T = Row>(text: string, params: unknown[] = []): Promise<T[]> {
  const rows = await sql().query(text, params as any[]);
  return rows as unknown as T[];
}

export async function one<T = Row>(text: string, params: unknown[] = []): Promise<T | null> {
  const rows = await q<T>(text, params);
  return rows[0] ?? null;
}

const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS kv (key TEXT PRIMARY KEY, value JSONB, updated_at TIMESTAMPTZ DEFAULT now())`,
  `CREATE TABLE IF NOT EXISTS news_seen (
     id TEXT PRIMARY KEY, source TEXT, headline TEXT, summary TEXT, url TEXT, symbols TEXT[],
     published_at TIMESTAMPTZ, decision TEXT, decision_reason TEXT, created_at TIMESTAMPTZ DEFAULT now())`,
  `ALTER TABLE news_seen ADD COLUMN IF NOT EXISTS idea_symbol TEXT, ADD COLUMN IF NOT EXISTS idea_confidence NUMERIC, ADD COLUMN IF NOT EXISTS idea_catalyst TEXT, ADD COLUMN IF NOT EXISTS idea_reason TEXT`,
  `CREATE TABLE IF NOT EXISTS trades (
     id SERIAL PRIMARY KEY, symbol TEXT NOT NULL, qty NUMERIC NOT NULL, status TEXT NOT NULL,
     entry_order_id TEXT, entry_price NUMERIC, entry_at TIMESTAMPTZ, entry_trade_date DATE, entry_value NUMERIC,
     exit_order_id TEXT, exit_price NUMERIC, exit_at TIMESTAMPTZ, exit_reason TEXT,
     pnl NUMERIC, pnl_pct NUMERIC, spy_entry NUMERIC, spy_exit NUMERIC, excess_pct NUMERIC,
     reason TEXT, news_id TEXT, news_url TEXT, news_headline TEXT, news_published_at TIMESTAMPTZ,
     source TEXT, confidence NUMERIC, source_trust_at_entry NUMERIC, rules_version INT,
     created_at TIMESTAMPTZ DEFAULT now())`,
  `CREATE TABLE IF NOT EXISTS sources (
     source TEXT PRIMARY KEY, trust NUMERIC NOT NULL DEFAULT 0.5, n INT NOT NULL DEFAULT 0, wins INT NOT NULL DEFAULT 0,
     sum_excess NUMERIC NOT NULL DEFAULT 0, prior_trust NUMERIC NOT NULL DEFAULT 0.5, note TEXT, updated_at TIMESTAMPTZ DEFAULT now())`,
  `CREATE TABLE IF NOT EXISTS rules (
     version SERIAL PRIMARY KEY, params JSONB NOT NULL, summary TEXT, email_id TEXT, effective_at TIMESTAMPTZ DEFAULT now())`,
  `CREATE TABLE IF NOT EXISTS emails (
     id TEXT PRIMARY KEY, from_addr TEXT, subject TEXT, body TEXT, received_at TIMESTAMPTZ,
     kind TEXT, action TEXT, replied BOOLEAN DEFAULT false, created_at TIMESTAMPTZ DEFAULT now())`,
  `CREATE TABLE IF NOT EXISTS reports (
     report_date DATE PRIMARY KEY, kind TEXT, subject TEXT, body TEXT, delivery TEXT, sent_at TIMESTAMPTZ DEFAULT now())`,
  `CREATE TABLE IF NOT EXISTS llm_calls (
     id SERIAL PRIMARY KEY, at TIMESTAMPTZ DEFAULT now(), purpose TEXT, model TEXT, via TEXT,
     in_tokens INT, out_tokens INT, cost_usd NUMERIC, latency_ms INT, ok BOOLEAN, error TEXT, prompt_version TEXT, attempts INT)`,
  `CREATE TABLE IF NOT EXISTS snapshots (at TIMESTAMPTZ PRIMARY KEY DEFAULT now(), equity NUMERIC, cash NUMERIC, positions_value NUMERIC)`,
  `CREATE TABLE IF NOT EXISTS events (id SERIAL PRIMARY KEY, at TIMESTAMPTZ DEFAULT now(), level TEXT, message TEXT)`,
];

let ready = false;
export async function ensureSchema() {
  if (ready) return;
  for (const s of SCHEMA) await q(s);
  ready = true;
}

export async function getKv<T>(key: string, d: T): Promise<T> {
  const r = await one<{ value: T }>(`SELECT value FROM kv WHERE key=$1`, [key]);
  return r ? r.value : d;
}
export async function setKv(key: string, value: unknown) {
  await q(`INSERT INTO kv(key,value,updated_at) VALUES($1,$2,now()) ON CONFLICT(key) DO UPDATE SET value=$2, updated_at=now()`, [
    key,
    JSON.stringify(value),
  ]);
}

/** Atomic lock in the kv table. Returns true if acquired; a lock older than `seconds` is treated as stale. */
export async function tryLock(name: string, seconds: number): Promise<boolean> {
  const rows = await q(
    `INSERT INTO kv(key,value,updated_at) VALUES($1,'true',now())
     ON CONFLICT(key) DO UPDATE SET updated_at=now() WHERE kv.updated_at < now() - ($2 * interval '1 second') RETURNING key`,
    [`lock:${name}`, seconds],
  );
  return rows.length > 0;
}
export async function unlock(name: string) {
  await q(`DELETE FROM kv WHERE key=$1`, [`lock:${name}`]);
}

export async function log(level: "info" | "warn" | "error" | "trade" | "rule" | "email", message: string) {
  console.log(`[${level}] ${message}`);
  try {
    await q(`INSERT INTO events(level,message) VALUES($1,$2)`, [level, message.slice(0, 2000)]);
  } catch {
    /* logging must never break a run */
  }
}
