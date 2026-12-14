import { getNews } from "./alpaca";
import { config } from "./config";

/**
 * Two public feeds, each split into "sources" the system learns to trust or distrust:
 *  - Alpaca's free news API (Benzinga newsroom + press-release wires it carries)
 *  - SEC EDGAR "latest 8-K filings" (company-filed material events)
 * The trust score is kept per source, so a wire that keeps leading to losing trades counts for less.
 */
export interface Candidate {
  id: string;
  source: string;
  headline: string;
  summary: string;
  url: string;
  symbols: string[];
  publishedAt: string;
}

const WIRES: [RegExp, string][] = [
  [/business ?wire/i, "wire:businesswire"],
  [/globe ?newswire/i, "wire:globenewswire"],
  [/pr ?newswire/i, "wire:prnewswire"],
  [/accesswire|access ?newswire/i, "wire:accesswire"],
  [/newsfile/i, "wire:newsfile"],
];

export function sourceFor(author: string, feed: string) {
  for (const [re, key] of WIRES) if (re.test(author || "")) return key;
  return `newsroom:${(feed || "benzinga").toLowerCase()}`;
}

export const SOURCE_PRIORS: Record<string, number> = {
  "newsroom:benzinga": 0.5,
  "newsroom:fiscal.ai": 0.5,
  "wire:businesswire": 0.5,
  "wire:globenewswire": 0.45,
  "wire:prnewswire": 0.45,
  "wire:accesswire": 0.35,
  "wire:newsfile": 0.35,
  "sec:8-k": 0.5,
};

export async function alpacaCandidates(sinceIso: string): Promise<Candidate[]> {
  const items = await getNews(sinceIso, 50);
  return items
    .filter((n) => n.symbols?.length)
    .map((n) => ({
      id: `alpaca:${n.id}`,
      source: sourceFor(n.author, n.source),
      headline: (n.headline || "").trim(),
      summary: (n.summary || "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim().slice(0, 500),
      url: n.url || `https://www.benzinga.com/`,
      symbols: n.symbols.map((s) => s.toUpperCase()),
      publishedAt: n.created_at,
    }));
}

let tickerMap: Map<string, string> | null = null;
async function cikToTicker() {
  if (tickerMap) return tickerMap;
  const r = await fetch("https://www.sec.gov/files/company_tickers.json", {
    headers: { "user-agent": config.secUserAgent },
    signal: AbortSignal.timeout(15000),
  });
  if (!r.ok) throw new Error(`SEC tickers ${r.status}`);
  const j = (await r.json()) as Record<string, { cik_str: number; ticker: string }>;
  tickerMap = new Map();
  for (const v of Object.values(j)) if (!tickerMap.has(String(v.cik_str))) tickerMap.set(String(v.cik_str), v.ticker.toUpperCase());
  return tickerMap;
}

const decode = (s: string) =>
  s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#39;/g, "'");

export async function secCandidates(sinceIso: string): Promise<Candidate[]> {
  const url = "https://www.sec.gov/cgi-bin/browse-edgar?action=getcurrent&type=8-K&company=&dateb=&owner=include&start=0&count=60&output=atom";
  const r = await fetch(url, { headers: { "user-agent": config.secUserAgent }, signal: AbortSignal.timeout(15000), cache: "no-store" });
  if (!r.ok) throw new Error(`SEC feed ${r.status}`);
  const xml = await r.text();
  const map = await cikToTicker();
  const since = new Date(sinceIso).getTime();
  const out: Candidate[] = [];
  for (const m of xml.matchAll(/<entry>([\s\S]*?)<\/entry>/g)) {
    const e = m[1];
    const title = decode(e.match(/<title>([\s\S]*?)<\/title>/)?.[1] || "");
    const cik = title.match(/\((\d{6,10})\)/)?.[1]?.replace(/^0+/, "");
    const ticker = cik ? map.get(cik) : undefined;
    const updated = e.match(/<updated>([^<]+)<\/updated>/)?.[1] || "";
    if (!ticker || !updated || new Date(updated).getTime() < since) continue;
    const link = e.match(/<link[^>]*href="([^"]+)"/)?.[1] || "";
    const summary = decode(e.match(/<summary[^>]*>([\s\S]*?)<\/summary>/)?.[1] || "")
      .replace(/<[^>]+>/g, " ")
      .replace(/\s+/g, " ")
      .trim();
    const items = summary.match(/Item \d\.\d{2}:[^I]*/g)?.join("; ") || summary;
    const accession = e.match(/accession-number=([\d-]+)/)?.[1] || link;
    out.push({
      id: `sec:${accession}`,
      source: "sec:8-k",
      headline: `${title.replace(/\s*\(Filer\)\s*/, "").trim()}`,
      summary: items.slice(0, 500),
      url: link,
      symbols: [ticker],
      publishedAt: new Date(updated).toISOString(),
    });
  }
  return out;
}
