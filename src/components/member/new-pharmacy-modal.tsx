"use client";
import { FormEvent, useRef, useState } from "react";
import { createSupabaseBrowserClient } from "@/lib/supabase/browser";

const fields = [["premise_name", "Pharmacy name"], ["premise_address", "Address"], ["zone", "Zone"], ["lga", "LGA"], ["lcda", "LCDA"], ["pharmacy_license_number", "Licence number"], ["office_phone", "Office phone"], ["company_email", "Email"], ["latitude", "Latitude"], ["longitude", "Longitude"]] as const;
const optional = ["lcda", "company_email"];

export function NewPharmacyModal() {
  const dialog = useRef<HTMLDialogElement>(null);
  const [values, setValues] = useState<Record<string, string>>({});
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  function locate() {
    navigator.geolocation?.getCurrentPosition(
      ({ coords }) => setValues(current => ({ ...current, latitude: coords.latitude.toFixed(6), longitude: coords.longitude.toFixed(6) })),
      () => setMessage("Location was not shared. Enter the coordinates."));
  }
  async function save(event: FormEvent) {
    event.preventDefault(); setBusy(true); setMessage("");
    const supabase = createSupabaseBrowserClient();
    const { data: { user } } = await supabase.auth.getUser();
    const row = { ...Object.fromEntries(fields.map(([key]) => [key, values[key]?.trim() ?? ""])), latitude: Number(values.latitude), longitude: Number(values.longitude), practice_type: "retail", directory_visible: false, owner_user_id: user?.id };
    const { error } = await supabase.from("member_pharmacies").insert(row);
    setBusy(false);
    if (error) return setMessage("Could not save. Check the details and try again.");
    setValues({}); setMessage("Sent for approval. Request the position once it is approved.");
  }
  return <>
    <button type="button" className="mt-3 text-sm font-bold underline" onClick={() => dialog.current?.showModal()}>My pharmacy is not listed</button>
    <dialog ref={dialog} aria-label="New pharmacy" className="m-auto h-dvh max-h-dvh w-screen max-w-none overflow-y-auto p-5 backdrop:bg-black/50 sm:h-auto sm:max-h-[90vh] sm:w-[32rem] sm:rounded-3xl">
      <button type="button" className="float-right text-sm underline" onClick={() => dialog.current?.close()}>Close</button>
      <form onSubmit={save} className="space-y-3 text-sm">
        {fields.map(([key, label]) => <label key={key} className="block">{label}<input required={!optional.includes(key)} type={key === "latitude" || key === "longitude" ? "number" : key === "company_email" ? "email" : "text"} step="any" value={values[key] ?? ""} onChange={event => setValues(current => ({ ...current, [key]: event.target.value }))} className="mt-1 w-full rounded-xl border p-3" /></label>)}
        <button type="button" className="mr-4 underline" onClick={locate}>Use my location</button>
        <button disabled={busy} className="rounded-full bg-[#126b4a] px-5 py-3 font-bold text-white disabled:opacity-50">Save pharmacy</button>
        {message && <p role="status">{message}</p>}
      </form>
    </dialog>
  </>;
}
