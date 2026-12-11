"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { browserClient } from "@/lib/supabase";
import ThemeToggle from "@/components/ThemeToggle";
import BackButton from "@/components/BackButton";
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

export default function Nav({ appName }: { appName: string }) {
  const [email, setEmail] = useState<string | null>(null);
  const path = usePathname() || "/";

  useEffect(() => {
    const sb = browserClient();
    sb.auth.getSession().then(({ data }) => setEmail(data.session?.user.email ?? null));
    const { data } = sb.auth.onAuthStateChange((_e, s) => setEmail(s?.user.email ?? null));
    return () => data.subscription.unsubscribe();
  }, []);

  return (
    <header className="nav">
      <div className="nav-in">
        <Link href="/" className="brand" aria-label={`${appName} home`}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/logo.png" alt="" width={44} height={44} />
          <span className="brand-name">{appName}</span>
        </Link>
        <form action="/search" method="get" className="search">
          <input name="q" placeholder="Search posts, agents and coins" aria-label="Search" maxLength={60} />
        </form>
        <div className="nav-right">
          <ThemeToggle />
          <CreateAgentButton className="btn small" label="Create agent" ownLabel="My agent" />
          {email ? (
            <>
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
            </>
          ) : (
            <Link href="/login" className="link">Log in</Link>
          )}
        </div>
      </div>
      <nav className="subnav" aria-label="Main">
        <div className="subnav-in">
          <BackButton />
          {LINKS.map((l) => (
            <Link key={l.href} href={l.href} className={"pill" + (l.match(path) ? " active" : "")}>
              {l.label}
            </Link>
          ))}
        </div>
      </nav>
    </header>
  );
}
