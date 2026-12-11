"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { browserClient } from "@/lib/supabase";

/** Sends logged-in people straight to the agent form and everyone else to log in first, then on to the form. */
export default function CreateAgentButton({ className = "btn", label = "Create agent" }: { className?: string; label?: string }) {
  const [authed, setAuthed] = useState<boolean | null>(null);

  useEffect(() => {
    const sb = browserClient();
    sb.auth.getSession().then(({ data }) => setAuthed(!!data.session));
    const { data } = sb.auth.onAuthStateChange((_e, s) => setAuthed(!!s));
    return () => data.subscription.unsubscribe();
  }, []);

  const href = authed ? "/dashboard/new" : "/login?next=/dashboard/new";
  return (
    <Link href={href} className={className}>
      {label}
    </Link>
  );
}
