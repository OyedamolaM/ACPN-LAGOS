import "server-only";
import { randomBytes } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";

export type ActivationRosterRow = { pcn_number: string; email: string };
export const activationNotice = "Check the email attached to your member record. Open the link in this browser, then choose your password. If you cannot access that email, contact ACPN Lagos.";

export async function provisionRosterAccount(service: SupabaseClient, row: ActivationRosterRow) {
  const email = row.email.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return "needsEmail" as const;
  // Shared mailboxes cannot establish which member owns a single login.
  const { data: matches, error: matchError } = await service.from("member_registry_2026")
    .select("pcn_number").eq("email", email).limit(2);
  if (matchError) throw matchError;
  if (matches?.length !== 1 || matches[0].pcn_number !== row.pcn_number) return "needsEmail" as const;
  const { data, error } = await service.auth.admin.createUser({
    email,
    password: randomBytes(48).toString("base64url"),
    email_confirm: false,
    user_metadata: { account_type: "member", pcn_number: row.pcn_number },
    app_metadata: { imported_roster_pcn: row.pcn_number, roster_activation_pending: true },
  });
  if (error) {
    if (["email_exists", "user_already_exists"].includes(error.code ?? "")) return "existing" as const;
    throw error;
  }
  if (!data.user) throw new Error("Account provisioning returned no user.");
  return "created" as const;
}

export async function provisionRosterAccounts(service: SupabaseClient, rows: ActivationRosterRow[]) {
  const result = { created: 0, existing: 0, needsEmail: 0, failed: 0 };
  for (let offset = 0; offset < rows.length; offset += 5) {
    const outcomes = await Promise.allSettled(rows.slice(offset, offset + 5).map(row => provisionRosterAccount(service, row)));
    for (const outcome of outcomes) {
      if (outcome.status === "fulfilled") result[outcome.value]++;
      else result.failed++;
    }
  }
  return result;
}

export async function findActivationRoster(service: SupabaseClient, identifier: string) {
  const input = identifier.trim();
  const byEmail = input.includes("@");
  const query = service.from("member_registry_2026").select("pcn_number,email,claimed_user_id")
    .eq(byEmail ? "email" : "pcn_number", byEmail ? input.toLowerCase() : input.replace(/\s/g, "").toUpperCase()).limit(2);
  const { data, error } = await query;
  if (error) throw error;
  return data?.length === 1 ? data[0] as ActivationRosterRow & { claimed_user_id: string | null } : null;
}
