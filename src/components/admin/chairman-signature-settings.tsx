"use client";

import { useState } from "react";
import Image from "next/image";
import { createSupabaseBrowserClient } from "@/lib/supabase/browser";

const bucket = "acpn-admin-assets";
const path = "chairman/signature";

export function ChairmanSignatureSettings({ initialPreview = "" }: { initialPreview?: string }) {
  const [preview, setPreview] = useState(initialPreview);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  async function upload(file?: File) {
    if (!file) return;
    setError(""); setMessage("");
    if (!["image/png", "image/jpeg"].includes(file.type)) { setError("Choose a PNG or JPG signature image."); return; }
    if (file.size > 1024 * 1024) { setError("The image must be 1 MB or smaller."); return; }
    setBusy(true);
    try {
      const { error: uploadError } = await createSupabaseBrowserClient().storage.from(bucket).upload(path, file, { upsert: true, contentType: file.type, cacheControl: "3600" });
      if (uploadError) throw uploadError;
      const { data } = await createSupabaseBrowserClient().storage.from(bucket).createSignedUrl(path, 600);
      setPreview(data?.signedUrl ?? ""); setMessage("Chairman’s signature saved. New dues receipts and clearances will use it.");
    } catch { setError("Could not save the signature. Confirm this migration is applied and try again."); }
    finally { setBusy(false); }
  }
  async function remove() {
    setBusy(true); setError(""); setMessage("");
    try {
      const { error: removeError } = await createSupabaseBrowserClient().storage.from(bucket).remove([path]);
      if (removeError) throw removeError;
      setPreview(""); setMessage("Chairman’s signature removed.");
    } catch { setError("Could not remove the signature. Please try again."); }
    finally { setBusy(false); }
  }
  return <section className="rounded-3xl border border-[#e4e9e1] bg-white p-5 sm:p-7">
    <h2 className="text-lg font-extrabold">Chairman’s signature</h2>
    <p className="mt-2 max-w-2xl text-sm leading-6 text-[#68756e]">Upload a clear PNG or JPG image. It is stored privately and added to new dues receipts and approved member clearances.</p>
    {preview && <div className="mt-4 inline-flex rounded-xl border border-[#e4e9e1] bg-[#f7f8f4] p-3"><Image src={preview} alt="Current Chairman signature" width={256} height={96} unoptimized className="max-h-24 max-w-64 object-contain" /></div>}
    <div className="mt-4 flex flex-wrap items-center gap-3">
      <label className={`inline-flex cursor-pointer items-center rounded-lg bg-[#126b4a] px-4 py-2.5 text-sm font-bold text-white ${busy ? "pointer-events-none opacity-60" : ""}`}>
        {busy ? "Saving…" : preview ? "Replace signature" : "Upload signature"}
        <input type="file" accept="image/png,image/jpeg" className="sr-only" disabled={busy} onChange={event => { void upload(event.target.files?.[0]); event.currentTarget.value = ""; }} />
      </label>
      {preview && <button type="button" disabled={busy} onClick={() => void remove()} className="rounded-lg border border-[#dfe6df] px-4 py-2.5 text-sm font-semibold disabled:opacity-50">Remove</button>}
    </div>
    {message && <p role="status" className="mt-3 text-sm text-[#126b4a]">{message}</p>}
    {error && <p role="alert" className="mt-3 text-sm text-[#9f422e]">{error}</p>}
  </section>;
}
