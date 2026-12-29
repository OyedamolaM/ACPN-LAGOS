import type { SupabaseClient } from "@supabase/supabase-js";

export type RosterReportRow = { pcn_number: string; full_name: string; premise_name: string; zone: string; email: string; phone: string; claimed_user_id: string | null };
type Profile = { user_id: string; pcn_number: string; zone: string; account_email: string };
type Levy = { pcn_number: string; premise_name: string };
const normalized = (value: string | null | undefined) => (value ?? "").trim().toLowerCase();

export function rosterEmailReadiness(rows: {email: string}[]) {
  const counts = new Map<string, number>();
  for (const row of rows) { const email=normalized(row.email); if(email)counts.set(email,(counts.get(email)??0)+1); }
  let missingOrInvalid=0,shared=0,uniqueUsable=0;
  for (const row of rows) {
    const email=normalized(row.email);
    if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))missingOrInvalid++;
    else if((counts.get(email)??0)>1)shared++;
    else uniqueUsable++;
  }
  return {missingOrInvalid,shared,uniqueUsable};
}

export async function readReportRows<T>(client: SupabaseClient, table: string, columns: string, order: string) {
  const rows: T[] = [];
  for (let offset = 0; ; offset += 1000) {
    let query = client.from(table).select(columns);
    for (const column of order.split(",")) query = query.order(column);
    const result = await query.range(offset, offset + 999);
    if (result.error) throw result.error;
    const batch = (result.data ?? []) as T[];
    rows.push(...batch);
    if (batch.length < 1000) return rows;
  }
}

export function importedPharmacyRows(roster: RosterReportRow[], levies: Levy[]) {
  const members = new Map(roster.map(row => [row.pcn_number, row]));
  const pharmacies = new Map<string, {registry_key: string; member_name: string; premise_name: string; zone: string; email: string; phone: string}>();
  function add(member: RosterReportRow, name: string) {
    const premise = name.trim();
    if (!premise) return;
    const key = JSON.stringify([member.pcn_number, normalized(premise)]);
    if (!pharmacies.has(key)) pharmacies.set(key, {registry_key: member.pcn_number, member_name: member.full_name, premise_name: premise, zone: member.zone, email: member.email, phone: member.phone});
  }
  for (const member of roster) for (const name of (member.premise_name ?? "").split(/;\s*/)) add(member, name);
  for (const row of levies) { const member = members.get(row.pcn_number); if (member) add(member, row.premise_name); }
  return [...pharmacies.values()].sort((a, b) => a.premise_name.localeCompare(b.premise_name) || a.registry_key.localeCompare(b.registry_key));
}

export function rosterZoneStatistics(roster: RosterReportRow[], profiles: Profile[]) {
  const represented = new Set<string>();
  const emailCounts = new Map<string, number>();
  for (const row of roster) { const email = normalized(row.email); if (email) emailCounts.set(email, (emailCounts.get(email) ?? 0) + 1); }
  const groups = new Map<string, {zone: string; total: number}>();
  function add(zone: string) { const value = zone?.trim() || "Not set"; const key = normalized(value); const old = groups.get(key); if (old) old.total++; else groups.set(key, {zone: value, total: 1}); }
  for (const row of roster) {
    const profile = profiles.find(p => p.user_id === row.claimed_user_id) ?? profiles.find(p => normalized(p.pcn_number) !== "" && normalized(p.pcn_number) === normalized(row.pcn_number));
    if (profile) represented.add(profile.user_id);
    // Imported account profiles can still have a blank PCN before first sign-in.
    // A unique email match avoids counting that account again; it grants no access.
    const email = normalized(row.email);
    if (emailCounts.get(email) === 1) for (const p of profiles) if (normalized(p.account_email) === email) represented.add(p.user_id);
    add(profile?.zone?.trim() || row.zone);
  }
  for (const profile of profiles) if (!represented.has(profile.user_id)) add(profile.zone);
  return { imported_members: roster.length, imported_with_zone: roster.filter(row => row.zone?.trim()).length, total_members: [...groups.values()].reduce((sum, row) => sum + row.total, 0), by_zone: [...groups.values()].sort((a, b) => b.total - a.total || a.zone.localeCompare(b.zone)) };
}

export async function loadImportedPharmacies(client: SupabaseClient) {
  const [roster, levies] = await Promise.all([
    readReportRows<RosterReportRow>(client, "member_registry_2026", "pcn_number,full_name,premise_name,zone,email,phone,claimed_user_id", "pcn_number"),
    readReportRows<Levy>(client, "member_roster_levies", "pcn_number,premise_name,record_key,membership_year", "record_key,membership_year"),
  ]);
  return importedPharmacyRows(roster, levies);
}

export async function loadRosterZoneStatistics(client: SupabaseClient) {
  const [roster, profiles] = await Promise.all([
    readReportRows<RosterReportRow>(client, "member_registry_2026", "pcn_number,full_name,premise_name,zone,email,phone,claimed_user_id", "pcn_number"),
    readReportRows<Profile>(client, "member_profiles", "user_id,pcn_number,zone,account_email", "user_id"),
  ]);
  return rosterZoneStatistics(roster, profiles);
}
