// Runs first: env vars and a controllable clock.
Object.assign(process.env, {
  ALPACA_KEY_ID: "test",
  ALPACA_SECRET_KEY: "test",
  ALPACA_BASE_URL: "https://paper-api.alpaca.markets",
  GEMINI_API_KEY: "test",
  AGENTMAIL_API_KEY: "test",
  AGENTMAIL_INBOX: "pilot@agentmail.to",
  KARTHIK_EMAIL: "squad_1@pg27.mesaschool.co",
  DATABASE_URL: "postgres://sim",
  CRON_SECRET: "x",
  PILOT_START: "2026-12-14",
  PILOT_END: "2026-12-18",
  STARTING_CAPITAL: "100000",
  DAILY_COST_CAP_USD: "1.5",
  APP_URL: "https://sim.example",
});

const RealDate = Date;
let now = RealDate.parse("2026-12-14T14:00:00Z");
export const clock = {
  set(iso: string) { now = RealDate.parse(iso); },
  add(min: number) { now += min * 60000; },
  now: () => now,
};
class FakeDate extends RealDate {
  constructor(...a: any[]) {
    if (a.length === 0) super(now);
    else super(...(a as [any]));
  }
  static now() { return now; }
}
(globalThis as any).Date = FakeDate;

// silence app logs unless DEBUG
const origLog = console.log;
(globalThis as any).__log = origLog;
if (!process.env.DEBUG) console.log = () => {};
