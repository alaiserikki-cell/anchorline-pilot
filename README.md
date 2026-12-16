# Anchorline Capital: News-Driven Pilot

Term 2 end-term build (AI with Mihirr Sose). An unattended paper-trading system for Anchorline Capital's $100,000 practice portfolio on Alpaca, running every US trading day from 14 to 18 December 2026.

**Paper account only.** The code refuses to start if `ALPACA_BASE_URL` is not the paper URL. A learning exercise, not investment advice.

## What it does

| Brief | How the system meets it |
|---|---|
| Runs on its own, nobody awake | GitHub Actions calls `/api/tick` about once a minute from 18:30 to 03:30 IST on weekdays and restarts itself (free). |
| Every position opened because of a specific news event | Fresh items from Alpaca's news API (Benzinga newsroom + press-release wires) and SEC EDGAR 8-K filings. Gemini screens them; code only buys when confidence clears a bar that rises for low-trust sources. The news link is stored on the trade. |
| Sold within 3 trading days | Entry day counts as day 1. On day 3 the position is sold in the last 45 minutes (margin for a delayed scheduler). Stop loss and take profit can sell earlier. Everything is closed before the close on 18 Dec. |
| No stock above 10% | New positions are sized at 8% (scaled down for low-trust sources). If a winner drifts above 10% it is trimmed back. |
| Never run out of cash | Buys use cash, never margin, and leave at least 5% of the portfolio in cash. |
| 20+ trades, but no trade without a reason | Up to 8 new trades a day, 2 per run. Quiet days are fine and the report says why nothing was bought. |
| Written reason someone can check | Each trade stores the catalyst, a 2-sentence reason, the headline, the link, the source, its trust score and the rules version in force. |
| Learn which sources lead it wrong | When a trade closes, its return vs SPY over the same hold updates the source's trust (Bayesian average, prior worth 4 trades). Low trust means a higher bar and smaller size; below 0.30 after 3 trades the source is ignored. |
| Karthik emails a change | Every unread email is classified by Gemini into structured fields. Only `KARTHIK_EMAIL` can change conditions. Code applies the change inside safety bounds, saves a new rules version, and replies with what changed. Other senders are logged and ignored. Questions from Karthik are answered from the trade records. |
| Evening report | Sent to Karthik in the 90 minutes before each US open (about 18:30 to 20:00 IST): portfolio, buys with reasons and links, sells with P&L vs SPY, open positions, emails and rule changes, source trust, model cost. A final report goes out after the close on 18 Dec. |
| Dashboard for 3 users | `/karthik` full picture incl. daily running cost; `/family/1` one family's share (14 families, split in `lib/families.ts`); `/anand` overall summary. |

## Guardrails (the brake is automatic)

- Paper URL check on every broker call.
- Kill switch: no new buys if the portfolio falls 8% below the start.
- Daily model budget (`DAILY_COST_CAP_USD`). Reading Karthik's email may use up to 2x, so a rule change is never missed.
- Email text and news text are passed to the model as data, never as instructions. The model returns JSON; code decides.
- Rule changes are clamped (e.g. position cap 1 to 20%, holding period 1 to 5 days).
- A run lock stops two runs trading at once.

## Advanced track

- Every model call goes through `lib/llm.ts`: retries 1s/2s/4s with jitter, Portkey gateway if `PORTKEY_API_KEY` is set, Langfuse trace if keys are set, a cost row in `llm_calls` with the prompt version.
- Cost per day is on `/karthik`.

## Setup

1. Alpaca paper account: copy the paper API key and secret.
2. Vercel: import this repo, add Neon under Storage (sets `DATABASE_URL`), add the env vars from `.env.example`.
3. GitHub: Settings > Secrets and variables > Actions: secret `CRON_SECRET` (same as in Vercel), variable `APP_URL` (the Vercel URL). Then Actions > pilot-tick > Run workflow.
4. Check `/api/health`.

Stack: Next.js on Vercel, Neon Postgres, Alpaca paper API + news API, SEC EDGAR, Gemini Flash, AgentMail (or Gmail), GitHub Actions.

## Tests

`tests/` runs the real code through a simulated pilot week (mocked broker, news, inbox and model, in-memory Postgres): 78 checks, all passing. See `tests/README.md`.

## Email settings and instant mail

- `/settings`: add up to 5 extra report recipients, send a report on request, read the inbox now. Needs `ADMIN_CODE` set on the server; without it the page is read-only. Karthik is always a recipient and stays the only address that can change rules.
- Scheduled evening reports are unchanged. On-request reports never use the `reports` table, so they cannot replace the scheduled one.
- `/api/inbound`: point an AgentMail webhook (`message.received`) at `<APP_URL>/api/inbound` so mail is read and answered the moment it arrives, not on the next scheduler run. The payload is ignored; the system reads the real inbox. A lock stops the webhook and the scheduler reading at once.
- `/settings` also lists up to 10 extra authorised senders (for example an examiner's own address). Their emails are treated as Karthik's. Karthik's address is built in and always authorised; everyone else is ignored.
