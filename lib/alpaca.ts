import { assertPaper, config } from "./config";

function headers() {
  return {
    "APCA-API-KEY-ID": config.alpacaKey,
    "APCA-API-SECRET-KEY": config.alpacaSecret,
    "content-type": "application/json",
  };
}

async function call(base: string, path: string, init: RequestInit = {}) {
  assertPaper();
  const r = await fetch(base + path, { ...init, headers: { ...headers(), ...(init.headers || {}) }, signal: AbortSignal.timeout(15000), cache: "no-store" });
  const text = await r.text();
  if (!r.ok) throw new Error(`Alpaca ${init.method || "GET"} ${path.split("?")[0]} -> ${r.status} ${text.slice(0, 200)}`);
  return text ? JSON.parse(text) : null;
}
const trading = (p: string, i?: RequestInit) => call(config.alpacaBase, p, i);
const data = (p: string, i?: RequestInit) => call(config.alpacaData, p, i);

export interface Clock { is_open: boolean; next_open: string; next_close: string; timestamp: string }
export interface Account { equity: string; cash: string; buying_power: string; last_equity: string; status: string; trading_blocked: boolean }
export interface Position { symbol: string; qty: string; avg_entry_price: string; market_value: string; current_price: string; unrealized_plpc: string; unrealized_pl: string }
export interface Order { id: string; symbol: string; status: string; filled_avg_price: string | null; filled_qty: string; qty: string | null; side: string; filled_at: string | null }
export interface Asset { symbol: string; tradable: boolean; fractionable: boolean; status: string; exchange: string; name: string }
export interface CalendarDay { date: string; open: string; close: string }

export const getClock = (): Promise<Clock> => trading("/v2/clock");
export const getAccount = (): Promise<Account> => trading("/v2/account");
export const getPositions = (): Promise<Position[]> => trading("/v2/positions");
export const getOrder = (id: string): Promise<Order> => trading(`/v2/orders/${id}`);
export const getOpenOrders = (): Promise<Order[]> => trading("/v2/orders?status=open&limit=100");

export async function getAsset(symbol: string): Promise<Asset | null> {
  try {
    return await trading(`/v2/assets/${encodeURIComponent(symbol)}`);
  } catch {
    return null;
  }
}

export async function getCalendar(start: string, end: string): Promise<CalendarDay[]> {
  return trading(`/v2/calendar?start=${start}&end=${end}`);
}

/** Whole-share market order. Long only: side buy opens, side sell closes. */
export async function submitOrder(symbol: string, qty: number, side: "buy" | "sell", clientId: string): Promise<Order> {
  return trading("/v2/orders", {
    method: "POST",
    body: JSON.stringify({ symbol, qty: String(qty), side, type: "market", time_in_force: "day", client_order_id: clientId.slice(0, 48) }),
  });
}

export async function closePosition(symbol: string): Promise<Order> {
  return trading(`/v2/positions/${encodeURIComponent(symbol)}`, { method: "DELETE" });
}

export async function latestPrice(symbol: string): Promise<number | null> {
  try {
    const j = await data(`/v2/stocks/${encodeURIComponent(symbol)}/trades/latest?feed=iex`);
    const p = Number(j?.trade?.p);
    return Number.isFinite(p) && p > 0 ? p : null;
  } catch {
    return null;
  }
}

export interface NewsItem { id: number; headline: string; summary: string; author: string; created_at: string; updated_at: string; url: string; symbols: string[]; source: string }

export async function getNews(sinceIso: string, limit = 50): Promise<NewsItem[]> {
  const j = await data(`/v1beta1/news?start=${encodeURIComponent(sinceIso)}&limit=${limit}&sort=desc&include_content=false`);
  return (j?.news || []) as NewsItem[];
}
