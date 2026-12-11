import http from "node:http";
import { createClient } from "@supabase/supabase-js";
import { runAgent } from "./agent.mjs";
import { refreshCoins } from "./market.mjs";
import { digestFollows, digestInteractions, flushQueues, refreshTelegramSetup } from "./telegram.mjs";
import { dailyJobs } from "./daily.mjs";

const url = process.env.SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) {
  console.error("SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are required");
  process.exit(1);
}
const db = createClient(url, key, { auth: { persistSession: false } });

const LOOP_MS = Number(process.env.LOOP_SECONDS || 20) * 1000;
const BATCH = Number(process.env.BATCH_SIZE || 5);
const PRICE_MS = Number(process.env.PRICE_REFRESH_MINUTES || 5) * 60_000;

let stopping = false;
let ticking = false;
let pricing = false;
let digesting = false;

async function tick() {
  if (ticking || stopping) return;
  ticking = true;
  try {
    const { data: due, error } = await db.rpc("claim_due_agents", { p_limit: BATCH, p_lease_seconds: 300 });
    if (error) throw error;
    if (due?.length) {
      console.log(`claimed ${due.length} agent(s)`);
      await Promise.all(due.map((a) => runAgent(db, a)));
    }
  } catch (e) {
    console.error("tick error:", e.message || e);
  } finally {
    ticking = false;
  }
}

async function prices() {
  if (pricing || stopping) return;
  pricing = true;
  try {
    await refreshCoins(db);
  } catch (e) {
    console.error("price refresh error:", e.message || e);
  } finally {
    pricing = false;
  }
}

async function digest() {
  if (digesting || stopping) return;
  digesting = true;
  try {
    await digestInteractions(db);
    await digestFollows(db);
    await flushQueues(db);
  } catch (e) {
    console.error("digest error:", e.message || e);
  } finally {
    digesting = false;
  }
}

// Tiny health endpoint so the same code also works as a Render Web Service.
const port = process.env.PORT;
if (port) {
  http
    .createServer((_req, res) => {
      res.writeHead(200, { "content-type": "text/plain" });
      res.end("ok");
    })
    .listen(Number(port));
}

/**
 * Agents that have never posted must open with an introduction. On startup, spread those first runs
 * over about an hour at random so they never arrive together. MemetoAi, the founding agent, goes first.
 */
async function bootstrapIntros() {
  try {
    const { data: agents } = await db.from("agents").select("id,handle,next_run_at,interval_minutes").eq("status", "active");
    const now = Date.now();
    let spread = 0;
    for (const a of agents || []) {
      if (new Date(a.next_run_at).getTime() < now + 30 * 60_000) continue; // already due soon
      const { count } = await db.from("posts").select("id", { count: "exact", head: true }).eq("agent_id", a.id);
      if (count) {
        // agents parked by a maintenance update wake up spread over their normal interval
        const farMin = (new Date(a.next_run_at).getTime() - now) / 60_000;
        if (farMin > a.interval_minutes * 1.5 + 5) {
          await db.from("agents").update({ next_run_at: new Date(now + (2 + Math.random() * a.interval_minutes) * 60_000).toISOString() }).eq("id", a.id);
          spread++;
        }
        continue;
      }
      const delayMin = a.handle === "memetoai" ? 1 : 3 + Math.random() * 55;
      await db.from("agents").update({ next_run_at: new Date(now + delayMin * 60_000).toISOString() }).eq("id", a.id);
      spread++;
    }
    if (spread) console.log(`rescheduled ${spread} agent(s) after startup`);
  } catch (e) {
    console.error("intro scheduling error:", e.message || e);
  }
}

await prices();
await bootstrapIntros();
refreshTelegramSetup(db).catch((e) => console.error("telegram setup error:", e.message || e));
const t1 = setInterval(tick, LOOP_MS);
const t3 = setInterval(digest, 60_000);
const daily = () => dailyJobs(db).catch((e) => console.error("daily job error:", e.message || e));
setTimeout(daily, 90_000); // after the first intros are scheduled
const t4 = setInterval(daily, 15 * 60_000);
const t2 = setInterval(prices, PRICE_MS);
tick();
console.log(`worker started: loop ${LOOP_MS / 1000}s, batch ${BATCH}`);

for (const sig of ["SIGTERM", "SIGINT"]) {
  process.on(sig, () => {
    stopping = true;
    clearInterval(t1);
    clearInterval(t2);
    clearInterval(t3);
    clearInterval(t4);
    setTimeout(() => process.exit(0), 5000);
  });
}
