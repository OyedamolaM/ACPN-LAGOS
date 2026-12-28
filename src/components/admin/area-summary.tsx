type AreaSummary = { area: string; rated: number; poor_or_fair: number; average_rating: number };

export function AreaSummary({ areas }: { areas: AreaSummary[] }) {
  return <section className="mt-5 overflow-hidden rounded-3xl border border-[#e4e9e1] bg-white">
    <div className="p-5"><h2 className="font-bold">Members&apos; conference experiences</h2><p className="mt-1 text-xs text-[#849087]">Ratings from all submitted member responses, including the exhibition</p></div>
    {areas.length === 0 ? <p className="border-t border-[#eef0ec] px-5 py-10 text-center text-sm text-[#849087]">No conference area ratings yet.</p> : <div className="overflow-x-auto"><table className="w-full min-w-[550px] text-left text-sm"><thead className="bg-[#f8faf7] text-xs uppercase tracking-wide text-[#849087]"><tr><th className="px-5 py-3">Conference area</th><th className="px-5 py-3">Ratings</th><th className="px-5 py-3">Average</th><th className="px-5 py-3">Poor or fair</th></tr></thead><tbody>{areas.map((area) => <tr key={area.area} className="border-t border-[#eef0ec]"><td className="px-5 py-3 font-semibold">{area.area}</td><td className="px-5 py-3">{area.rated}</td><td className="px-5 py-3">{area.average_rating} / 5</td><td className="px-5 py-3">{area.poor_or_fair}</td></tr>)}</tbody></table></div>}
  </section>;
}
