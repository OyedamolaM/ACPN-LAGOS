"use client";

import { experienceAreas, type AreaFeedback } from "@/lib/survey";
import { SectionHeading } from "@/components/ui/section-heading";

export function ExperienceFeedback({ value, onChange }: {
  value: Record<string, AreaFeedback>;
  onChange: (value: Record<string, AreaFeedback>) => void;
}) {
  function update(area: string, change: Partial<AreaFeedback>) {
    onChange({ ...value, [area]: { ...(value[area] ?? { rating: null, comment: "" }), ...change } });
  }

  return <section>
    <SectionHeading number="03" title="Your experience across the conference" detail="Tell us about the areas you used at CEC 2026, including the exhibition. These questions are optional."/>
    <p className="mb-2 text-sm leading-6 text-[#68756e]">Rate from 1 (poor) to 5 (excellent), or choose “Did not experience”. Use the comments to tell us what went wrong and how we can improve.</p>
    <div className="divide-y divide-[#eef0ec]">{experienceAreas.map((area) => {
      const item = value[area] ?? { rating: null, comment: "" };
      return <div key={area} className="py-5">
        <label className="block text-sm font-semibold text-[#28372f]">{area}
          <select value={item.rating ?? ""} onChange={(e) => update(area, { rating: e.target.value === "" ? null : e.target.value === "not_applicable" ? "not_applicable" : Number(e.target.value) })} className="mt-2 block w-full rounded-xl border border-[#e4e9e1] bg-white px-4 py-3 text-sm font-normal outline-none focus:border-[#65a180] sm:max-w-sm">
            <option value="">Select a rating</option><option value="1">1 — Poor</option><option value="2">2 — Fair</option><option value="3">3 — Good</option><option value="4">4 — Very good</option><option value="5">5 — Excellent</option><option value="not_applicable">Did not experience</option>
          </select>
        </label>
        <label className="mt-3 block text-sm font-medium text-[#526159]">{typeof item.rating === "number" && item.rating <= 2 ? "What went wrong, and what should improve?" : "Comments or suggestions (optional)"}
          <textarea value={item.comment} onChange={(e) => update(area, { comment: e.target.value })} maxLength={1000} rows={2} placeholder={area === "Exhibition and exhibitors" ? "Tell us about the stands, exhibitors, products and your experience…" : "Share what worked or what could be improved…"} className="mt-2 block w-full resize-y rounded-xl border border-[#e4e9e1] bg-[#fcfdfa] px-4 py-3 text-sm font-normal outline-none placeholder:text-[#9aa59d] focus:border-[#65a180]"/>
        </label>
      </div>;
    })}</div>
  </section>;
}
