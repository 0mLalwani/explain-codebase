"use client";

import { useAuth } from "@clerk/nextjs";
import { createClient } from "@supabase/supabase-js";
import { useMemo } from "react";

import type { Database } from "./database.types";

/*
  The socket opens with the signed-in user's Clerk token, not the publishable
  key alone: subscribing is checked against the same policy as the rows. The
  callback is what the client calls when it connects, so a reconnect gets a
  fresh token rather than the one from page load.

  These are read as literal member expressions on purpose. Next inlines those in
  the browser bundle; the shared env module's dynamic lookup would be blank
  here.
*/
const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? "";

if (url === "" || publishableKey === "") {
  throw new Error(
    "Missing NEXT_PUBLIC_SUPABASE_URL or NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY.",
  );
}

export function useSupabaseBrowserClient() {
  const { getToken } = useAuth();

  return useMemo(
    () =>
      createClient<Database>(url, publishableKey, {
        accessToken: async () =>
          typeof window === "undefined" ? "" : ((await getToken()) ?? ""),
        auth: {
          persistSession: false,
          autoRefreshToken: false,
          detectSessionInUrl: false,
        },
      }),
    [getToken],
  );
}
