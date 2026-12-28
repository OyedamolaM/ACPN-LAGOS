"use client";
import { FormEvent, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ModalButton } from "@/components/ui/modal-button";
import { createSupabaseBrowserClient } from "@/lib/supabase/browser";

type Branch = { premise_name: string; zone: string };
const box = "mt-1 block w-full rounded-lg border p-3";

export function ImportedBranches() {
  const router = useRouter();
  const [rows, setRows] = useState<Branch[]>([]);
  const [error, setError] = useState("");
  useEffect(() => { void createSupabaseBrowserClient().rpc("my_imported_branches").then(({ data }) => setRows((data ?? []) as Branch[])); }, []);

  async function save(event: FormEvent<HTMLFormElement>, row: Branch) {
    event.preventDefault();
    const f = Object.fromEntries(new FormData(event.currentTarget)) as Record<string, string>;
    const { error } = await createSupabaseBrowserClient().rpc("confirm_imported_branch", {
      branch_name: row.premise_name, branch_zone: f.zone || row.zone, address: f.address, area: f.lga, council: f.lcda, licence: f.licence, kind: f.kind, lat: Number(f.lat), lng: Number(f.lng),
    });
    if (error) return setError("Could not save. Check the address, zone and coordinates, then try again.");
    setError(""); setRows((list) => list.filter((r) => r.premise_name !== row.premise_name)); router.refresh();
  }

  function locate(button: HTMLButtonElement) {
    navigator.geolocation.getCurrentPosition(({ coords }) => {
      const form = button.form!;
      (form.elements.namedItem("lat") as HTMLInputElement).value = String(coords.latitude);
      (form.elements.namedItem("lng") as HTMLInputElement).value = String(coords.longitude);
    }, () => setError("Location unavailable. Type the coordinates instead."));
  }

  if (!rows.length) return null;
  return <section className="mb-6 rounded-2xl border bg-white p-5">
    <h2 className="text-lg font-bold">Pharmacies we already have for you</h2>
    {rows.map((row) => <div key={row.premise_name} className="mt-4 border-t pt-3">
      <p className="font-semibold">{row.premise_name}{row.zone && `, ${row.zone}`}</p>
      <ModalButton label="Confirm and complete">
        <form onSubmit={(e) => void save(e, row)} className="space-y-3">
          <h3 className="font-bold">{row.premise_name}</h3>
          {!row.zone && <label className="block">Zone<input name="zone" required className={box} /></label>}
          <label className="block">Address<input name="address" required minLength={5} className={box} /></label>
          <label className="block">LGA<input name="lga" required className={box} /></label>
          <label className="block">LCDA (optional)<input name="lcda" className={box} /></label>
          <label className="block">Licence number<input name="licence" className={box} /></label>
          <label className="block">Practice type<select name="kind" className={box}><option value="retail">Retail</option><option value="wholesale">Wholesale</option><option value="distribution">Distribution</option></select></label>
          <label className="block">Latitude<input name="lat" type="number" step="any" min={6.15} max={6.85} required className={box} /></label>
          <label className="block">Longitude<input name="lng" type="number" step="any" min={2.55} max={4.1} required className={box} /></label>
          <button type="button" onClick={(e) => locate(e.currentTarget)} className="underline">Use my current location</button>
          {error && <p role="alert" className="text-red-700">{error}</p>}
          <button className="block rounded-full bg-[#126b4a] px-5 py-3 font-bold text-white">Submit for review</button>
        </form>
      </ModalButton>
    </div>)}
  </section>;
}
