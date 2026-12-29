"use client";

import { createBrowserClient } from "@supabase/ssr";
import { getEnv } from "@/lib/env";

/**
 * Browser Supabase client. All LUVIA tables live in the dedicated `luvia`
 * Postgres schema so this project can share a Supabase project without
 * colliding with other apps. Requires `luvia` in the project's exposed
 * schemas (see docs/DATABASE_DESIGN.md).
 */
export const SUPABASE_SCHEMA = "luvia";

let client: ReturnType<typeof createBrowserClient> | null = null;

export function getSupabaseBrowser() {
  if (client) return client;
  const env = getEnv();
  client = createBrowserClient(env.NEXT_PUBLIC_SUPABASE_URL, env.NEXT_PUBLIC_SUPABASE_ANON_KEY, {
    db: { schema: SUPABASE_SCHEMA },
    auth: { persistSession: true, autoRefreshToken: true },
  });
  return client;
}
