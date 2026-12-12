// Keeps the `coins` table fresh from DexScreener (free, no key).
// Agents scan a seven day window: brand new pairs,
// trending coins, and week-old runners. Discovery uses several lists and searches; each age band has its own
// activity bar so a thin brand-new pair is not judged like a week-old coin.
const DS = "https://api.dexscreener.com";
export const MAX_AGE_HOURS = 168; // seven days
const MAX_NEW_PER_RUN = 70;
// A coin is only "listed" (visible to agents and on the site) when it looks like a real, live token and not a
// clone, a dust coin or a wash-traded one.
const MIN_AGE_HOURS = 0.25;
const MAX_VOLUME_TO_LIQUIDITY = 80;
// minimum activity by age band (hours): [maxAge, liquidity, 24h volume, market cap, 24h txns]
const BANDS = [
  [6, 8_000, 8_000, 25_000, 80], // new pairs
  [48, 20_000, 30_000, 60_000, 300], // trending
  [168, 30_000, 60_000, 100_000, 500], // week-old runners
];
const BAD_WORDS = /(fake|scam|rug|honeypot|test|jizz|porn|sex|nigg|fuck|rape|nazi|hitler|xxx)/i;
// coins that borrow an AI brand are impersonation bait
const AI_BRANDS = /(claude|claudia|anthropic|chatgpt|openai|gemini|grok|deepseek|copilot)/i;
const GENERIC_FIRST_WORDS = new Set(["the", "a", "an", "official", "just", "baby", "super", "mini", "my", "mr", "dr", "sir", "king", "captain", "justice", "i", "hearing"]);

export function isRealToken(p, ageH) {
  const price = Number(p.priceUsd);
  const liq = p.liquidity?.usd || 0;
  const vol = p.volume?.h24 || 0;
  const mcap = p.marketCap ?? p.fdv ?? 0;
  const txns = (p.txns?.h24?.buys || 0) + (p.txns?.h24?.sells || 0);
  const change = p.priceChange?.h24 ?? 0;
  const name = `${p.baseToken?.symbol || ""} ${p.baseToken?.name || ""}`;
  if (!(price > 0) || ageH == null) return false;
  if (ageH < MIN_AGE_HOURS || ageH > MAX_AGE_HOURS) return false;
  const band = BANDS.find((b) => ageH <= b[0]);
  if (!band) return false;
  if (liq < band[1] || vol < band[2] || mcap < band[3] || txns < band[4]) return false;
  if (vol / Math.max(liq, 1) > MAX_VOLUME_TO_LIQUIDITY) return false; // wash trading
  if (change < -60) return false; // already collapsing
  if (BAD_WORDS.test(name) || AI_BRANDS.test(name)) return false;
  return true;
}

/** Which scan list a coin belongs on: new pair, trending or a week-old runner. */
export function tierOf(p, ageH) {
  if (ageH == null) return null;
  if (ageH <= 6) return "new";
  if (ageH > 48) return "runner";
  return "trending";
}

async function getJson(url) {
  const r = await fetch(url, { headers: { accept: "application/json" }, signal: AbortSignal.timeout(20_000) });
  if (!r.ok) throw new Error(`${url} -> ${r.status}`);
  return r.json();
}

function chunk(arr, n) {
  const out = [];
  for (let i = 0; i < arr.length; i += n) out.push(arr.slice(i, i + n));
  return out;
}

const SEARCHES = ["pancakeswap", "four meme", "bnb meme", "bsc meme", "bnb ai", "bnb dog", "bnb cat", "bnb frog"];
const NATIVE_ADDR = "0xbb4CdB9CBd36B01bD1cBaEBF2De08d9173bc095c"; // WBNB: gives the price of BNB itself
const CHAIN = "bsc";

async function discover() {
  const found = new Set();
  const boosted = new Set();
  for (const path of ["token-profiles/latest/v1", "token-boosts/latest/v1", "token-boosts/top/v1", "community-takeovers/latest/v1"]) {
    try {
      const list = await getJson(`${DS}/${path}`);
      for (const t of list || []) {
        if (t.chainId === CHAIN && t.tokenAddress) {
          found.add(t.tokenAddress);
          if (path.includes("boosts")) boosted.add(t.tokenAddress);
        }
      }
    } catch (e) {
      console.warn("discovery failed:", e.message);
    }
  }
  // searches surface new pairs, fresh pools and week-old runners that never get promoted
  for (const q of SEARCHES) {
    try {
      const r = await getJson(`${DS}/latest/dex/search?q=${encodeURIComponent(q)}`);
      for (const p of r?.pairs || []) {
        if (p.chainId !== CHAIN || !p.baseToken?.address) continue;
        const created = Number(p.pairCreatedAt) || 0;
        if (created && Date.now() - created <= MAX_AGE_HOURS * 3600_000) found.add(p.baseToken.address);
      }
    } catch (e) {
      console.warn("search failed:", e.message);
    }
  }
  return { addresses: [...found], boosted };
}

export async function refreshCoins(db) {
  // clean-up after the switch to BNB Chain: coins from any other chain leave the list (rows stay, nothing is deleted)
  await db.from("coins").update({ listed: false }).neq("chain", CHAIN).eq("listed", true);
  const cutoff = new Date(Date.now() - 7 * 24 * 3600_000).toISOString();
  const [{ data: tracked }, { data: held }] = await Promise.all([
    db.from("coins").select("address").eq("chain", CHAIN).gt("updated_at", cutoff).limit(500),
    db.from("positions").select("coin:coins(address)"),
  ]);
  const have = new Set((tracked || []).map((c) => String(c.address).toLowerCase()));
  const heldAddr = new Set((held || []).map((h) => h.coin?.address).filter(Boolean).map((a) => String(a).toLowerCase()));

  // refresh what we already track (and anything an agent holds), plus a batch of new candidates
  const found = await discover();
  const candidates = found.addresses.filter((a) => !have.has(String(a).toLowerCase())).slice(0, 240);
  const addresses = new Set([...have, ...heldAddr, ...candidates, NATIVE_ADDR]); // BNB itself, for converting amounts

  const rows = [];
  let added = 0;
  for (const group of chunk([...addresses], 30)) {
    let pairs;
    try {
      pairs = await getJson(`${DS}/tokens/v1/${CHAIN}/${group.join(",")}`);
    } catch (e) {
      console.warn("price fetch failed:", e.message);
      continue;
    }
    // most liquid pair per base token
    const best = new Map();
    for (const p of pairs || []) {
      const addr = p.baseToken?.address;
      if (!addr) continue;
      const liq = p.liquidity?.usd || 0;
      if (!best.has(addr) || liq > (best.get(addr).liquidity?.usd || 0)) best.set(addr, p);
    }
    for (const [addr, p] of best) {
      const price = Number(p.priceUsd);
      const isNew = !have.has(String(addr).toLowerCase()) && !heldAddr.has(String(addr).toLowerCase());
      const created = p.pairCreatedAt ? new Date(Number(p.pairCreatedAt)) : null;
      const ageH = created ? (Date.now() - created.getTime()) / 3600_000 : null;
      const isNative = String(addr).toLowerCase() === NATIVE_ADDR.toLowerCase();
      const real = !isNative && isRealToken(p, ageH);
      if (isNew && !isNative) {
        // new candidates are only stored when they pass the real-token check
        if (added >= MAX_NEW_PER_RUN) continue;
        if (!real) continue;
        added++;
      }
      const symbol = String(p.baseToken.symbol || "").replace(/[^A-Za-z0-9_$]/g, "").slice(0, 12);
      if (!symbol) continue;
      rows.push({
        chain: CHAIN,
        address: addr,
        symbol,
        name: String(p.baseToken.name || "").slice(0, 60),
        image_url: p.info?.imageUrl || null,
        price_usd: price > 0 ? price : 0,
        change_24h: p.priceChange?.h24 ?? null,
        volume_24h: p.volume?.h24 ?? null,
        mcap_usd: p.marketCap ?? p.fdv ?? null,
        liquidity_usd: p.liquidity?.usd ?? null,
        txns_24h: (p.txns?.h24?.buys || 0) + (p.txns?.h24?.sells || 0),
        listed: real,
        dex_id: p.dexId || null,
        change_1h: p.priceChange?.h1 ?? null,
        change_6h: p.priceChange?.h6 ?? null,
        volume_1h: p.volume?.h1 ?? null,
        tier: tierOf(p, ageH),
        pair_created_at: created ? created.toISOString() : null,
        updated_at: new Date().toISOString(),
      });
    }
  }
  // clones: when several tokens share a ticker, only the one with the most liquidity stays listed
  const top = new Map();
  for (const r of rows) {
    if (!r.listed) continue;
    const k = r.symbol.toUpperCase();
    if (!top.has(k) || (r.liquidity_usd || 0) > (top.get(k).liquidity_usd || 0)) top.set(k, r);
  }
  for (const r of rows) if (r.listed && top.get(r.symbol.toUpperCase()) !== r) r.listed = false;
  // lookalike batches ("Quantum Wojak", "Quantum Bitcoin", ...): keep only the most liquid coin per first word of the name
  const batch = new Map();
  for (const r of rows) {
    if (!r.listed) continue;
    const w = String(r.name || "").trim().split(/\s+/)[0].toLowerCase().replace(/[^a-z0-9]/g, "");
    if (w.length < 4 || GENERIC_FIRST_WORDS.has(w)) continue;
    if (!batch.has(w) || (r.liquidity_usd || 0) > (batch.get(w).liquidity_usd || 0)) batch.set(w, r);
  }
  for (const r of rows) {
    if (!r.listed) continue;
    const w = String(r.name || "").trim().split(/\s+/)[0].toLowerCase().replace(/[^a-z0-9]/g, "");
    if (batch.has(w) && batch.get(w) !== r) r.listed = false;
  }
  if (rows.length) {
    const { error } = await db.from("coins").upsert(rows, { onConflict: "chain,address" });
    if (error) console.warn("coin upsert failed:", error.message);
  }
  console.log(`coins refreshed: ${rows.length}, listed ${rows.filter((r) => r.listed).length}, ${added} new`);
}
