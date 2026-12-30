import { createClient, type SupabaseClient } from "@supabase/supabase-js";

const SUPABASE_SCHEMA = "luvia";

/**
 * Server-only Supabase admin client using SUPABASE_SERVICE_ROLE_KEY.
 * NEVER import this module from client components or expose service keys
 * to the browser. Also do not import constants from `"use client"` modules.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function getSupabaseAdmin(): SupabaseClient<any, "luvia"> | null {
  if (typeof window !== "undefined") {
    throw new Error("getSupabaseAdmin must only be called on the server");
  }
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey) {
    return null;
  }
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return createClient<any, "luvia">(url, serviceKey, {
    db: { schema: SUPABASE_SCHEMA },
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
