import { clock } from "./setup";

// ---------------- Market ----------------
export const market = {
  cash: 100000,
  positions: new Map<string, { qty: number; avg: number }>(),
  prices: new Map<string, number>([["SPY", 600]]),
  orders: new Map<string, any>(),
  orderLog: [] as any[],
  rejectNext: false,
};
export const setPrice = (s: string, p: number) => market.prices.set(s, p);
const equity = () => market.cash + [...market.positions].reduce((s, [k, v]) => s + v.qty * (market.prices.get(k) || v.avg), 0);

const TRADING_DAYS = ["2026-12-14", "2026-12-15", "2026-12-16", "2026-12-17", "2026-12-18", "2026-12-21", "2026-12-22"];
function clockState() {
  const n = clock.now();
  const d = new Date(n).toISOString().slice(0, 10);
  const openT = (day: string) => Date.parse(`${day}T14:30:00Z`);
  const closeT = (day: string) => Date.parse(`${day}T21:00:00Z`);
  const isDay = TRADING_DAYS.includes(d);
  const is_open = isDay && n >= openT(d) && n < closeT(d);
  const nextOpenDay = TRADING_DAYS.find((x) => openT(x) > n)!;
  const nextCloseDay = TRADING_DAYS.find((x) => closeT(x) > n)!;
  return { is_open, timestamp: new Date(n).toISOString(), next_open: new Date(openT(nextOpenDay)).toISOString(), next_close: new Date(closeT(nextCloseDay)).toISOString() };
}

// ---------------- News ----------------
export const news: any[] = [];
let newsId = 1;
export function addNews(symbol: string, headline: string, author = "Benzinga Newsdesk", extraSymbols: string[] = []) {
  news.push({ id: newsId++, headline, summary: headline + " (details)", author, source: "benzinga", created_at: new Date(clock.now()).toISOString(), updated_at: new Date(clock.now()).toISOString(), url: `https://news.example/${newsId}`, symbols: [symbol, ...extraSymbols] });
}

// ---------------- Email ----------------
export const inbox: any[] = [];
export const sent: any[] = [];
let mailId = 1;
export function receiveEmail(from: string, subject: string, text: string) {
  inbox.push({ message_id: `<m${mailId++}@mail>`, from, subject, text, timestamp: new Date(clock.now()).toISOString(), labels: ["unread", "received"] });
}

// ---------------- Model ----------------
export const modelCalls: string[] = [];
export let modelFailNext = 0;
export const failModel = (n: number) => (modelFailNext = n);

function modelReply(prompt: string): any {
  if (prompt.includes("You screen fresh")) {
    modelCalls.push("screen");
    const items = prompt.split("\n").filter((l) => l.startsWith('{"id"')).map((l) => JSON.parse(l));
    return {
      decisions: items.map((it: any) => {
        const good = /beats|upgrade|approval|acquired|contract/i.test(it.headline);
        return { id: it.id, symbol: it.symbols[0], action: good ? "buy" : "skip", confidence: good ? (/weak/i.test(it.headline) ? 0.6 : 0.82) : 0.2, catalyst: good ? "Positive catalyst" : "None", reason: `Headline: ${it.headline}. ${good ? "Should lift the stock." : "Not a catalyst."}` };
      }),
    };
  }
  if (prompt.includes("You read emails sent")) {
    modelCalls.push("classify");
    const body = prompt.split("<<<BODY")[1] || "";
    const c: any = {};
    const m = body.match(/no single stock above (\d+)%/i);
    if (m) c.max_position_pct = Number(m[1]);
    const b = body.match(/do not buy ([A-Z]{1,5})/);
    if (b) c.ban_symbols = [b[1]];
    if (/pause/i.test(body)) c.pause_trading = true;
    if (/resume/i.test(body)) c.resume_trading = true;
    if (/sell everything|close all/i.test(body)) c.close_all_positions = true;
    if (/avoid biotech/i.test(body)) c.other_instruction = "Avoid biotech stocks";
    const isChange = Object.keys(c).length > 0 || /change|from now on/i.test(body);
    const kind = isChange ? "rule_change" : /\?/.test(body) ? "question" : "other";
    return { kind, summary: body.trim().slice(0, 60), changes: c };
  }
  if (prompt.includes("You answer an email")) {
    modelCalls.push("answer");
    return { reply: "We bought XYZ because it beat estimates (see trade record)." };
  }
  throw new Error("unknown prompt");
}

// ---------------- fetch router ----------------
const json = (o: any, status = 200) => new Response(JSON.stringify(o), { status, headers: { "content-type": "application/json" } });
let oid = 1;

(globalThis as any).fetch = async (input: any, init: any = {}) => {
  const url = new URL(typeof input === "string" ? input : input.url);
  const method = (init.method || "GET").toUpperCase();
  const body = init.body ? JSON.parse(init.body) : null;
  const p = url.pathname;

  if (url.host === "paper-api.alpaca.markets") {
    if (p === "/v2/clock") return json(clockState());
    if (p === "/v2/account") return json({ equity: String(equity()), cash: String(market.cash), buying_power: String(market.cash * 2), last_equity: "100000", status: "ACTIVE", trading_blocked: false });
    if (p === "/v2/positions" && method === "GET")
      return json([...market.positions].map(([s, v]) => { const px = market.prices.get(s)!; return { symbol: s, qty: String(v.qty), avg_entry_price: String(v.avg), market_value: String(v.qty * px), current_price: String(px), unrealized_pl: String((px - v.avg) * v.qty), unrealized_plpc: String((px - v.avg) / v.avg) }; }));
    if (p.startsWith("/v2/assets/")) {
      const s = decodeURIComponent(p.split("/").pop()!);
      if (s === "NOTRADE") return json({ symbol: s, tradable: false, status: "inactive" });
      return json({ symbol: s, tradable: true, fractionable: true, status: "active", exchange: "NASDAQ", name: s });
    }
    if (p === "/v2/calendar") {
      const s = url.searchParams.get("start")!, e = url.searchParams.get("end")!;
      return json(TRADING_DAYS.filter((d) => d >= s && d <= e).map((d) => ({ date: d, open: "09:30", close: "16:00" })));
    }
    if (p === "/v2/orders" && method === "POST") {
      const id = `o${oid++}`;
      const px = market.prices.get(body.symbol)!;
      const qty = Number(body.qty);
      if (market.rejectNext) { market.rejectNext = false; const o = { id, symbol: body.symbol, status: "rejected", filled_avg_price: null, filled_qty: "0", side: body.side }; market.orders.set(id, o); return json(o); }
      if (body.side === "buy") {
        market.cash -= qty * px;
        const cur = market.positions.get(body.symbol);
        market.positions.set(body.symbol, cur ? { qty: cur.qty + qty, avg: (cur.avg * cur.qty + px * qty) / (cur.qty + qty) } : { qty, avg: px });
      } else {
        const cur = market.positions.get(body.symbol)!;
        if (!cur || cur.qty < qty) throw new Error(`oversell ${body.symbol}`);
        market.cash += qty * px;
        if (cur.qty === qty) market.positions.delete(body.symbol); else cur.qty -= qty;
      }
      const o = { id, symbol: body.symbol, status: "filled", filled_avg_price: String(px), filled_qty: String(qty), qty: String(qty), side: body.side, filled_at: new Date(clock.now()).toISOString() };
      market.orders.set(id, o);
      market.orderLog.push({ t: new Date(clock.now()).toISOString(), ...o });
      return json(o);
    }
    if (p.startsWith("/v2/orders/")) return json(market.orders.get(p.split("/").pop()!));
    return json({ message: "not mocked " + p }, 404);
  }
  if (url.host === "data.alpaca.markets") {
    if (p.includes("/trades/latest")) { const s = p.split("/")[3]; const px = market.prices.get(s); return px ? json({ trade: { p: px } }) : json({}, 404); }
    if (p === "/v1beta1/news") { const start = Date.parse(url.searchParams.get("start")!); return json({ news: news.filter((n) => Date.parse(n.created_at) >= start).reverse() }); }
  }
  if (url.host === "www.sec.gov") {
    if (p.includes("company_tickers")) return json({});
    return new Response("<feed></feed>", { status: 200 });
  }
  if (url.host === "generativelanguage.googleapis.com") {
    if (modelFailNext > 0) { modelFailNext--; return json({ error: "overloaded" }, 503); }
    const prompt = body.contents[0].parts[0].text;
    const out = modelReply(prompt);
    return json({ candidates: [{ content: { parts: [{ text: JSON.stringify(out) }] } }], usageMetadata: { promptTokenCount: Math.round(prompt.length / 4), candidatesTokenCount: 200 } });
  }
  if (url.host === "api.agentmail.to") {
    if (p.endsWith("/messages/send")) { sent.push({ ...body, at: new Date(clock.now()).toISOString() }); return json({ message_id: `<s${sent.length}@x>` }); }
    if (p.endsWith("/messages")) return json({ messages: inbox.filter((m) => m.labels.includes("unread")).map((m) => ({ message_id: m.message_id, from: m.from, timestamp: m.timestamp, labels: m.labels })) });
    const id = decodeURIComponent(p.split("/").pop()!);
    const m = inbox.find((x) => x.message_id === id);
    if (m) return json({ ...m, extracted_text: m.text });
  }
  if (url.host.includes("langfuse") || url.host.includes("portkey")) return json({});
  return json({ message: "unmocked " + url.host + p }, 500);
};
