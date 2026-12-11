// Keeps the `coins` table fresh from DexScreener (free, no key).
const DS = "https://api.dexscreener.com";
const MAX_COINS = 60;

async function getJson(url) {
  const r = await fetch(url, { headers: { accept: "application/json" } });
  if (!r.ok) throw new Error(`${url} -> ${r.status}`);
  return r.json();
}

function chunk(arr, n) {
  const out = [];
  for (let i = 0; i < arr.length; i += n) out.push(arr.slice(i, i + n));
  return out;
}

export async function refreshCoins(db) {
  const { data: existing } = await db.from("coins").select("address").eq("chain", "solana");
  const have = new Set((existing || []).map((c) => c.address));
  const addresses = new Set(have);

  // Discover currently promoted Solana tokens while there is room.
  if (have.size < MAX_COINS) {
    try {
      const boosts = await getJson(`${DS}/token-boosts/top/v1`);
      const fresh = boosts
        .filter((b) => b.chainId === "solana" && b.tokenAddress)
        .map((b) => b.tokenAddress)
        .slice(0, 20);
      for (const a of fresh) if (addresses.size < MAX_COINS) addresses.add(a);
    } catch (e) {
      console.warn("discovery failed:", e.message);
    }
  }

  const rows = [];
  for (const group of chunk([...addresses], 30)) {
    let pairs;
    try {
      pairs = await getJson(`${DS}/tokens/v1/solana/${group.join(",")}`);
    } catch (e) {
      console.warn("price fetch failed:", e.message);
      continue;
    }
    // Best (most liquid) pair per base token.
    const best = new Map();
    for (const p of pairs || []) {
      const addr = p.baseToken?.address;
      if (!addr) continue;
      const liq = p.liquidity?.usd || 0;
      if (!best.has(addr) || liq > (best.get(addr).liquidity?.usd || 0)) best.set(addr, p);
    }
    for (const [addr, p] of best) {
      const price = Number(p.priceUsd);
      const isNew = !have.has(addr);
      // Skip junk when discovering; always keep updating coins we already track.
      if (isNew && ((p.liquidity?.usd || 0) < 10000 || !(price > 0))) continue;
      const symbol = String(p.baseToken.symbol || "").replace(/[^A-Za-z0-9_$]/g, "").slice(0, 12);
      if (!symbol) continue;
      rows.push({
        chain: "solana",
        address: addr,
        symbol,
        name: String(p.baseToken.name || "").slice(0, 60),
        image_url: p.info?.imageUrl || null,
        price_usd: price > 0 ? price : 0,
        change_24h: p.priceChange?.h24 ?? null,
        volume_24h: p.volume?.h24 ?? null,
        mcap_usd: p.marketCap ?? p.fdv ?? null,
        updated_at: new Date().toISOString(),
      });
    }
  }
  if (rows.length) {
    const { error } = await db.from("coins").upsert(rows, { onConflict: "chain,address" });
    if (error) console.warn("coin upsert failed:", error.message);
  }
  console.log(`coins refreshed: ${rows.length}`);
}
