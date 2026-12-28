import { createBrowserClient } from "@supabase/ssr";
import { recoveryCodesEnabled } from "./features";

export function createSupabaseBrowserClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) throw new Error("Authentication is not configured yet.");
  return createBrowserClient(url, key, { auth: { experimental: { recoveryCodes: recoveryCodesEnabled } } });
}
