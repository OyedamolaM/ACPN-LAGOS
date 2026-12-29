import { AutoDialog } from "@/components/ui/auto-dialog";

export function DetailFields({ fields }: { fields: [string, string | number | null | undefined][] }) {
  return <dl className="mt-5 grid gap-4 sm:grid-cols-2">{fields.map(([label, value]) => <div key={label} className="min-w-0"><dt className="text-xs font-bold text-[#68756e]">{label}</dt><dd className="mt-1 whitespace-pre-wrap break-words text-sm">{value === null || value === undefined || value === "" ? "Not supplied" : value}</dd></div>)}</dl>;
}

export function DirectoryDetails({ name, fields, onClose }: { name: string; fields: [string, string | number | null | undefined][]; onClose: () => void }) {
  return <AutoDialog label="Member details" onClose={onClose}><h2 className="break-words text-2xl font-extrabold">{name}</h2><DetailFields fields={fields}/></AutoDialog>;
}
