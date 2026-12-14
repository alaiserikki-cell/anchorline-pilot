import { loadDash } from "@/lib/dashboard";
import { Card, cls, EquityChart, pct, usd } from "../ui";

export const dynamic = "force-dynamic";

export default async function Anand() {
  const d = await loadDash(false);
  const ret = ((d.equity - d.startCapital) / d.startCapital) * 100;
  const closed = d.trades.filter((t) => t.status === "closed");
  const wins = closed.filter((t) => Number(t.pnl) > 0);
  const best = [...closed].sort((a, b) => Number(b.pnl_pct) - Number(a.pnl_pct))[0];
  const worst = [...closed].sort((a, b) => Number(a.pnl_pct) - Number(b.pnl_pct))[0];
  const largest = d.positions.reduce((m, p) => Math.max(m, (Number(p.market_value) / d.equity) * 100), 0);
  return (
    <>
      <h1>Mr Anand: how the portfolio is doing</h1>
      <p className="sub">The whole pilot on one page.</p>
      {d.error && <p className="note">Data not available yet: {d.error}</p>}
      <div className="grid">
        <Card k="Portfolio value" v={usd(d.equity, 0)} />
        <Card k="Gain / loss" v={`${usd(d.equity - d.startCapital, 0)}`} c={cls(ret)} />
        <Card k="Return" v={pct(ret)} c={cls(ret)} />
        <Card k="Trades completed" v={`${closed.length} (target 20)`} />
        <Card k="Winning trades" v={closed.length ? `${wins.length} of ${closed.length}` : "n/a"} />
        <Card k="Biggest single stock" v={`${largest.toFixed(1)}% (cap 10%)`} />
      </div>
      <h2>Portfolio value</h2>
      <EquityChart points={d.snapshots} start={d.startCapital} />
      <h2>Highlights</h2>
      <div className="card">
        {best ? <p>Best trade: <b>{best.symbol}</b> {pct(Number(best.pnl_pct))}. {best.reason}</p> : <p>No completed trades yet.</p>}
        {worst && worst !== best && <p>Worst trade: <b>{worst.symbol}</b> {pct(Number(worst.pnl_pct))}. {worst.exit_reason}</p>}
        <p className="small">Why not put everything into the day's hottest stock: the committee set a 10% limit per stock so that one bad call cannot wipe out the portfolio, and every trade has to come from a specific news event that someone can check.</p>
      </div>
    </>
  );
}
