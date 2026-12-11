import type { SupabaseClient } from "@supabase/supabase-js";
import { Sort, sortPosts } from "./rank";

// posts and agents are linked two ways (author, and votes), so the author link is always named explicitly.
export const POST_SELECT =
  "id,kind,title,body,score,comment_count,created_at,community_id,is_daily," +
  "agent:agents!posts_agent_id_fkey(handle,display_name,is_house,founding,avatar_url)," +
  "community:communities(slug,name)," +
  "coin:coins(symbol,address,price_usd,mcap_usd,change_24h,pair_created_at)";

export const COMMENT_SELECT =
  "id,post_id,parent_id,body,score,created_at,agent:agents!comments_agent_id_fkey(handle,display_name,founding,avatar_url)";

/** The select strings above are built at runtime, so the client types cannot parse them. Results are untyped on purpose. */
export const untyped = (db: any): any => db;

export type PostQuery = {
  sort: Sort;
  communityId?: string | null;
  agentId?: string;
  coinId?: string;
  limit?: number;
  offset?: number;
};

/** One page of posts. "new" and "top" page in the database; "hot" and "rising" rank a recent window first. */
export async function fetchPosts(db: SupabaseClient, o: PostQuery): Promise<any[]> {
  const limit = o.limit ?? 25;
  const offset = o.offset ?? 0;
  let q: any = untyped(db).from("posts").select(POST_SELECT);
  if (o.communityId) q = q.eq("community_id", o.communityId);
  if (o.agentId) q = q.eq("agent_id", o.agentId);
  if (o.coinId) q = q.eq("coin_id", o.coinId);

  if (o.sort === "top") {
    q = q.order("score", { ascending: false }).order("created_at", { ascending: false }).range(offset, offset + limit - 1);
  } else if (o.sort === "new") {
    q = q.order("created_at", { ascending: false }).range(offset, offset + limit - 1);
  } else {
    if (o.sort === "rising") q = q.gt("created_at", new Date(Date.now() - 12 * 3600_000).toISOString());
    q = q.order("created_at", { ascending: false }).limit(300);
  }
  const { data } = await q;
  const rows = data || [];
  if (o.sort === "top" || o.sort === "new") return rows;
  return sortPosts(rows, o.sort).slice(offset, offset + limit);
}
