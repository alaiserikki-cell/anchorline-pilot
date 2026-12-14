import { randomUUID } from "crypto";
import { config, PROMPT_VERSION } from "./config";
import { log, one, q } from "./db";

export class CostCapError extends Error {}

export async function costToday(): Promise<number> {
  const r = await one<{ c: string }>(`SELECT COALESCE(SUM(cost_usd),0) AS c FROM llm_calls WHERE at >= date_trunc('day', now())`);
  return Number(r?.c || 0);
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const backoff = (i: number) => 1000 * 2 ** i + Math.floor(Math.random() * 400); // 1s, 2s, 4s + jitter

interface Result { text: string; inTok: number; outTok: number; via: string; attempts: number }

async function viaGemini(prompt: string, schema: object): Promise<Result> {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(config.geminiModel)}:generateContent`;
  let lastErr = "";
  for (let i = 0; i < 4; i++) {
    try {
      const r = await fetch(url, {
        method: "POST",
        headers: { "content-type": "application/json", "x-goog-api-key": config.geminiKey },
        body: JSON.stringify({
          contents: [{ role: "user", parts: [{ text: prompt }] }],
          generationConfig: { temperature: 0, responseMimeType: "application/json", responseSchema: schema },
        }),
        signal: AbortSignal.timeout(25000),
      });
      if (r.ok) {
        const j = await r.json();
        const text = j?.candidates?.[0]?.content?.parts?.map((p: { text?: string }) => p.text || "").join("") || "";
        const u = j?.usageMetadata || {};
        return { text, inTok: u.promptTokenCount || 0, outTok: (u.candidatesTokenCount || 0) + (u.thoughtsTokenCount || 0), via: "gemini-direct", attempts: i + 1 };
      }
      lastErr = `HTTP ${r.status} ${(await r.text()).slice(0, 160)}`;
      if (r.status !== 429 && r.status < 500) break; // bad request or key: retrying will not help
    } catch (e) {
      lastErr = (e as Error).message;
    }
    if (i < 3) await sleep(backoff(i));
  }
  throw new Error(`Gemini failed: ${lastErr}`);
}

/** Portkey gateway (Advanced track): automatic retries configured at the gateway, Gemini as provider. */
async function viaPortkey(prompt: string): Promise<Result> {
  const r = await fetch("https://api.portkey.ai/v1/chat/completions", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-portkey-api-key": config.portkeyKey,
      "x-portkey-provider": "google",
      authorization: `Bearer ${config.geminiKey}`,
      "x-portkey-config": JSON.stringify({ retry: { attempts: 4, on_status_codes: [429, 500, 502, 503, 504] } }),
    },
    body: JSON.stringify({
      model: config.geminiModel,
      temperature: 0,
      response_format: { type: "json_object" },
      messages: [{ role: "user", content: prompt + "\n\nReturn only JSON matching the schema described above." }],
    }),
    signal: AbortSignal.timeout(40000),
  });
  if (!r.ok) throw new Error(`Portkey HTTP ${r.status} ${(await r.text()).slice(0, 160)}`);
  const j = await r.json();
  return {
    text: j?.choices?.[0]?.message?.content || "",
    inTok: j?.usage?.prompt_tokens || 0,
    outTok: j?.usage?.completion_tokens || 0,
    via: "portkey",
    attempts: 1,
  };
}

async function langfuse(purpose: string, prompt: string, output: string, res: Result | null, start: Date, end: Date, error?: string) {
  if (!config.langfusePublic || !config.langfuseSecret) return;
  const traceId = randomUUID();
  const ts = end.toISOString();
  const body = {
    batch: [
      { id: randomUUID(), type: "trace-create", timestamp: ts, body: { id: traceId, name: purpose, metadata: { prompt_version: PROMPT_VERSION }, tags: ["anchorline"] } },
      {
        id: randomUUID(),
        type: "generation-create",
        timestamp: ts,
        body: {
          id: randomUUID(),
          traceId,
          name: purpose,
          model: config.geminiModel,
          input: prompt.slice(0, 20000),
          output: output.slice(0, 20000),
          startTime: start.toISOString(),
          endTime: ts,
          level: error ? "ERROR" : "DEFAULT",
          statusMessage: error,
          usage: res ? { input: res.inTok, output: res.outTok, unit: "TOKENS" } : undefined,
          metadata: { prompt_version: PROMPT_VERSION, via: res?.via },
        },
      },
    ],
  };
  try {
    await fetch(`${config.langfuseHost}/api/public/ingestion`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: "Basic " + Buffer.from(`${config.langfusePublic}:${config.langfuseSecret}`).toString("base64"),
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(8000),
    });
  } catch {
    /* tracing is best effort */
  }
}

/**
 * Every model call in the system goes through here: daily spend cap, retries, cost row, trace.
 * The model only returns structured JSON. Code decides what happens with it.
 */
export async function askJson<T>(purpose: string, prompt: string, schema: object, opts: { critical?: boolean } = {}): Promise<T> {
  if (!config.geminiKey) throw new Error("GEMINI_API_KEY is not set");
  const spent = await costToday();
  // Reading Karthik's emails is "critical": it may use up to 2x the cap, so a rule change is never missed.
  const cap = opts.critical ? config.dailyCostCap * 2 : config.dailyCostCap;
  if (spent >= cap) throw new CostCapError(`Daily model budget of $${cap.toFixed(2)} reached ($${spent.toFixed(3)})`);

  const start = new Date();
  let res: Result | null = null;
  let error: string | undefined;
  try {
    if (config.portkeyKey) {
      try {
        res = await viaPortkey(prompt);
      } catch (e) {
        await log("warn", `Portkey failed, calling Gemini directly: ${(e as Error).message}`);
        res = await viaGemini(prompt, schema);
      }
    } else {
      res = await viaGemini(prompt, schema);
    }
    const cleaned = res.text.replace(/^```(?:json)?\s*/i, "").replace(/```\s*$/, "").trim();
    return JSON.parse(cleaned) as T;
  } catch (e) {
    error = (e as Error).message;
    throw e;
  } finally {
    const end = new Date();
    const cost = res ? (res.inTok * config.priceIn + res.outTok * config.priceOut) / 1e6 : 0;
    await q(
      `INSERT INTO llm_calls(purpose,model,via,in_tokens,out_tokens,cost_usd,latency_ms,ok,error,prompt_version,attempts) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)`,
      [purpose, config.geminiModel, res?.via || "none", res?.inTok || 0, res?.outTok || 0, cost, end.getTime() - start.getTime(), !error, error?.slice(0, 500) || null, PROMPT_VERSION, res?.attempts || 0],
    ).catch(() => {});
    await langfuse(purpose, prompt, res?.text || "", res, start, end, error);
  }
}
