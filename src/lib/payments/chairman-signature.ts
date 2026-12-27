import "server-only";
import { createSupabaseServiceClient } from "@/lib/supabase/admin";

export async function getChairmanSignaturePreview(): Promise<string> {
  try {
    const { data, error } = await createSupabaseServiceClient().storage
      .from("acpn-admin-assets").createSignedUrl("chairman/signature", 600);
    return error ? "" : data.signedUrl;
  } catch { return ""; }
}
