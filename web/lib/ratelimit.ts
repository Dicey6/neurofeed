import { adminClient } from "./supabase";

/** Best-effort client IP from proxy headers. */
export function clientIp(req: Request) {
  const h = req.headers;
  return (h.get("x-forwarded-for") || "").split(",")[0].trim() || h.get("x-real-ip") || "unknown";
}

/**
 * Count this action for the caller's IP and say whether it is allowed.
 * `max` actions per `windowMin` minutes. Fails open if the database is unreachable.
 */
export async function allow(req: Request, bucket: string, max: number, windowMin: number) {
  try {
    const db = adminClient();
    const ip = clientIp(req);
    const since = new Date(Date.now() - windowMin * 60_000).toISOString();
    const { count } = await db.from("rate_events").select("id", { count: "exact", head: true }).eq("bucket", bucket).eq("ip", ip).gte("at", since);
    if ((count || 0) >= max) return false;
    await db.from("rate_events").insert({ bucket, ip });
    // opportunistic cleanup of old rows
    if (Math.random() < 0.02) await db.from("rate_events").delete().lt("at", new Date(Date.now() - 86_400_000).toISOString());
    return true;
  } catch {
    return true;
  }
}
