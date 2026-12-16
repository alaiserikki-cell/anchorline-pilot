const env = (k: string, d = "") => (process.env[k] ?? d).trim();
const num = (k: string, d: number) => {
  const v = parseFloat(env(k));
  return Number.isFinite(v) ? v : d;
};

export const config = {
  alpacaKey: env("ALPACA_KEY_ID"),
  alpacaSecret: env("ALPACA_SECRET_KEY"),
  alpacaBase: env("ALPACA_BASE_URL", "https://paper-api.alpaca.markets").replace(/\/$/, ""),
  alpacaData: "https://data.alpaca.markets",

  geminiKey: env("GEMINI_API_KEY"),
  geminiModel: env("GEMINI_MODEL", "gemini-3.5-flash"),
  priceIn: num("GEMINI_PRICE_IN", 0.3),
  priceOut: num("GEMINI_PRICE_OUT", 2.5),

  portkeyKey: env("PORTKEY_API_KEY"),
  langfusePublic: env("LANGFUSE_PUBLIC_KEY"),
  langfuseSecret: env("LANGFUSE_SECRET_KEY"),
  langfuseHost: env("LANGFUSE_HOST", "https://cloud.langfuse.com").replace(/\/$/, ""),

  agentmailKey: env("AGENTMAIL_API_KEY"),
  agentmailInbox: env("AGENTMAIL_INBOX"),
  gmailUser: env("GMAIL_USER"),
  gmailPass: env("GMAIL_APP_PASSWORD").replace(/\s+/g, ""),
  karthikEmail: env("KARTHIK_EMAIL", "squad_1@pg27.mesaschool.co").toLowerCase(),

  databaseUrl: env("DATABASE_URL") || env("POSTGRES_URL"),
  cronSecret: env("CRON_SECRET"),
  /** Code needed on /settings to change report recipients or send a report on request. Empty = page is read-only. */
  adminCode: env("ADMIN_CODE"),
  /** Comma-separated addresses that always get a copy of every report (kept out of the code so the public repo has no personal addresses). */
  reportCc: env("REPORT_CC").toLowerCase().split(/[\s,;]+/).filter((e) => /^[^@\s]+@[^@\s]+\.[^@\s]{2,}$/.test(e)),

  pilotStart: env("PILOT_START", "2026-12-14"),
  pilotEnd: env("PILOT_END", "2026-12-18"),
  startingCapital: num("STARTING_CAPITAL", 100000),
  dailyCostCap: num("DAILY_COST_CAP_USD", 1.5),
  secUserAgent: env("SEC_USER_AGENT", "Anchorline Pilot (student project) contact@example.com"),
};

/** Paper-only guard: the build must never touch a live account. */
export function assertPaper() {
  if (!/paper-api\.alpaca\.markets/.test(config.alpacaBase)) {
    throw new Error("Refusing to run: ALPACA_BASE_URL is not the paper-trading URL.");
  }
}

export const PROMPT_VERSION = "v1.0-2026-12-14";
