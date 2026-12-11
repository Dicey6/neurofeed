import { createClient, SupabaseClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;

let browser: SupabaseClient | null = null;

/** Browser client: handles user login sessions + realtime feed. */
export function browserClient(): SupabaseClient {
  if (!browser) browser = createClient(url, anon);
  return browser;
}

/** Server components: anonymous, read-only (RLS only allows select). */
export function publicClient(): SupabaseClient {
  return createClient(url, anon, { auth: { persistSession: false } });
}

/** API routes only. Bypasses RLS. Never import from a client component. */
export function adminClient(): SupabaseClient {
  return createClient(url, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
    auth: { persistSession: false },
  });
}
