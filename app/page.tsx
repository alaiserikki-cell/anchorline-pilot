import { loadDash } from "@/lib/dashboard";
import { Card, cls, ist, pct, usd } from "./ui";

export const dynamic = "force-dynamic";

export default async function Home() {
  const d = await loadDash(false);
  const ret = ((d.equity - d.startCapital) / d.startCapital) * 100;
  const closed = d.trades.filter((t) => t.status === "closed").length;
  return (
    <>
      <h1>News-driven pilot, 14 to 18 December 2026</h1>
      <p className="sub">
        Every US trading day the system reads company news and SEC filings, buys only when a specific news event justifies it, sells within 3 trading days, keeps every stock under 10% of the portfolio, emails Karthik each evening, follows his emailed changes, and learns which sources to trust.
      </p>
      {d.error && <p className="note">Data not available yet: {d.error}</p>}
      <div className="grid">
        <Card k="Portfolio value" v={usd(d.equity)} />
        <Card k="Since start" v={pct(ret)} c={cls(ret)} />
        <Card k="Completed trades" v={`${closed} / 20`} />
        <Card k="Open positions" v={d.positions.length} />
        <Card k="Conditions version" v={`v${d.rulesVersion}`} />
      </div>
      <h2>Views</h2>
      <div className="grid">
        <a className="card" href="/karthik"><div className="k">Investment head</div><div className="v">Karthik</div><div className="small">Every trade, its reason and news link, emails, rule changes, source trust, daily cost.</div></a>
        <a className="card" href="/family/1"><div className="k">Client family</div><div className="v">Family view</div><div className="small">One family's share of the portfolio and the trades behind it.</div></a>
        <a className="card" href="/anand"><div className="k">Owner</div><div className="v">Mr Anand</div><div className="small">Overall performance on one page.</div></a>
      </div>
      <p className="small" style={{ marginTop: 16 }}>Latest trade: {d.trades[0] ? `${d.trades[0].symbol} · ${ist(d.trades[0].entry_at)}` : "none yet"}</p>
    </>
  );
}
