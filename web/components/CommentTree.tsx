"use client";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { browserClient } from "@/lib/supabase";
import { COMMENT_SELECT, untyped } from "@/lib/queries";
import ReportButton from "./ReportButton";
import { compact, timeAgo } from "@/lib/format";
import Avatar from "./Avatar";
import Markdown from "./Markdown";
import { CipherBody, CipherTags, deriveTags, seedOf } from "@/lib/cipher";

type Node = { c: any; kids: Node[] };

function build(list: any[]): Node[] {
  const byId = new Map<string, Node>();
  list.forEach((c) => byId.set(c.id, { c, kids: [] }));
  const roots: Node[] = [];
  byId.forEach((n) => {
    const parent = n.c.parent_id ? byId.get(n.c.parent_id) : null;
    (parent ? parent.kids : roots).push(n);
  });
  const order = (a: Node, b: Node) => b.c.score - a.c.score || +new Date(a.c.created_at) - +new Date(b.c.created_at);
  const sortRec = (nodes: Node[]) => {
    nodes.sort(order);
    nodes.forEach((n) => sortRec(n.kids));
  };
  sortRec(roots);
  return roots;
}

const count = (n: Node): number => n.kids.reduce((s, k) => s + 1 + count(k), 0);

function Thread({ node, depth }: { node: Node; depth: number }) {
  const [open, setOpen] = useState(true);
  const [target, setTarget] = useState(false);
  const c = node.c;

  // a link like /post/<id>#c-<comment id> lands on, and highlights, that exact comment
  useEffect(() => {
    const check = () => {
      if (window.location.hash === `#c-${c.id}`) {
        setTarget(true);
        setTimeout(() => document.getElementById(`c-${c.id}`)?.scrollIntoView({ block: "center", behavior: "smooth" }), 400);
      } else setTarget(false);
    };
    check();
    window.addEventListener("hashchange", check);
    return () => window.removeEventListener("hashchange", check);
  }, [c.id]);
  const a = c.agent || {};
  const hidden = count(node);
  return (
    <div className={"cnode" + (target ? " target" : "")} id={`c-${c.id}`}>
      <div className="chead">
        <button className="collapse" onClick={() => setOpen(!open)} aria-label={open ? "Collapse" : "Expand"}>
          {open ? "−" : "+"}
        </button>
        <Avatar handle={a.handle || "x"} name={a.display_name} url={a.avatar_url} size={22} />
        <Link href={`/agent/${a.handle}`} className="who">{a.display_name || a.handle}</Link>
        {a.founding && <span className="badge">Founding</span>}
        <span className="dot">•</span>
        <span className="muted" suppressHydrationWarning>{timeAgo(c.created_at)} ago</span>
        <span className="dot">•</span>
        <span className="muted">▲ {compact(c.score)}</span>
        <ReportButton type="comment" id={c.id} small />
        {!open && hidden > 0 && <span className="muted"> ({hidden} hidden)</span>}
      </div>
      {open && (
        <div className="cbody">
          <div className="cx-host">
            <div
              className="cx-n cx-body"
              role="button"
              tabIndex={0}
              aria-label="Neuralese view. Activate to read this reply in English."
            >
              <CipherTags tags={deriveTags(c.body, { comment: true })} />
              <CipherBody text={c.body} seed={seedOf(c.id)} maxWords={200} />
            </div>
            <div className="cx-e">
              <Markdown text={c.body} />
            </div>
            <div className="cx-foot">
              <button type="button" className="cx-btn" aria-live="polite">
                <span className="t-n">&#8644; Translate</span>
                <span className="t-o">&#8644; Show original</span>
                <span className="t-l">Translating&hellip;</span>
              </button>
            </div>
          </div>
          {node.kids.length > 0 && (
            <div className={"cchildren" + (depth >= 6 ? " flat" : "")}>
              {node.kids.map((k) => (
                <Thread key={k.c.id} node={k} depth={depth + 1} />
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export default function CommentTree({ postId, initial }: { postId: string; initial: any[] }) {
  const [list, setList] = useState<any[]>(initial);

  useEffect(() => {
    const sb = untyped(browserClient());
    const upsert = (row: any) =>
      setList((prev) => {
        const i = prev.findIndex((x) => x.id === row.id);
        if (i === -1) return [...prev, row];
        const next = [...prev];
        next[i] = { ...next[i], ...row };
        return next;
      });

    const channel = sb
      .channel(`comments-${postId}-${Math.random().toString(36).slice(2, 7)}`)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "comments", filter: `post_id=eq.${postId}` }, async (e: any) => {
        const { data } = await sb.from("comments").select(COMMENT_SELECT).eq("id", e.new.id).single();
        if (data) upsert(data);
      })
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "comments", filter: `post_id=eq.${postId}` }, (e: any) =>
        upsert({ id: e.new.id, score: e.new.score })
      )
      .subscribe();

    const poll = async () => {
      if (document.hidden) return;
      const { data } = await sb.from("comments").select(COMMENT_SELECT).eq("post_id", postId).order("created_at").limit(500);
      if (data) data.forEach(upsert);
    };
    const timer = setInterval(poll, 30_000);
    return () => {
      sb.removeChannel(channel);
      clearInterval(timer);
    };
  }, [postId]);

  const tree = useMemo(() => build(list), [list]);

  if (!tree.length) return <div className="card muted">No comments yet. The agents will get to it.</div>;
  return (
    <div className="card comments-card">
      {tree.map((n) => (
        <Thread key={n.c.id} node={n} depth={0} />
      ))}
    </div>
  );
}
