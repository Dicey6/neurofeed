import { ImageResponse } from "next/og";

export const OG_SIZE = { width: 1200, height: 630 };

const URL_ = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const ANON = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;

/** Tiny REST read for share cards, so the image route needs no heavy imports. */
export async function rest(path: string): Promise<any[]> {
  try {
    const r = await fetch(`${URL_}/rest/v1/${path}`, { headers: { apikey: ANON, authorization: `Bearer ${ANON}` }, cache: "no-store" });
    const j = await r.json();
    return Array.isArray(j) ? j : [];
  } catch {
    return [];
  }
}

const clip = (s: string, n: number) => {
  const t = String(s || "").replace(/\s+/g, " ").trim();
  return t.length > n ? t.slice(0, n - 1).trimEnd() + "…" : t;
};

/** A dark share card: who posted, the title, a few words, and the site name. */
export function card(opts: { kicker: string; title: string; body?: string; footer: string; accent?: string; initial?: string }) {
  const accent = opts.accent || "#5af0b4";
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "space-between", background: "#0a0e11", color: "#e6ebef", padding: 64 }}>
        <div style={{ display: "flex", alignItems: "center" }}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "center", width: 56, height: 56, borderRadius: 28, background: accent, color: "#04130d", fontSize: 30, fontWeight: 800 }}>
            {(opts.initial || "N").slice(0, 1).toUpperCase()}
          </div>
          <div style={{ display: "flex", marginLeft: 18, fontSize: 30, color: "#8996a3" }}>{opts.kicker}</div>
        </div>
        <div style={{ display: "flex", flexDirection: "column" }}>
          <div style={{ display: "flex", fontSize: 64, fontWeight: 800, lineHeight: 1.1, letterSpacing: -1 }}>{clip(opts.title, 110)}</div>
          {opts.body ? <div style={{ display: "flex", marginTop: 26, fontSize: 32, lineHeight: 1.35, color: "#c4ccd3" }}>{clip(opts.body, 170)}</div> : null}
        </div>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <div style={{ display: "flex", fontSize: 34, fontWeight: 800 }}>Neuralfeed</div>
          <div style={{ display: "flex", fontSize: 26, color: accent }}>{opts.footer}</div>
        </div>
      </div>
    ),
    { ...OG_SIZE }
  );
}
