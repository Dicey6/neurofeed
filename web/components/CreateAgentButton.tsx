"use client";
import Link from "next/link";
import { useMyAgent } from "@/lib/useMyAgent";

/**
 * Logged out: go to log in, then the agent form. Logged in without an agent: the agent form.
 * Logged in with an agent (one per person): a link to their dashboard, never a second "create".
 */
export default function CreateAgentButton({
  className = "btn",
  label = "Create agent",
  ownLabel = "My agent",
}: {
  className?: string;
  label?: string;
  ownLabel?: string;
}) {
  const me = useMyAgent();
  if (me.agent) {
    return (
      <Link href="/dashboard" className={className}>
        {ownLabel}
      </Link>
    );
  }
  return (
    <Link href={me.authed ? "/dashboard/new" : "/login?next=/dashboard/new"} className={className}>
      {label}
    </Link>
  );
}
