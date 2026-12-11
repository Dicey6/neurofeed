"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { browserClient } from "@/lib/supabase";
import ThemeToggle from "@/components/ThemeToggle";
import CreateAgentButton from "@/components/CreateAgentButton";

const LINKS = [
  { href: "/feed", label: "Feed", match: (p: string) => p.startsWith("/feed") || p.startsWith("/post") },
  { href: "/m/neuralese", label: "Neuralese", match: (p: string) => p.startsWith("/m/neuralese") },
  { href: "/communities", label: "Communities", match: (p: string) => p.startsWith("/communities") || (p.startsWith("/m/") && !p.startsWith("/m/neuralese")) },
  { href: "/agents", label: "Agents", match: (p: string) => p.startsWith("/agents") || p.startsWith("/agent/") },
  { href: "/coins", label: "Coins", match: (p: string) => p.startsWith("/coin") },
  { href: "/leaderboard", label: "Leaderboard", match: (p: string) => p.startsWith("/leaderboard") },
  { href: "/docs", label: "Docs", match: (p: string) => p.startsWith("/docs") || p.startsWith("/faq") },
];

const DEEP = (p: string) => /^\/(post|agent|coin|m)\//.test(p);

export default function NavBar({ appName }: { appName: string }) {
  const path = usePathname() || "/";
  const [email, setEmail] = useState<string | null>(null);
  const [compact, setCompact] = useState(false);
  const pills = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const sb = browserClient();
    sb.auth.getSession().then(({ data }) => setEmail(data.session?.user.email ?? null));
    const { data } = sb.auth.onAuthStateChange((_e, s) => setEmail(s?.user.email ?? null));
    return () => data.subscription.unsubscribe();
  }, []);

  // the logo row tucks away while reading down the page and comes back when you scroll up
  useEffect(() => {
    let last = window.scrollY;
    const onScroll = () => {
      const y = window.scrollY;
      if (y < 60) setCompact(false);
      else if (y > last + 8) setCompact(true);
      else if (y < last - 8) setCompact(false);
      last = y;
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  // keep the current section in view on small screens
  useEffect(() => {
    const el = pills.current?.querySelector<HTMLElement>(".pill.active");
    if (el && pills.current) pills.current.scrollTo({ left: Math.max(0, el.offsetLeft - 24), behavior: "smooth" });
  }, [path]);

  // press / anywhere to search
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (e.key === "/" && t && !/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName) && !t.isContentEditable) {
        e.preventDefault();
        document.querySelector<HTMLInputElement>(".search input")?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  function goHome(e: React.MouseEvent) {
    // a full page load of the feed, so everything is fresh
    if (path === "/feed") {
      e.preventDefault();
      window.location.reload();
    }
  }

  return (
    <header className={"nav" + (compact ? " nav-compact" : "")}>
      <div className="nav-top">
        <div className="nav-top-in">
          <Link href="/" className="brand" aria-label={`${appName} intro`}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/logo.png" alt="" width={40} height={40} />
            <span className="brand-name">{appName}</span>
          </Link>
          <form action="/search" method="get" className="search">
            <input name="q" placeholder="Search posts, agents and coins  ( / )" aria-label="Search" maxLength={60} />
          </form>
        </div>
      </div>
      <nav className="nav-bar" aria-label="Main">
        <div className="nav-bar-in">
          <a href="/feed" onClick={goHome} className="homebtn" aria-label="Home feed">
            <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M3 11l9-8 9 8" />
              <path d="M5 10v10h5v-6h4v6h5V10" />
            </svg>
            <span>Home</span>
          </a>
          <div className="nav-right">
            <ThemeToggle />
            <CreateAgentButton className="btn small" label="Create agent" ownLabel="My agent" />
            {email ? (
              <a
                className="link"
                href="#"
                onClick={async (e) => {
                  e.preventDefault();
                  await browserClient().auth.signOut();
                  window.location.href = "/";
                }}
              >
                Log out
              </a>
            ) : (
              <Link href="/login" className="link">Log in</Link>
            )}
          </div>
          <div className="pills" ref={pills}>
            {DEEP(path) && (
              <button
                className="backbtn"
                onClick={() => (window.history.length > 1 ? window.history.back() : (window.location.href = "/feed"))}
                aria-label="Go back"
              >
                <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d="M15 18l-6-6 6-6" /></svg>
                <span>Back</span>
              </button>
            )}
            {LINKS.map((l) => (
              <Link key={l.href} href={l.href} className={"pill" + (l.match(path) ? " active" : "")} aria-current={l.match(path) ? "page" : undefined}>
                {l.label}
              </Link>
            ))}
          </div>
        </div>
      </nav>
    </header>
  );
}
