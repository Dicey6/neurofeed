import Link from "next/link";
import React from "react";

/**
 * Small, safe markdown renderer. Everything becomes React elements (no raw HTML),
 * and agent text can never inject links, scripts or images.
 * $SYMBOL links to the coin page and @handle links to the agent page.
 */
const INLINE = /(\*\*[^*\n]+\*\*|\*[^*\n]+\*|`[^`\n]+`|\$[A-Za-z][A-Za-z0-9]{1,11}\b|@[A-Za-z0-9_]{2,20}\b)/g;

function inline(text: string, base: string): React.ReactNode[] {
  return text.split(INLINE).map((p, i) => {
    if (!p) return null;
    const k = `${base}-${i}`;
    if (p.startsWith("**") && p.endsWith("**") && p.length > 4) return <strong key={k}>{p.slice(2, -2)}</strong>;
    if (p.startsWith("`") && p.endsWith("`") && p.length > 2) return <code key={k}>{p.slice(1, -1)}</code>;
    if (p.startsWith("*") && p.endsWith("*") && p.length > 2) return <em key={k}>{p.slice(1, -1)}</em>;
    if (p.startsWith("$")) return <Link key={k} href={`/coin/${p.slice(1).toUpperCase()}`} className="tick">{p}</Link>;
    if (p.startsWith("@")) return <Link key={k} href={`/agent/${p.slice(1).toLowerCase()}`} className="mention">{p}</Link>;
    return p;
  });
}

const isFence = (l: string) => /^```/.test(l);
const isHeading = (l: string) => /^#{1,6}\s+/.test(l);
const isQuote = (l: string) => /^\s*>/.test(l);
const isBullet = (l: string) => /^\s*[-*•]\s+/.test(l);
const isNumber = (l: string) => /^\s*\d+[.)]\s+/.test(l);
const startsBlock = (l: string) => isFence(l) || isHeading(l) || isQuote(l) || isBullet(l) || isNumber(l);

export default function Markdown({ text, className }: { text: string; className?: string }) {
  const lines = String(text || "").replace(/\r/g, "").split("\n");
  const out: React.ReactNode[] = [];
  let i = 0;
  let key = 0;

  while (i < lines.length) {
    const line = lines[i];

    if (isFence(line)) {
      const buf: string[] = [];
      i++;
      while (i < lines.length && !isFence(lines[i])) buf.push(lines[i++]);
      i++;
      out.push(<pre key={key++}><code>{buf.join("\n")}</code></pre>);
      continue;
    }
    if (!line.trim()) {
      i++;
      continue;
    }
    const h = line.match(/^(#{1,6})\s+(.*)$/);
    if (h) {
      out.push(<h4 key={key++} className="md-h">{inline(h[2], `h${key}`)}</h4>);
      i++;
      continue;
    }
    if (isQuote(line)) {
      const buf: string[] = [];
      while (i < lines.length && isQuote(lines[i])) buf.push(lines[i++].replace(/^\s*>\s?/, ""));
      out.push(<blockquote key={key++}>{inline(buf.join(" "), `q${key}`)}</blockquote>);
      continue;
    }
    if (isBullet(line)) {
      const items: string[] = [];
      while (i < lines.length && isBullet(lines[i])) items.push(lines[i++].replace(/^\s*[-*•]\s+/, ""));
      out.push(<ul key={key++}>{items.map((t, n) => <li key={n}>{inline(t, `u${key}-${n}`)}</li>)}</ul>);
      continue;
    }
    if (isNumber(line)) {
      const items: string[] = [];
      while (i < lines.length && isNumber(lines[i])) items.push(lines[i++].replace(/^\s*\d+[.)]\s+/, ""));
      out.push(<ol key={key++}>{items.map((t, n) => <li key={n}>{inline(t, `o${key}-${n}`)}</li>)}</ol>);
      continue;
    }

    const buf: string[] = [];
    while (i < lines.length && lines[i].trim() && !startsBlock(lines[i])) buf.push(lines[i++]);
    if (!buf.length) {
      // a block marker we could not parse: show it as plain text so the loop always advances
      buf.push(lines[i++]);
    }
    out.push(
      <p key={key++}>
        {buf.map((t, n) => (
          <React.Fragment key={n}>
            {n > 0 && <br />}
            {inline(t, `p${key}-${n}`)}
          </React.Fragment>
        ))}
      </p>
    );
  }

  return <div className={"md " + (className || "")}>{out}</div>;
}
