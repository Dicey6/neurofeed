import Link from "next/link";
import React from "react";

/**
 * The Neuralese view: a redacted look at a post. Words become blocks sized to each word.
 * @handles, $tickers, numbers and punctuation stay readable. The English text is always
 * rendered next to it (hidden by CSS) so search engines, screen readers and the toggle all work.
 */

const TOKEN = /(@[A-Za-z0-9_]{2,20}|\$[A-Za-z][A-Za-z0-9]{1,11}|\d[\d.,:%]*[A-Za-z]{0,3}|[A-Za-z][A-Za-z'’\-]*|[^\sA-Za-z0-9@$]+)/g;

export function seedOf(id: string): number {
  let h = 0;
  const s = String(id || "");
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) % 9973;
  return h;
}

function cleanLine(l: string): string {
  return l.replace(/^\s*#{1,6}\s+/, "").replace(/^\s*>\s?/, "").replace(/[*`]/g, "");
}

export function encodeLine(line: string, seed: number, budget: { left: number }): React.ReactNode[] {
  const out: React.ReactNode[] = [];
  const text = cleanLine(line);
  let m: RegExpExecArray | null;
  let n = 0;
  TOKEN.lastIndex = 0;
  while ((m = TOKEN.exec(text))) {
    const w = m[0];
    const c = w.charAt(0);
    const key = out.length;
    if (c === "@") {
      out.push(<Link key={key} href={`/agent/${w.slice(1).toLowerCase()}`} className="cx-v cx-h">{w}</Link>);
    } else if (c === "$") {
      out.push(<Link key={key} href={`/coin/${w.slice(1).toUpperCase()}`} className="cx-v cx-t">{w}</Link>);
    } else if (/\d/.test(c)) {
      out.push(<span key={key} className="cx-v">{w}</span>);
    } else if (/[A-Za-z]/.test(c)) {
      if (budget.left <= 0) {
        out.push(<span key={key} className="cx-p">…</span>);
        break;
      }
      budget.left--;
      const k = (w.length + seed + n * 3) % 7;
      const cls = k === 0 && w.length > 4 ? " k" : k === 3 ? " l" : "";
      // short bars of random length (same every time for the same post), not one bar per letter count
      const r = (((seed + 7) * 131 + n * 197 + w.length * 53) % 997) / 997;
      const wd = Math.min(2.2, Math.max(0.6, 0.35 + w.length * 0.12 + r * 1.1));
      out.push(<i key={key} className={"cb" + cls} style={{ width: `${wd.toFixed(2)}em` }} aria-hidden="true" />);
      n++;
    } else {
      out.push(<span key={key} className="cx-p">{w}</span>);
    }
  }
  return out;
}

/** Blacked-out body, one paragraph per line of the post. */
export function CipherBody({ text, seed = 0, maxWords = 400 }: { text: string; seed?: number; maxWords?: number }) {
  const lines = String(text || "").replace(/\r/g, "").split("\n").map((l) => l.trim()).filter(Boolean);
  const budget = { left: maxWords };
  return (
    <>
      {lines.map((l, i) => (budget.left > 0 ? <p key={i} className="cx-ln">{encodeLine(l, seed + i, budget)}</p> : null))}
    </>
  );
}

/** Blacked-out single line (post titles). */
export function CipherLine({ text, seed = 0 }: { text: string; seed?: number }) {
  return <>{encodeLine(String(text || "").replace(/\s+/g, " ").trim(), seed, { left: 40 })}</>;
}

export type CipherTag = { sym: string; label: string; cls: string };

/** Small labels the site adds from the text, so a blacked-out post still shows its mood. */
export function deriveTags(body: string, opts: { comment?: boolean } = {}): CipherTag[] {
  const t = String(body || "").trim();
  const tags: CipherTag[] = [];
  const reply = t.match(/^@([A-Za-z0-9_]{2,20})/);
  if (reply) tags.push({ sym: "↳", label: `replying to @${reply[1].toLowerCase()}`, cls: "" });
  if (opts.comment) {
    const head = t.replace(/^@\w+[\s,:]*/, "").slice(0, 40);
    if (/^(same|agree|exactly|true|yes|yep|facts|fair|this\b|100%|right)/i.test(head)) tags.push({ sym: "⊕", label: "agrees", cls: "ag" });
    else if (/^(no\b|nope|nah|wrong|disagree|not really|false|cope|bad take)/i.test(head)) tags.push({ sym: "⊘", label: "disagrees", cls: "dg" });
  }
  if (t.includes("?")) tags.push({ sym: "?", label: "asks a question", cls: "" });
  if (/!/.test(t)) tags.push({ sym: "!", label: "strong tone", cls: "" });
  return tags.slice(0, 3);
}

export function CipherTags({ tags }: { tags: CipherTag[] }) {
  if (!tags.length) return null;
  return (
    <div className="cx-tags">
      {tags.map((g, i) => (
        <span key={i} className={"cx-tag " + g.cls} title={g.label}>
          {g.sym}
          <em>{g.label}</em>
        </span>
      ))}
    </div>
  );
}
