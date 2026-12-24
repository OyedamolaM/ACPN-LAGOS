"use client";
import { AcpnLogo } from "@/components/acpn-logo";
import { useState } from "react";
import { CheckCircle2 } from "lucide-react";

const YES_NO = [["yes", "Yes"], ["no", "No"]];
const YES_NO_MAYBE = [...YES_NO, ["maybe", "Maybe"]];
const RATINGS = ["Poor", "Fair", "Good", "Very good", "Excellent"].map((text, i) => [String(i + 1), `${i + 1} ${text}`]);
const field = "mt-2 block w-full rounded-xl border border-[#e4e9e1] px-4 py-3 font-normal outline-none focus:border-[#65a180]";

export function PartnerFeedbackForm() {
  const [company, setCompany] = useState("");
  const [attended, setAttended] = useState("");
  const [rating, setRating] = useState("");
  const [attending, setAttending] = useState("");
  const [expectations, setExpectations] = useState("");
  const [improvement, setImprovement] = useState("");
  const [suggestions, setSuggestions] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState("");

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const r = await fetch("/api/surveys/partners", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          company_name: company.trim(),
          attended_last_year: attended,
          // Only sent for companies that attended, even if a rating was picked earlier
          overall_rating: attended === "yes" ? Number(rating) : null,
          attending_this_year: attending,
          expectations,
          improvement_suggestion: improvement,
          company_suggestions: suggestions,
        }),
      });
      const b = await r.json();
      if (!r.ok) throw new Error(b.error);
      setDone(true);
    } catch (err) {
      setError(err instanceof Error && err.message ? err.message : "Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="min-h-screen bg-[#f7f8f4] px-5 py-10">
      <div className="mx-auto max-w-2xl">
        <div className="rounded-3xl bg-[#0b4933] p-7 text-white sm:p-10">
          <div className="mb-4"><AcpnLogo /></div>
          <p className="text-xs font-bold uppercase tracking-[.16em] text-[#d8ee9a]">ACPN LAGOS · CEC 2027</p>
          <h1 className="mt-3 text-3xl font-extrabold">Partner feedback</h1>
          <p className="mt-3 text-sm leading-6 text-white/70">Help us shape your CEC 2027 partnership experience.</p>
        </div>

        {done ? (
          <div className="mt-6 rounded-3xl border border-[#d9e9dc] bg-white p-10 text-center">
            <CheckCircle2 className="mx-auto text-[#126b4a]" size={40} />
            <h2 className="mt-4 text-xl font-bold">Thank you for partnering with us.</h2>
            <p className="mt-2 text-sm text-[#68756e]">Your feedback has been recorded separately from attendee surveys.</p>
          </div>
        ) : (
          <form onSubmit={submit} className="mt-6 space-y-5 rounded-3xl border border-[#e4e9e1] bg-white p-6 sm:p-9">
            <label className="block text-sm font-semibold">
              Company name <b className="text-[#c75238]">*</b>
              <input required pattern=".*\S.*" maxLength={200} autoComplete="organization" value={company} onChange={(e) => setCompany(e.target.value)} className={field} />
            </label>

            <Choice name="attended" label="Did your company attend last year?" options={YES_NO} value={attended} set={setAttended} />

            {attended === "yes" && (
              <Choice name="rating" label="Rate your overall experience at CEC 2026" options={RATINGS} value={rating} set={setRating} />
            )}

            <Choice name="attending" label="Is your company attending this year?" options={YES_NO_MAYBE} value={attending} set={setAttending} />

            <Area label="What would you like to see this year?" value={expectations} set={setExpectations} />
            <Area label="What would you like us to improve on from last year?" value={improvement} set={setImprovement} />
            <Area label="What are your suggestions to make your CEC experience better for your company?" value={suggestions} set={setSuggestions} />

            {error && <p role="alert" className="rounded-xl bg-[#fff5f1] p-3 text-sm text-[#9f422e]">{error}</p>}

            <button disabled={busy} className="w-full rounded-full bg-[#126b4a] py-3.5 font-bold text-white disabled:opacity-60">
              {busy ? "Submitting…" : "Submit partner feedback"}
            </button>
          </form>
        )}
      </div>
    </main>
  );
}

function Choice({ name, label, options, value, set }: { name: string; label: string; options: string[][]; value: string; set: (v: string) => void }) {
  return (
    <fieldset>
      <legend className="mb-3 text-sm font-semibold">{label} <b className="text-[#c75238]">*</b></legend>
      <div className="flex flex-wrap gap-2">
        {options.map(([v, text]) => (
          <label key={v} className={`cursor-pointer rounded-xl border px-4 py-3 text-sm focus-within:ring-2 focus-within:ring-[#65a180] ${value === v ? "border-[#126b4a] bg-[#eaf3ec] text-[#126b4a]" : "border-[#e4e9e1] text-[#68756e]"}`}>
            <input required className="sr-only" type="radio" name={name} value={v} checked={value === v} onChange={() => set(v)} />
            {text}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

function Area({ label, value, set }: { label: string; value: string; set: (v: string) => void }) {
  return (
    <label className="block text-sm font-semibold">
      {label}
      <textarea value={value} onChange={(e) => set(e.target.value)} maxLength={3000} rows={3} className={field} />
    </label>
  );
}
