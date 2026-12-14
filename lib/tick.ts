import * as A from "./alpaca";
import { assertPaper } from "./config";
import { ensureSchema, getKv, log, q, setKv } from "./db";
import { processInbox } from "./inbox";
import { maybeReport } from "./report";
import { currentRules } from "./rules";
import { entryPass, exitPass, reconcile, seedSources } from "./trader";
import { minutesBetween } from "./time";

/** One run of the loop. GitHub Actions calls /api/tick about once a minute during the window. */
export async function tick() {
  assertPaper();
  await ensureSchema();
  const out: Record<string, unknown> = { at: new Date().toISOString() };

  const lock = await getKv<string>("tick_lock", "");
  if (lock && minutesBetween(lock, new Date()) < 1.5) return { ...out, skipped: "another run is in progress" };
  await setKv("tick_lock", new Date().toISOString());
  try {
    await seedSources();
    try {
      out.emails = await processInbox();
    } catch (e) {
      out.emails = `error: ${(e as Error).message}`;
      await log("error", `Inbox: ${(e as Error).message}`);
    }

    const clock = await A.getClock();
    const account = await A.getAccount();
    out.market = clock.is_open ? "open" : "closed";
    out.equity = Number(account.equity);

    const lastSnap = await getKv<string>("last_snapshot", "");
    if (!lastSnap || minutesBetween(lastSnap, new Date()) >= 10) {
      const pv = Number(account.equity) - Number(account.cash);
      await q(`INSERT INTO snapshots(at, equity, cash, positions_value) VALUES(now(),$1,$2,$3) ON CONFLICT DO NOTHING`, [account.equity, account.cash, pv]);
      await setKv("last_snapshot", new Date().toISOString());
    }

    await reconcile();
    const { rules } = await currentRules();
    if (clock.is_open) {
      await exitPass(clock, rules, account);
      const fresh = await currentRules();
      out.entries = await entryPass(clock, fresh.rules, await A.getAccount());
    } else {
      out.report = await maybeReport(clock);
    }
  } finally {
    await setKv("tick_lock", "");
  }
  await setKv("last_tick", out);
  return out;
}
