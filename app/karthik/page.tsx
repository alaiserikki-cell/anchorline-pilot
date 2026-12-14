import { loadDash } from "@/lib/dashboard";
import { Card, cls, EquityChart, ist, pct, Status, usd } from "../ui";

export const dynamic = "force-dynamic";

export default async function Karthik() {
  const d = await loadDash(true);
  const ret = ((d.equity - d.startCapital) / d.startCapital) * 100;
  const closed = d.trades.filter((t) => t.status === "closed");
  const wins = closed.filter((t) => Number(t.pnl) > 0).length;
  const realised = closed.reduce((s, t) => s + Number(t.pnl || 0), 0);
  const totalCost = d.costs.reduce((s, c) => s + c.cost, 0);
  const r = d.rules;
  return (
    <>
      <h1>Karthik: full picture</h1>
      <p className="sub">Every trade with its reason and news link, the conditions in force, emails received, what the system learned about its sources, and what it costs to run each day.</p>
      {d.error && <p className="note">Data not available yet: {d.error}</p>}

      <div className="grid">
        <Card k="Portfolio value" v={usd(d.equity)} />
        <Card k="Since start" v={pct(ret)} c={cls(ret)} />
        <Card k="Cash" v={usd(d.cash)} />
        <Card k="Completed trades" v={`${closed.length} / 20`} />
        <Card k="Win rate" v={closed.length ? `${Math.round((wins / closed.length) * 100)}%` : "n/a"} />
        <Card k="Realised P&L" v={usd(realised)} c={cls(realised)} />
        <Card k="Model cost to date" v={usd(totalCost, 3)} />
      </div>

      <h2>Portfolio value</h2>
      <EquityChart points={d.snapshots} start={d.startCapital} />

      <h2>Open positions ({d.positions.length})</h2>
      <table>
        <thead><tr><th>Stock</th><th className="num">Shares</th><th className="num">Avg cost</th><th className="num">Price</th><th className="num">Value</th><th className="num">% of portfolio</th><th className="num">P&L</th></tr></thead>
        <tbody>
          {d.positions.map((p) => (
            <tr key={p.symbol}>
              <td>{p.symbol}</td>
              <td className="num">{p.qty}</td>
              <td className="num">{usd(Number(p.avg_entry_price))}</td>
              <td className="num">{usd(Number(p.current_price))}</td>
              <td className="num">{usd(Number(p.market_value))}</td>
              <td className="num">{((Number(p.market_value) / d.equity) * 100).toFixed(1)}%</td>
              <td className={`num ${cls(Number(p.unrealized_pl))}`}>{usd(Number(p.unrealized_pl))} ({pct(Number(p.unrealized_plpc) * 100)})</td>
            </tr>
          ))}
          {!d.positions.length && <tr><td colSpan={7} className="small">No open positions.</td></tr>}
        </tbody>
      </table>

      <h2>Every trade ({d.trades.length})</h2>
      <table>
        <thead><tr><th>#</th><th>Stock</th><th>Status</th><th>Bought</th><th>Sold</th><th className="num">Return</th><th className="num">vs SPY</th><th>Why (and the news it came from)</th><th>Exit reason</th></tr></thead>
        <tbody>
          {d.trades.map((t) => (
            <tr key={t.id}>
              <td>{t.id}</td>
              <td><b>{t.symbol}</b><div className="small">{Number(t.qty)} sh</div></td>
              <td><Status s={t.status} /></td>
              <td className="small">{ist(t.entry_at)}<br />{t.entry_price ? usd(Number(t.entry_price)) : ""}</td>
              <td className="small">{ist(t.exit_at)}<br />{t.exit_price ? usd(Number(t.exit_price)) : ""}</td>
              <td className={`num ${cls(Number(t.pnl || 0))}`}>{t.pnl_pct != null ? `${pct(Number(t.pnl_pct))}` : ""}<div className="small">{t.pnl != null ? usd(Number(t.pnl)) : ""}</div></td>
              <td className={`num ${cls(Number(t.excess_pct || 0))}`}>{t.excess_pct != null ? pct(Number(t.excess_pct)) : ""}</td>
              <td className="reason">
                {t.reason}
                <div className="small">
                  News: <a href={t.news_url} target="_blank" rel="noreferrer">{t.news_headline}</a> · {t.source} · trust {Number(t.source_trust_at_entry || 0).toFixed(2)} · confidence {Number(t.confidence || 0).toFixed(2)} · rules v{t.rules_version}
                </div>
              </td>
              <td className="small">{t.exit_reason}</td>
            </tr>
          ))}
          {!d.trades.length && <tr><td colSpan={9} className="small">No trades yet.</td></tr>}
        </tbody>
      </table>

      <h2>Cost of running the system, per day</h2>
      <table>
        <thead><tr><th>Day (IST)</th><th className="num">Model calls</th><th className="num">Tokens</th><th className="num">Model cost</th><th>Other</th></tr></thead>
        <tbody>
          {d.costs.map((c) => (
            <tr key={c.d}><td>{c.d}</td><td className="num">{c.calls}</td><td className="num">{c.tokens.toLocaleString()}</td><td className="num">{usd(c.cost, 4)}</td><td className="small">Vercel, Neon, Alpaca data, AgentMail, GitHub Actions: free tiers ($0)</td></tr>
          ))}
          {!d.costs.length && <tr><td colSpan={5} className="small">No model calls yet.</td></tr>}
        </tbody>
      </table>

      <h2>Conditions in force (version {d.rulesVersion})</h2>
      {r && (
        <div className="card">
          Max {r.maxPositionPct}% per stock (new positions sized at {r.targetPositionPct}%) · sell within {r.maxHoldTradingDays} trading days · keep {r.minCashPct}%+ in cash · up to {r.maxNewTradesPerDay} new trades a day · stop loss -{r.stopLossPct}% · take profit +{r.takeProfitPct}% · kill switch at -{r.maxDrawdownPct}%
          {r.tradingPaused && <b> · NEW BUYS PAUSED</b>}
          {r.bannedSymbols.length > 0 && <> · not buying {r.bannedSymbols.join(", ")}</>}
          {r.allowedSymbols.length > 0 && <> · only {r.allowedSymbols.join(", ")}</>}
          {r.instructions.map((i, n) => <div key={n} className="small">Instruction: {i}</div>)}
        </div>
      )}
      <table style={{ marginTop: 10 }}>
        <thead><tr><th>Version</th><th>From</th><th>What changed</th></tr></thead>
        <tbody>
          {d.ruleHistory.map((h) => <tr key={h.version}><td>v{h.version}</td><td className="small">{ist(h.effective_at)}</td><td>{h.summary}</td></tr>)}
          <tr><td>v0</td><td className="small">Start</td><td>The brief: news-driven buys only, sell within 3 trading days, max 10% per stock, never run out of cash.</td></tr>
        </tbody>
      </table>

      <h2>Emails received</h2>
      <table>
        <thead><tr><th>Received</th><th>From</th><th>Subject</th><th>Type</th><th>What the system did</th></tr></thead>
        <tbody>
          {d.emails.map((e, i) => <tr key={i}><td className="small">{ist(e.received_at)}</td><td>{e.from_addr}</td><td>{e.subject}</td><td><span className="pill">{e.kind}</span></td><td>{e.action}</td></tr>)}
          {!d.emails.length && <tr><td colSpan={5} className="small">No emails yet.</td></tr>}
        </tbody>
      </table>

      <h2>What the system learned about its sources</h2>
      <p className="small">After each closed trade, the source behind it gains trust if the trade beat SPY over the same holding period, and loses trust if it did not. Low-trust sources need more confidence and get smaller positions; below 0.30 after 3 trades a source is ignored.</p>
      <table>
        <thead><tr><th>Source</th><th className="num">Trust</th><th className="num">Closed trades</th><th className="num">Beat SPY</th><th className="num">Total excess return</th></tr></thead>
        <tbody>
          {d.sources.map((s) => <tr key={s.source}><td>{s.source}</td><td className="num">{Number(s.trust).toFixed(2)}</td><td className="num">{s.n}</td><td className="num">{s.wins}</td><td className={`num ${cls(Number(s.sum_excess))}`}>{pct(Number(s.sum_excess))}</td></tr>)}
        </tbody>
      </table>

      <h2>Recent screening decisions</h2>
      <table>
        <thead><tr><th>News</th><th>Source</th><th>Decision</th><th>Why</th></tr></thead>
        <tbody>
          {d.news.map((n, i) => (
            <tr key={i}><td><a href={n.url} target="_blank" rel="noreferrer">{n.headline}</a><div className="small">{(n.symbols || []).join(", ")} · {ist(n.published_at)}</div></td><td className="small">{n.source}</td><td><span className="pill">{n.decision}</span></td><td className="small reason">{n.decision_reason}</td></tr>
          ))}
        </tbody>
      </table>

      <h2>Evening reports sent</h2>
      {d.reports.map((r) => (
        <details key={r.report_date} className="card" style={{ marginBottom: 8 }}>
          <summary>{r.subject} · {ist(r.sent_at)} · {r.delivery}</summary>
          <pre className="report">{r.body}</pre>
        </details>
      ))}
      {!d.reports.length && <p className="small">The first report goes out in the 90 minutes before the next US open.</p>}

      <h2>System log</h2>
      <table>
        <tbody>
          {d.events.map((e, i) => <tr key={i}><td className="small" style={{ whiteSpace: "nowrap" }}>{ist(e.at)}</td><td><span className="pill">{e.level}</span></td><td className="small">{e.message}</td></tr>)}
        </tbody>
      </table>
      <p className="small">Last run: {d.lastTick ? `${ist(d.lastTick.at)} · market ${d.lastTick.market} · ${typeof d.lastTick.entries === "string" ? d.lastTick.entries : ""}` : "not yet"}</p>
    </>
  );
}
