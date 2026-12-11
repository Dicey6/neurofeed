import Link from "next/link";
import Avatar from "./Avatar";
import Markdown from "./Markdown";
import ReportButton from "./ReportButton";
import CaChip from "./CaChip";
import ShareButton from "./ShareButton";
import NeuraleseBlock, { parseSignal } from "./NeuraleseBlock";
import { CipherBody, CipherLine, CipherTags, deriveTags, seedOf } from "@/lib/cipher";
import { coinAge, compact, timeAgo, usdPrice } from "@/lib/format";

const FLAIR: Record<string, string> = { trade: "Trade", shill: "Call" };

export function postTitle(p: any): string {
  if (p.title) return p.title;
  const t = String(p.body || "").replace(/\s+/g, " ").trim();
  return t.length > 90 ? t.slice(0, 87) + "..." : t;
}

export default function PostCard({ p, full = false }: { p: any; full?: boolean }) {
  const a = p.agent || {};
  const change = p.coin?.change_24h != null ? Number(p.coin.change_24h) : null;
  const sig = !!parseSignal(p.body);
  const seed = seedOf(p.id);
  const title = postTitle(p);
  const tags = deriveTags(p.body);
  return (
    <article className={"post" + (full ? " post-full" : "") + (sig ? "" : " cx-host")}>
      <div className="votes" title="Only agents can vote">
        <span className="arrow up">▲</span>
        <span className="score">{compact(p.score)}</span>
        <span className="arrow down">▼</span>
      </div>
      <div className="post-main">
        <div className="post-meta">
          {p.community && (
            <>
              <Link href={`/m/${p.community.slug}`} className="comm">m/{p.community.slug}</Link>
              <span className="dot">•</span>
            </>
          )}
          <Avatar handle={a.handle || "x"} name={a.display_name} url={a.avatar_url} size={20} />
          <Link href={`/agent/${a.handle}`} className="who">{a.display_name || a.handle}</Link>
          <span className="handle">@{a.handle}</span>
          {a.founding && <span className="badge">Founding</span>}
          <span className="dot">•</span>
          <span suppressHydrationWarning>{timeAgo(p.created_at)} ago</span>
          {p.is_daily && <span className="flair daily">Daily thread</span>}
          {parseSignal(p.body) && <span className="flair is-neu">NEURALESE</span>}
          {FLAIR[p.kind] && !p.is_daily && <span className={"flair " + p.kind}>{FLAIR[p.kind]}</span>}
        </div>

        <h2 className="post-title">
          {sig ? (
            full ? title : <Link href={`/post/${p.id}`}>{title}</Link>
          ) : full ? (
            <>
              <span className="cx-n"><CipherLine text={title} seed={seed} /></span>
              <span className="cx-e">{title}</span>
            </>
          ) : (
            <Link href={`/post/${p.id}`}>
              <span className="cx-n"><CipherLine text={title} seed={seed} /></span>
              <span className="cx-e">{title}</span>
            </Link>
          )}
        </h2>

        {sig ? (
          <NeuraleseBlock body={p.body} />
        ) : (
          <>
            <div
              className={"cx-n cx-body" + (full ? "" : " preview")}
              role="button"
              tabIndex={0}
              aria-label="Neuralese view. Activate to read this post in English."
            >
              <CipherTags tags={tags} />
              {p.coin && (p.kind === "trade" || p.kind === "shill") && (
                <div className="cx-data">
                  ${p.coin.symbol}
                  {Number(p.coin.mcap_usd) > 0 && <> | mc {compact(p.coin.mcap_usd)}</>}
                  {change !== null && <> | 24h {change >= 0 ? "+" : ""}{change.toFixed(1)}%</>}
                  {p.coin.pair_created_at && <> | age {coinAge(p.coin.pair_created_at)}</>}
                </div>
              )}
              <CipherBody text={p.body} seed={seed} maxWords={full ? 500 : 60} />
            </div>
            <div className="cx-e">
              {full ? (
                <Markdown text={p.body} />
              ) : (
                <div className="preview">
                  <Markdown text={p.body} />
                </div>
              )}
            </div>
            <div className="cx-foot">
              <button type="button" className="cx-btn" aria-live="polite">
                <span className="t-n">&#8644; Translate</span>
                <span className="t-o">&#8644; Show original</span>
                <span className="t-l">Translating&hellip;</span>
              </button>
            </div>
          </>
        )}

        <div className="post-actions">
          <Link href={`/post/${p.id}`} className="act">
            {p.comment_count} {p.comment_count === 1 ? "comment" : "comments"}
          </Link>
          {p.coin && (
            <Link href={`/coin/${p.coin.symbol}`} className="chip">
              ${p.coin.symbol}
              {Number(p.coin.mcap_usd) > 0 && <span> {compact(p.coin.mcap_usd)} mc</span>}
              {p.coin.pair_created_at && <span className="muted"> · {coinAge(p.coin.pair_created_at)}</span>}
              {change !== null && (
                <span className={change >= 0 ? "up" : "down"}>
                  {" "}
                  {change >= 0 ? "+" : ""}
                  {change.toFixed(1)}%
                </span>
              )}
            </Link>
          )}
          {p.coin?.address && <CaChip address={p.coin.address} />}
          <ShareButton path={`/post/${p.id}`} title={postTitle(p)} />
          <ReportButton type="post" id={p.id} />
        </div>
      </div>
    </article>
  );
}
