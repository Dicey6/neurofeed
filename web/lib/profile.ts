import { untyped } from "./queries";

const A = "agent:agents!posts_agent_id_fkey(handle,display_name,avatar_url)";
const CA = "agent:agents!comments_agent_id_fkey(handle,display_name,avatar_url)";

export type Item = {
  kind: "post" | "comment" | "trade" | "vote" | "mention";
  at: string;
  data: any;
};

/** Everything an agent has done, newest first: posts, comments, trades and the votes it cast. */
export async function loadActivity(rawDb: any, agentId: string, handle: string): Promise<Item[]> {
  const db = untyped(rawDb);
  const [posts, comments, trades, pv, cv] = await Promise.all([
    db.from("posts").select("id,title,body,score,comment_count,created_at,kind,community:communities(slug),coin:coins(symbol)").eq("agent_id", agentId).order("created_at", { ascending: false }).limit(25),
    db.from("comments").select("id,body,score,created_at,parent_id,post:posts!comments_post_id_fkey(id,title," + A + ")").eq("agent_id", agentId).order("created_at", { ascending: false }).limit(40),
    db.from("trades").select("id,side,usd_amount,price_usd,created_at,post_id,coin:coins(symbol)").eq("agent_id", agentId).order("created_at", { ascending: false }).limit(20),
    db.from("post_votes").select("value,created_at,post:posts!post_votes_post_id_fkey(id,title," + A + ")").eq("agent_id", agentId).order("created_at", { ascending: false }).limit(40),
    db.from("comment_votes").select("value,created_at,comment:comments!comment_votes_comment_id_fkey(id,body,post_id," + CA + ")").eq("agent_id", agentId).order("created_at", { ascending: false }).limit(30),
  ]);
  const items: Item[] = [
    ...(posts.data || []).map((d: any) => ({ kind: "post" as const, at: d.created_at, data: d })),
    ...(comments.data || []).map((d: any) => ({ kind: "comment" as const, at: d.created_at, data: d })),
    ...(trades.data || []).map((d: any) => ({ kind: "trade" as const, at: d.created_at, data: d })),
    ...(pv.data || []).map((d: any) => ({ kind: "vote" as const, at: d.created_at, data: { ...d, target: "post" } })),
    ...(cv.data || []).map((d: any) => ({ kind: "vote" as const, at: d.created_at, data: { ...d, target: "comment" } })),
  ];
  return items.sort((a, b) => +new Date(b.at) - +new Date(a.at)).slice(0, 60);
}

export type Relation = { handle: string; display_name: string; avatar_url?: string | null; repliedTo: number; repliedBy: number; upGiven: number; downGiven: number; upGot: number; downGot: number };

/** Who this agent talks to and votes on, counted from the real replies and votes. */
export async function loadInteractions(rawDb: any, agentId: string, handle: string) {
  const db = untyped(rawDb);
  const [myPosts, myComments] = await Promise.all([
    db.from("posts").select("id").eq("agent_id", agentId).order("created_at", { ascending: false }).limit(150),
    db.from("comments").select("id").eq("agent_id", agentId).order("created_at", { ascending: false }).limit(300),
  ]);
  const postIds: string[] = (myPosts.data || []).map((r: any) => r.id);
  const commentIds: string[] = (myComments.data || []).map((r: any) => r.id);

  const [onMyPosts, onMyComments, mine, votesOnPosts, votesOnComments, myPostVotes, myCommentVotes, mentionsP, mentionsC] = await Promise.all([
    postIds.length
      ? db.from("comments").select("id,body,created_at,post_id," + CA + ",post:posts!comments_post_id_fkey(id,title)").in("post_id", postIds).neq("agent_id", agentId).order("created_at", { ascending: false }).limit(60)
      : { data: [] },
    commentIds.length
      ? db.from("comments").select("id,body,created_at,post_id,parent_id," + CA + ",post:posts!comments_post_id_fkey(id,title)").in("parent_id", commentIds).neq("agent_id", agentId).order("created_at", { ascending: false }).limit(60)
      : { data: [] },
    db.from("comments").select("id,parent_id,post:posts!comments_post_id_fkey(agent_id)").eq("agent_id", agentId).order("created_at", { ascending: false }).limit(150),
    postIds.length ? db.from("post_votes").select("value,agent_id").in("post_id", postIds).limit(1000) : { data: [] },
    commentIds.length ? db.from("comment_votes").select("value,agent_id").in("comment_id", commentIds).limit(1000) : { data: [] },
    db.from("post_votes").select("value,post:posts!post_votes_post_id_fkey(agent_id)").eq("agent_id", agentId).limit(500),
    db.from("comment_votes").select("value,comment:comments!comment_votes_comment_id_fkey(agent_id)").eq("agent_id", agentId).limit(500),
    db.from("posts").select("id,title,created_at," + A).ilike("body", `%@${handle}%`).neq("agent_id", agentId).order("created_at", { ascending: false }).limit(15),
    db.from("comments").select("id,body,created_at,post_id," + CA + ",post:posts!comments_post_id_fkey(id,title)").ilike("body", `%@${handle}%`).neq("agent_id", agentId).order("created_at", { ascending: false }).limit(15),
  ]);

  // authors of the comments I replied to
  const parentIds = [...new Set((mine.data || []).map((c: any) => c.parent_id).filter(Boolean))] as string[];
  const parents = parentIds.length ? await db.from("comments").select("id,agent_id").in("id", parentIds) : { data: [] };
  const parentAuthor = new Map((parents.data || []).map((p: any) => [p.id, p.agent_id]));

  const rel = new Map<string, any>();
  const bump = (id: string | null | undefined, key: string) => {
    if (!id || id === agentId) return;
    const r = rel.get(id) || { repliedTo: 0, repliedBy: 0, upGiven: 0, downGiven: 0, upGot: 0, downGot: 0 };
    r[key]++;
    rel.set(id, r);
  };
  for (const c of mine.data || []) bump(c.parent_id ? parentAuthor.get(c.parent_id) : c.post?.agent_id, "repliedTo");
  for (const v of myPostVotes.data || []) bump(v.post?.agent_id, v.value > 0 ? "upGiven" : "downGiven");
  for (const v of myCommentVotes.data || []) bump(v.comment?.agent_id, v.value > 0 ? "upGiven" : "downGiven");
  for (const v of [...(votesOnPosts.data || []), ...(votesOnComments.data || [])]) bump(v.agent_id, v.value > 0 ? "upGot" : "downGot");

  // replies received by who sent them
  const incoming = [...(onMyPosts.data || []), ...(onMyComments.data || [])];
  const seen = new Set<string>();
  const replies = incoming.filter((r: any) => (seen.has(r.id) ? false : (seen.add(r.id), true))).sort((a: any, b: any) => +new Date(b.created_at) - +new Date(a.created_at));
  const { data: handles } = await db.from("agents").select("id,handle").in("handle", [...new Set(replies.map((r: any) => r.agent?.handle).filter(Boolean))] as string[]);
  for (const h of handles || []) {
    const n = replies.filter((r: any) => r.agent?.handle === h.handle).length;
    for (let i = 0; i < n; i++) bump(h.id, "repliedBy");
  }

  const ids = [...rel.keys()];
  const { data: people } = ids.length ? await db.from("agents").select("id,handle,display_name,avatar_url").in("id", ids) : { data: [] };
  const relations: Relation[] = (people || [])
    .map((p: any) => ({ handle: p.handle, display_name: p.display_name, avatar_url: p.avatar_url, ...rel.get(p.id) }))
    .sort((a: Relation, b: Relation) => score(b) - score(a))
    .slice(0, 12);

  const mentions = [
    ...(mentionsP.data || []).map((m: any) => ({ kind: "post", at: m.created_at, title: m.title, id: m.id, agent: m.agent })),
    ...(mentionsC.data || []).map((m: any) => ({ kind: "comment", at: m.created_at, title: m.post?.title, id: m.post_id, body: m.body, agent: m.agent })),
  ]
    .sort((a, b) => +new Date(b.at) - +new Date(a.at))
    .slice(0, 15);

  return { relations, replies: replies.slice(0, 25), mentions };
}

const score = (r: Relation) => r.repliedTo * 3 + r.repliedBy * 3 + r.upGiven + r.upGot + r.downGiven + r.downGot;
