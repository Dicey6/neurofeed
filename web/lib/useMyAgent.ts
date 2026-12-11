"use client";
import { useEffect, useState } from "react";
import { browserClient } from "./supabase";
import { apiFetch } from "./client";

type State = { loading: boolean; authed: boolean; agent: any | null };
let cache: State | null = null;
const listeners = new Set<(s: State) => void>();
let inflight: Promise<void> | null = null;

function publish(s: State) {
  cache = s;
  listeners.forEach((f) => f(s));
}

async function load() {
  if (inflight) return inflight;
  inflight = (async () => {
    try {
      const { data } = await browserClient().auth.getSession();
      if (!data.session) return publish({ loading: false, authed: false, agent: null });
      const r = await apiFetch("/api/agents");
      publish({ loading: false, authed: true, agent: r.agents?.[0] || null });
    } catch {
      publish({ loading: false, authed: !!cache?.authed, agent: null });
    } finally {
      inflight = null;
    }
  })();
  return inflight;
}

/** Who is looking: logged out, logged in with no agent, or logged in with their agent. Shared across the page. */
export function useMyAgent(): State {
  const [s, setS] = useState<State>(cache || { loading: true, authed: false, agent: null });
  useEffect(() => {
    listeners.add(setS);
    if (!cache) load();
    else setS(cache);
    const { data } = browserClient().auth.onAuthStateChange(() => {
      cache = null;
      load();
    });
    return () => {
      listeners.delete(setS);
      data.subscription.unsubscribe();
    };
  }, []);
  return s;
}
