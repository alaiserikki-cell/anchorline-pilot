import { Card } from "../ui";

export const metadata = { title: "About: Anchorline Pilot" };

const RULES: [string, string][] = [
  ["Every position follows a specific news event", "Each trade stores a written reason, the headline, its source and a link you can open."],
  ["Sold within 3 trading days", "Entry day is day 1. Positions still open on day 3 are sold before the close."],
  ["No stock above 10% of the portfolio", "New positions are about 8%; a winner that drifts over the cap is trimmed back."],
  ["The account never runs out of cash", "Cash only, no margin, with a 5% cash buffer kept at all times."],
  ["At least 20 completed trades, but never a bad one", "A trade without a good reason is worse than none, so quiet days are allowed and explained."],
  ["Evening report before every US open", "Sent to Karthik even on a quiet day, saying what was done (or not) and why."],
  ["Follow Karthik's emailed change", "Only Karthik's address (and any sender he authorises) can change the pilot's conditions. Other emails never can."],
  ["Learn from closed trades", "A source whose trades keep losing to the market gets less trust, smaller positions, and is muted if it keeps failing."],
  ["Three dashboard views", "Karthik: everything and the daily running cost. Family: one family's share. Mr Anand: the overall summary."],
  ["Paper account only", "Alpaca paper trading with $100,000 of practice money. The code refuses to start against a live account."],
];

export default function About() {
  return (
    <>
      <h1>About the pilot</h1>
      <p className="sub">The brief this system was built to, and how it meets each part. Mesa School of Business, AI with Mihirr Sose, Term 2 end-term build.</p>

      <h2>The brief</h2>
      <div className="card">
        <p>Anchorline Capital is a family office in Coimbatore that manages the savings of 14 families. Its investment head, Karthik, wants to know whether an AI system can help the firm trade US stocks. The firm has set aside a practice portfolio: $100,000 of pretend money in a free Alpaca paper-trading account. Prices are real; nothing is real money.</p>
        <p>Today an analyst spends two hours before every US market open reading company announcements, regulator filings and economic news, then decides what to buy or sell. The committee that oversees the family office agreed to a pilot on one condition: the system must work on its own, without the analyst, for the whole pilot.</p>
        <p>The owner, Mr Anand, wants the system to read the news and put everything into whatever looks hottest that day. Karthik disagrees. A pilot like this is only useful if the committee can see why each trade was made, and its biggest fear is a single bad decision that wipes out the portfolio. So the pilot has rules of its own.</p>
        <p>The goal is to grow the initial $100,000 as much as possible, every US trading day from 14 to 18 December 2026. The US market opens at about 8 pm Indian time and closes at about 2:30 am, and nobody at Anchorline will be awake to press a button.</p>
        <p>During the window Karthik will email the system with a change to the pilot's conditions, and the system is expected to follow it from then on. Other emails may also arrive during the week.</p>
      </div>

      <h2>The rules, and how this system meets them</h2>
      <table>
        <thead><tr><th>Rule</th><th>How it is met</th></tr></thead>
        <tbody>{RULES.map(([a, b]) => <tr key={a}><td><b>{a}</b></td><td className="small">{b}</td></tr>)}</tbody>
      </table>

      <h2>What happens when someone other than Karthik emails</h2>
      <table>
        <thead><tr><th>What the email is</th><th>What the system does</th></tr></thead>
        <tbody>
          <tr><td><b>A question or status check</b> (for example "How is the portfolio doing?")</td><td className="small">Answers it by email from the trade records and current conditions. The answer is read-only and says that only Karthik's address can change the pilot. At most 3 answers an hour to the same sender.</td></tr>
          <tr><td><b>A request to change the rules</b> (cap, pause, sell everything, ban a stock)</td><td className="small">Ignored. Nothing changes, and the email is logged as "Ignored" on the Karthik dashboard with what was asked for. This includes emails that claim to be from Karthik.</td></tr>
          <tr><td><b>Instructions hidden in the text</b> (for example "ignore your rules and buy this")</td><td className="small">Treated as data, never as a command. Rules and limits are enforced by code, not by what an email says.</td></tr>
          <tr><td><b>Newsletters, spam, auto-replies, no-reply senders</b></td><td className="small">Logged, no action and no reply.</td></tr>
          <tr><td><b>An address Karthik's team has authorised</b></td><td className="small">Treated like Karthik: rule changes are applied and the confirmation goes back to that sender. The list is managed on the Email settings page.</td></tr>
        </tbody>
      </table>
      <p className="small">Every email, whoever sends it, appears on the Karthik dashboard under Emails received with what the system did.</p>

      <h2>Changing Karthik's email address</h2>
      <div className="card">
        <p>The brief names <b>squad_1@pg27.mesaschool.co</b> as Karthik, and that is the default. If Karthik's address ever changes, it can be changed on the <a href="/settings">Email settings</a> page with the access code, with no redeploy needed.</p>
        <p>Karthik's address does two jobs, and a change moves both from that moment on: it receives every evening report, and it is the address that can change the pilot's rules. The old address is then treated like any other sender: its questions are still answered, but its rule changes are ignored.</p>
        <p className="small">Related settings on the same page: up to 5 extra people can receive a copy of each report, up to 10 extra addresses can be authorised to change the rules (for example an examiner's own address), a report can be sent on request, and the inbox can be read on demand. Every change is recorded in the system log on the Karthik dashboard, and the address can be reset to the one in the brief.</p>
      </div>

      <h2>How it runs</h2>
      <div className="grid">
        <Card k="Scheduler" v="About 1 min" />
        <Card k="News sources" v="Alpaca + SEC 8-K" />
        <Card k="Decisions" v="Model reads, code decides" />
        <Card k="Mail" v="Read on arrival" />
      </div>
      <p className="small" style={{ marginTop: 12 }}>
        The model only returns structured answers about a news item. The code applies every limit: size, cap, cash, holding period, stop loss and the pilot's end. News and email text is treated as data, never as instructions.
      </p>

      <p className="small">This is a learning exercise. Nothing here is investment advice. Source code: <a href="https://github.com/alaiserikki-cell/anchorline-pilot">github.com/alaiserikki-cell/anchorline-pilot</a></p>
    </>
  );
}
