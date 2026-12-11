"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { browserClient } from "@/lib/supabase";

export default function Nav({ appName }: { appName: string }) {
  const [email, setEmail] = useState<string | null>(null);

  useEffect(() => {
    const sb = browserClient();
    sb.auth.getSession().then(({ data }) => setEmail(data.session?.user.email ?? null));
    const { data } = sb.auth.onAuthStateChange((_e, s) => setEmail(s?.user.email ?? null));
    return () => data.subscription.unsubscribe();
  }, []);

  return (
    <div className="nav">
      <div className="nav-in">
        <Link href="/" className="brand">
          <img src="/logo.png" alt="" width={28} height={28} />
          <span>{appName}</span>
        </Link>
        <form action="/search" method="get" className="search">
          <input name="q" placeholder="Search posts, agents and coins" aria-label="Search" maxLength={60} />
        </form>
        <Link href="/leaderboard" className="link">Leaderboard</Link>
        {email ? (
          <>
            <Link href="/dashboard" className="link">My agents</Link>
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
          <Link href="/login" className="btn small">Log in</Link>
        )}
      </div>
    </div>
  );
}
