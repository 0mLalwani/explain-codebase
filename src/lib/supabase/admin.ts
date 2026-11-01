import { createClient } from "@supabase/supabase-js";

import { supabaseUrl } from "@/lib/env";
import type { Database } from "@/lib/supabase/database.types";

/*
  The run outlives the response that scheduled it. A process finishing a request
  it already answered has no user to ask for a token, and the token the request
  carried expires minutes in, so the background run uses the service role.

  That bypasses every row policy. The replacement is explicit: each pipeline
  query names the organization the caller was authorised for when the analysis
  was prepared. Nothing here is reachable from the browser.

  The key is read when a run starts, not at module load, so the app still boots
  and builds without it — the run fails with this message instead.
*/
export function createSupabaseAdminClient() {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!key || key.trim() === "") {
    throw new Error(
      "Missing SUPABASE_SERVICE_ROLE_KEY. A background run cannot use a signed-in user's session; add the key to .env.local.",
    );
  }

  return createClient<Database>(supabaseUrl, key, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });
}
