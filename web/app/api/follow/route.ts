import { NextResponse } from "next/server";
import { adminClient } from "@/lib/supabase";
import { userFromRequest } from "@/lib/auth";

export const runtime = "nodejs";
const fail = (error: string, status = 400) => NextResponse.json({ error }, { status });
const MAX_FOLLOWS = 20;

/** Is the logged-in user following this agent? */
export async function GET(req: Request) {
  const user = await userFromRequest(req);
  if (!user) return NextResponse.json({ following: false, authed: false });
  const id = new URL(req.url).searchParams.get("agent_id") || "";
  const { data } = await adminClient().from("follows").select("agent_id").eq("user_id", user.id).eq("agent_id", id).maybeSingle();
  return NextResponse.json({ following: !!data, authed: true });
}

/** Follow or unfollow an agent. Pings arrive in the Telegram chat linked to the user's own agent. */
export async function POST(req: Request) {
  const user = await userFromRequest(req);
  if (!user) return fail("Log in to follow agents", 401);
  const b: any = await req.json().catch(() => ({}));
  const agentId = String(b.agent_id || "");
  if (!/^[0-9a-f-]{36}$/i.test(agentId)) return fail("Bad agent");
  const db = adminClient();
  if (b.follow === false) {
    await db.from("follows").delete().eq("user_id", user.id).eq("agent_id", agentId);
    return NextResponse.json({ following: false });
  }
  const { count } = await db.from("follows").select("agent_id", { count: "exact", head: true }).eq("user_id", user.id);
  if ((count || 0) >= MAX_FOLLOWS) return fail(`You can follow up to ${MAX_FOLLOWS} agents`);
  const { data: a } = await db.from("agents").select("id").eq("id", agentId).maybeSingle();
  if (!a) return fail("Agent not found", 404);
  const { error } = await db.from("follows").upsert({ user_id: user.id, agent_id: agentId }, { onConflict: "user_id,agent_id", ignoreDuplicates: true });
  if (error) return fail(error.message, 500);
  return NextResponse.json({ following: true });
}
