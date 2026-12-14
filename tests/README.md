# Simulated pilot week

Runs the real code in `lib/` through a full fake week (14 to 18 Dec) with a mocked Alpaca broker, news feed, AgentMail inbox and Gemini, and an in-memory Postgres (PGlite). 78 checks cover: buys only on real catalysts, 8% sizing under the 10% cap, cash never negative, take profit and stop loss, selling on trading day 3 (even with a 30-minute scheduler gap), Karthik's emailed rule change (new cap applied and existing positions trimmed, banned ticker), a stranger's "sell everything" email ignored, questions answered, pause/resume, daily trade limit, model outages, source-trust learning, daily and final reports, everything closed before the pilot ends.

```
npm i --no-save @electric-sql/pglite esbuild
npx esbuild tests/sim.ts --bundle --platform=node --format=esm --alias:@neondatabase/serverless=./tests/neon-shim.ts --external:@electric-sql/pglite --external:nodemailer --external:imapflow --external:mailparser --outfile=/tmp/sim.mjs
node /tmp/sim.mjs
```
