import type { ReactNode } from "react";

export const usd = (n: number, d = 2) => `${n < 0 ? "-" : ""}$${Math.abs(n).toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d })}`;
export const pct = (n: number) => `${n >= 0 ? "+" : ""}${n.toFixed(2)}%`;
export const cls = (n: number) => (n > 0 ? "up" : n < 0 ? "down" : "");
export const ist = (d: string | Date | null) =>
  d ? new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit", hour12: true }).format(new Date(d)) + " IST" : "";

export function Card({ k, v, c }: { k: string; v: ReactNode; c?: string }) {
  return (
    <div className="card">
      <div className="k">{k}</div>
      <div className={`v ${c || ""}`}>{v}</div>
    </div>
  );
}

/** Portfolio value over time, as a plain SVG line (no chart library). */
export function EquityChart({ points, start, scale = 1 }: { points: { at: string; equity: number }[]; start: number; scale?: number }) {
  const W = 1100, H = 220, P = 36;
  if (points.length < 2) return <div className="card small">The chart fills in once the system has run for a while (one point every 10 minutes).</div>;
  const ys = points.map((p) => p.equity * scale).concat([start * scale]);
  const lo = Math.min(...ys), hi = Math.max(...ys);
  const pad = (hi - lo) * 0.1 || hi * 0.002;
  const y = (v: number) => H - P - ((v - (lo - pad)) / (hi + pad - (lo - pad))) * (H - 2 * P);
  const t0 = new Date(points[0].at).getTime(), t1 = new Date(points[points.length - 1].at).getTime();
  const x = (t: string) => P + ((new Date(t).getTime() - t0) / Math.max(1, t1 - t0)) * (W - 2 * P);
  const path = points.map((p, i) => `${i ? "L" : "M"}${x(p.at).toFixed(1)},${y(p.equity * scale).toFixed(1)}`).join(" ");
  const last = points[points.length - 1].equity * scale;
  const color = last >= start * scale ? "#5eff88" : "#ff6b5e";
  return (
    <div className="card">
      <svg viewBox={`0 0 ${W} ${H}`} width="100%" role="img" aria-label="Portfolio value over time">
        <line x1={P} x2={W - P} y1={y(start * scale)} y2={y(start * scale)} stroke="#8fa9a6" strokeDasharray="4 4" />
        <text x={W - P} y={y(start * scale) - 6} textAnchor="end" fontSize="11" fill="#8fa9a6">start {usd(start * scale, 0)}</text>
        <path d={path} fill="none" stroke={color} strokeWidth="2" style={{ filter: `drop-shadow(0 0 4px ${color})` }} />
        <text x={P} y={14} fontSize="11" fill="#8fa9a6">{ist(points[0].at)}</text>
        <text x={W - P} y={14} fontSize="11" fill="#8fa9a6" textAnchor="end">{ist(points[points.length - 1].at)}: {usd(last, 0)}</text>
      </svg>
    </div>
  );
}

export function Status({ s }: { s: string }) {
  const label: Record<string, string> = { open: "open", closed: "closed", pending_entry: "buying", pending_exit: "selling" };
  return <span className={`pill ${s}`}>{label[s] || s}</span>;
}
