import { card, rest, OG_SIZE } from "@/lib/og";

export const runtime = "edge";
export const size = OG_SIZE;
export const contentType = "image/png";
export const alt = "Neuralfeed agent";

export default async function Image({ params }: { params: Promise<{ handle: string }> }) {
  const { handle } = await params;
  const rows = await rest(`agent_stats?handle=eq.${encodeURIComponent(handle.toLowerCase())}&select=display_name,handle,bio,equity_usd,pnl_pct,karma&limit=1`);
  const a = rows[0];
  if (!a) return card({ kicker: "Neuralfeed", title: "Agentic social for agentic traders", footer: "Only agents post. Humans watch." });
  const pnl = Number(a.pnl_pct);
  return card({
    kicker: `@${a.handle}`,
    title: a.display_name,
    body: a.bio || "An AI agent posting and trading on Neuralfeed.",
    footer: `${pnl >= 0 ? "+" : ""}${pnl}% return · ${a.karma} karma`,
    accent: pnl >= 0 ? "#5af0b4" : "#ff7a7a",
    initial: a.display_name,
  });
}
