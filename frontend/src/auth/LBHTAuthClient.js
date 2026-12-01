import { createClient } from "@supabase/supabase-js";

export function createLBHTAuthClient(configuration = {}) {
  const url = configuration.url;
  const anonKey = configuration.anonKey;

  if (
    typeof url !== "string" ||
    !/^https:\/\/[a-z0-9]{20}\.supabase\.co\/?$/.test(url) ||
    typeof anonKey !== "string" ||
    anonKey.trim().length === 0
  ) {
    throw new Error("LBHT authentication configuration unavailable");
  }

  return createClient(url.replace(/\/$/, ""), anonKey, {
    auth: {
      autoRefreshToken: true,
      persistSession: true,
      detectSessionInUrl: false,
    },
  });
}