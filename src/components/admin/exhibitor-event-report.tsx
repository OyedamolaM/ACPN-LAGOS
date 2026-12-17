export type ExhibitorEventResponse = {
  id: string; submitted_at: string; stage: "during" | "post"; organization: string;
  contact_name: string; email: string; phone: string; overall_rating: number;
  comment: string; suggestion: string;
};

export function ExhibitorEventReport({ responses }: { responses: ExhibitorEventResponse[] }) {
  return <section className="mt-6 overflow-x-auto rounded-3xl border border-[#e4e9e1] bg-white"><div className="border-b border-[#eef0ec] p-5"><h2 className="font-bold">During and post-conference exhibitor responses</h2><p className="mt-1 text-xs text-[#849087]">Newest 300 responses</p></div>{responses.length === 0 ? <p className="p-12 text-center text-sm text-[#849087]">No exhibitor event responses yet.</p> : <table className="w-full min-w-[900px] text-left text-sm"><thead className="bg-[#f8faf7] text-xs uppercase text-[#849087]"><tr>{["Received", "Survey", "Organization", "Contact", "Rating", "Feedback"].map(label=><th key={label} className="px-4 py-3">{label}</th>)}</tr></thead><tbody>{responses.map(response=><tr key={response.id} className="border-t border-[#eef0ec] align-top"><td className="px-4 py-4">{new Date(response.submitted_at).toLocaleDateString()}</td><td className="px-4 py-4">{response.stage === "during" ? "During" : "Post"}</td><td className="px-4 py-4">{response.organization}</td><td className="px-4 py-4">{response.contact_name}<br/>{response.email}<br/>{response.phone}</td><td className="px-4 py-4">{response.overall_rating}/5</td><td className="max-w-sm whitespace-pre-wrap px-4 py-4 text-[#68756e]">{[response.comment,response.suggestion].filter(Boolean).join(" · ") || "—"}</td></tr>)}</tbody></table>}</section>;
}
