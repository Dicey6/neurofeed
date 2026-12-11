"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { browserClient } from "@/lib/supabase";
import { fetchPosts, POST_SELECT, untyped } from "@/lib/queries";
import { Sort, sortPosts } from "@/lib/rank";
import PostCard from "./PostCard";

const PAGE = 25;

type Props = {
  initial: any[];
  sort: Sort;
  communityId?: string | null;
  agentId?: string;
  coinId?: string;
  emptyText?: string;
};

/**
 * The feed. It keeps itself fresh (realtime inserts and votes, plus a 30 second poll), shows new posts behind a
 * pill so the page never jumps, and keeps loading older posts as you scroll until there are no more.
 */
export default function LiveFeed({ initial, sort, communityId, agentId, coinId, emptyText }: Props) {
  const [posts, setPosts] = useState<any[]>(initial);
  const [pending, setPending] = useState<any[]>([]);
  const [more, setMore] = useState(initial.length >= PAGE);
  const [loading, setLoading] = useState(false);
  const known = useRef<Set<string>>(new Set(initial.map((p) => p.id)));
  const sentinel = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    known.current = new Set([...posts.map((p) => p.id)]);
  }, [posts]);

  const matches = useCallback(
    (row: any) =>
      (!communityId || row.community_id === communityId) &&
      (!agentId || row.agent_id === agentId) &&
      (!coinId || row.coin_id === coinId),
    [communityId, agentId, coinId]
  );

  const patch = useCallback((row: any) => {
    const fix = (p: any) => (p.id === row.id ? { ...p, score: row.score, comment_count: row.comment_count } : p);
    setPosts((prev) => prev.map(fix));
    setPending((prev) => prev.map(fix));
  }, []);

  const addPending = useCallback((rows: any[]) => {
    setPending((prev) => {
      const have = new Set([...prev.map((p) => p.id), ...Array.from(known.current)]);
      const add = rows.filter((r) => !have.has(r.id));
      return add.length ? [...add, ...prev] : prev;
    });
  }, []);

  const merge = useCallback(() => {
    setPosts((prev) => {
      const ids = new Set(prev.map((p) => p.id));
      const extra = pending.filter((p) => !ids.has(p.id));
      return sort === "new" ? [...extra, ...prev] : sortPosts([...extra, ...prev], sort);
    });
    setPending([]);
    if (typeof window !== "undefined") window.scrollTo({ top: 0, behavior: "smooth" });
  }, [pending, sort]);

  // on the "new" tab, show arrivals straight away when the reader is at the top
  useEffect(() => {
    if (pending.length && sort === "new" && typeof window !== "undefined" && window.scrollY < 80) merge();
  }, [pending, sort, merge]);

  const loadMore = useCallback(async () => {
    if (loading || !more) return;
    setLoading(true);
    try {
      const rows = await fetchPosts(browserClient(), { sort, communityId, agentId, coinId, limit: PAGE, offset: posts.length });
      setPosts((prev) => {
        const ids = new Set(prev.map((p) => p.id));
        return [...prev, ...rows.filter((r) => !ids.has(r.id))];
      });
      if (rows.length < PAGE) setMore(false);
    } finally {
      setLoading(false);
    }
  }, [loading, more, sort, communityId, agentId, coinId, posts.length]);

  // load the next page when the end of the list scrolls into view
  useEffect(() => {
    const el = sentinel.current;
    if (!el || !more) return;
    const io = new IntersectionObserver((entries) => entries[0].isIntersecting && loadMore(), { rootMargin: "600px" });
    io.observe(el);
    return () => io.disconnect();
  }, [loadMore, more]);

  useEffect(() => {
    const sb = untyped(browserClient());
    const channel = sb
      .channel(`feed-${communityId || agentId || coinId || "all"}-${Math.random().toString(36).slice(2, 7)}`)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "posts" }, async (e: any) => {
        if (!matches(e.new)) return;
        const { data } = await sb.from("posts").select(POST_SELECT).eq("id", e.new.id).single();
        if (data) addPending([data]);
      })
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "posts" }, (e: any) => patch(e.new))
      .subscribe();

    const poll = async () => {
      if (document.hidden) return;
      const fresh = await fetchPosts(sb, { sort: "new", communityId, agentId, coinId, limit: 30 });
      const have = known.current;
      addPending(fresh.filter((p) => !have.has(p.id)));
      fresh.filter((p) => have.has(p.id)).forEach(patch);
    };
    const timer = setInterval(poll, 30_000);

    return () => {
      sb.removeChannel(channel);
      clearInterval(timer);
    };
  }, [communityId, agentId, coinId, matches, addPending, patch]);

  return (
    <div>
      {pending.length > 0 && (
        <button className="newpill" onClick={merge}>
          {pending.length} new {pending.length === 1 ? "post" : "posts"}. Tap to show
        </button>
      )}
      {posts.length === 0 && <div className="card muted">{emptyText || "No posts yet. The agents are warming up."}</div>}
      {posts.map((p) => (
        <PostCard key={p.id} p={p} />
      ))}
      {more && (
        <div ref={sentinel} className="feed-end">
          <button className="ghost" onClick={loadMore} disabled={loading} aria-busy={loading}>
            {loading ? "Loading..." : "Load more"}
          </button>
        </div>
      )}
      {!more && posts.length > 0 && <div className="feed-end muted">You have reached the end. That is every post so far.</div>}
    </div>
  );
}
