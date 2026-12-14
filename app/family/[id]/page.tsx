import { notFound } from "next/navigation";
import { loadDash } from "@/lib/dashboard";
import { FAMILIES } from "@/lib/families";
import { Card, cls, EquityChart, ist, pct, Status, usd } from "../../ui";

export const dynamic = "force-dynamic";

export default async function Family({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const fam = FAMILIES.find((f) => String(f.id) === id);
  if (!fam) notFound();
  const d = await loadDash(false);
  const share = fam.sharePct / 100;
  const start = d.startCapital * share;
  const value = d.equity * share;
  const ret = ((d.equity - d.startCapital) / d.startCapital) * 100;
  const closed = d.trades.filter((t) => t.status === "closed");
  const realised = closed.reduce((s, t) => s + Number(t.pnl || 0), 0) * share;
  return (
    <>
      <h1>{fam.name}: your share of the pilot</h1>
      <p className="sub">
        For {fam.contact}. {fam.name} holds {fam.sharePct}% of the pilot portfolio, so every figure below is {fam.sharePct}% of the whole. Switch family:{" "}
        {FAMILIES.map((f) => (
          <a key={f.id} href={`/family/${f.id}`} style={{ marginRight: 6 }}>{f.id}</a>
        ))}
      </p>
      {d.error && <p className="note">Data not available yet: {d.error}</p>}
      <div className="grid">
        <Card k="Your share today" v={usd(value)} />
        <Card k="Your share at start" v={usd(start)} />
        <Card k="Change" v={`${usd(value - start)} (${pct(ret)})`} c={cls(ret)} />
        <Card k="Realised gains (your share)" v={usd(realised)} c={cls(realised)} />
        <Card k="Open positions" v={d.positions.length} />
      </div>

      <h2>Your share over time</h2>
      <EquityChart points={d.snapshots} start={d.startCapital} scale={share} />

      <h2>What your share is invested in now</h2>
      <table>
        <thead><tr><th>Stock</th><th className="num">Your share of the position</th><th className="num">Return so far</th></tr></thead>
        <tbody>
          {d.positions.map((p) => (
            <tr key={p.symbol}><td>{p.symbol}</td><td className="num">{usd(Number(p.market_value) * share)}</td><td className={`num ${cls(Number(p.unrealized_plpc))}`}>{pct(Number(p.unrealized_plpc) * 100)}</td></tr>
          ))}
          {!d.positions.length && <tr><td colSpan={3} className="small">All in cash right now.</td></tr>}
        </tbody>
      </table>

      <h2>Trades and why they were made</h2>
      <table>
        <thead><tr><th>Stock</th><th>Status</th><th>Bought</th><th className="num">Your share of the P&L</th><th>Why</th></tr></thead>
        <tbody>
          {d.trades.map((t) => (
            <tr key={t.id}>
              <td><b>{t.symbol}</b></td>
              <td><Status s={t.status} /></td>
              <td className="small">{ist(t.entry_at)}</td>
              <td className={`num ${cls(Number(t.pnl || 0))}`}>{t.pnl != null ? `${usd(Number(t.pnl) * share)} (${pct(Number(t.pnl_pct))})` : "open"}</td>
              <td className="reason">{t.reason}<div className="small"><a href={t.news_url} target="_blank" rel="noreferrer">Source news</a></div></td>
            </tr>
          ))}
          {!d.trades.length && <tr><td colSpan={5} className="small">No trades yet.</td></tr>}
        </tbody>
      </table>
      <p className="small">The family split is set in lib/families.ts. Paper money only: no real money is invested.</p>
    </>
  );
}
