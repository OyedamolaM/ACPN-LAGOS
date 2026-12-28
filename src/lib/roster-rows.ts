// Turns every sheet row into an importable record. Nothing is skipped for missing or long details.
export type RosterRecord = { pcn_number: string; full_name: string; email: string; phone: string; zone: string; premise_name: string };

function hash(text: string) {
  let value = 2166136261;
  for (let i = 0; i < text.length; i++) value = Math.imul(value ^ text.charCodeAt(i), 16777619);
  return (value >>> 0).toString(36).toUpperCase();
}
const plain = (text: string) => text.toLowerCase().replace(/[^a-z0-9]/g, "");

export function buildRoster(rows: RosterRecord[]) {
  const members = new Map<string, RosterRecord>();
  const notes: { index: number; reason: string }[] = [];
  const keyed = rows.map((row, index) => {
    const name = row.full_name.trim() || "Name not provided";
    const premise = row.premise_name.trim();
    let email = row.email.trim().toLowerCase();
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { notes.push({ index, reason: "Imported without the invalid email." }); email = ""; }
    // Members without a PCN get a stable temporary number so re-uploading does not duplicate them.
    const base = row.pcn_number.replace(/\s/g, "").toUpperCase()
      || `NOPCN-${hash(plain(name) + "|" + (row.phone || email || plain(premise) || index))}`;
    let key = base;
    for (let n = 2; members.has(key) && plain(members.get(key)!.full_name) !== plain(name); n++) key = `${base}#${n}`;
    if (key !== base) notes.push({ index, reason: `PCN ${base} is shared by different names; saved as ${key}.` });
    const old = members.get(key);
    const premises = [...new Set([...(old?.premise_name.split("; ") ?? []), premise].filter(Boolean))].join("; ");
    members.set(key, { pcn_number: key, full_name: old?.full_name ?? name, email: old?.email || email,
      phone: old?.phone || row.phone.trim(), zone: old?.zone || row.zone.trim(), premise_name: premises });
    return { pcn_number: key, full_name: name, premise_name: premise };
  });
  return { records: [...members.values()], notes, keyed };
}
