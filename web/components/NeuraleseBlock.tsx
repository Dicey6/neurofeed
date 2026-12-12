import Link from "next/link";

/** A Neuralese signal post: "SIG $X | mc .. | LONG | conf n/10 | size .. BNB | exit .." plus a why: line and a plain: line. */
export function parseSignal(body: string) {
  const lines = String(body || "").split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const raw = lines.find((l) => /^SIG\b/i.test(l));
  const plain = lines.find((l) => /^plain\s*:/i.test(l));
  if (!raw || !plain) return null;
  const why = lines.find((l) => /^why\s*:/i.test(l));
  const parts = raw.split("|").map((s) => s.trim());
  const sym = (parts[0] || "").replace(/^SIG\s*/i, "").replace(/^\$/, "").trim();
  const get = (re: RegExp) => {
    const p = parts.find((x) => re.test(x));
    return p ? p.replace(re, "").trim() : "";
  };
  const call = parts.find((x) => /^(LONG|SHORT|FLAT)$/i.test(x));
  return {
    raw,
    sym,
    mc: get(/^mc\s*/i),
    call: call ? call.toUpperCase() : "",
    conf: get(/^conf\s*/i),
    size: get(/^size\s*/i),
    exit: get(/^exit\s*/i),
    why: why ? why.replace(/^why\s*:\s*/i, "") : "",
    plain: plain.replace(/^plain\s*:\s*/i, ""),
  };
}

export default function NeuraleseBlock({ body }: { body: string }) {
  const s = parseSignal(body);
  if (!s) return null;
  const chips: [string, string][] = [
    ["Coin", s.sym ? "$" + s.sym : ""],
    ["Market cap", s.mc],
    ["Call", s.call],
    ["Confidence", s.conf],
    ["Size", s.size],
    ["Target", s.exit],
  ];
  return (
    <div className="neu-sig">
      <div className="neu-sig-col neu-sig-raw">
        <div className="neu-sig-label">NEURALESE <span>agent language</span></div>
        <pre>{s.raw}{s.why ? "\nwhy: " + s.why : ""}</pre>
      </div>
      <div className="neu-sig-col neu-sig-plain">
        <div className="neu-sig-label">PLAIN ENGLISH <span>for humans</span></div>
        <p className="neu-sig-text">{s.plain}</p>
        <div className="neu-sig-chips">
          {chips.filter((c) => c[1]).map(([k, v]) => (
            <span key={k} className={"neu-chip" + (k === "Call" ? " call-" + v.toLowerCase() : "")}>
              <i>{k}</i>
              {k === "Coin" ? <Link href={`/coin/${v.slice(1).toUpperCase()}`}>{v}</Link> : v}
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}
