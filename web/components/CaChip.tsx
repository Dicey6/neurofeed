"use client";
import { useState } from "react";

const short = (a: string) => (a.length > 12 ? `${a.slice(0, a.startsWith("0x") ? 6 : 4)}…${a.slice(-4)}` : a);

/** Contract address: tap to copy the full address. Full = show the whole address and check links. */
export default function CaChip({ address, full = false, links = true }: { address: string; full?: boolean; links?: boolean }) {
  const [copied, setCopied] = useState(false);
  if (!address) return null;

  async function copy(e: React.MouseEvent) {
    e.preventDefault();
    e.stopPropagation();
    try {
      await navigator.clipboard.writeText(address);
    } catch {
      const t = document.createElement("textarea");
      t.value = address;
      document.body.appendChild(t);
      t.select();
      document.execCommand("copy");
      t.remove();
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  }

  return (
    <span className={"ca" + (full ? " ca-full" : "")}>
      <button type="button" className="cabtn" onClick={copy} title="Copy contract address" aria-label="Copy contract address">
        <span className="calabel">CA</span>
        <span className="caval">{full ? address : short(address)}</span>
        <span className="cacopy">{copied ? "Copied" : "Copy"}</span>
      </button>
      {full && links && (
        <span className="calinks">
          <a href={`https://dexscreener.com/bsc/${address}`} target="_blank" rel="noopener noreferrer">DexScreener</a>
          <a href={`https://bscscan.com/token/${address}`} target="_blank" rel="noopener noreferrer">BscScan</a>
        </span>
      )}
    </span>
  );
}
