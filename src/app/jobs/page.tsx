import { Site } from "@/components/site-chrome";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";
export const metadata = { title: "Pharmacy jobs" };

type Job = { id: string; title: string; pharmacy_name: string; zone: string; lga: string; job_type: string; salary_range: string; description: string; how_to_apply: string; closing_date: string };

export default async function JobsPage() {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc("public_jobs");
  const jobs = (data ?? []) as Job[];
  return <Site><div className="mx-auto max-w-4xl px-5 py-12">
    <h1 className="text-3xl font-extrabold">Pharmacy jobs</h1>
    {error && <p role="alert" className="mt-5">Jobs could not be loaded. Please try again.</p>}
    {!error && !jobs.length && <p className="mt-5">There are no open jobs right now.</p>}
    {jobs.map(job => <article id={`job-${job.id}`} key={job.id} className="mt-5 rounded-2xl border border-[#e4e9e1] bg-white p-5">
      <h2 className="text-lg font-bold">{job.title}</h2>
      <p className="text-sm text-[#68756e]">{job.pharmacy_name} · {job.lga}, {job.zone} · {job.job_type.replace("_", " ")}{job.salary_range && ` · ${job.salary_range}`}</p>
      <p className="mt-3 whitespace-pre-line text-sm">{job.description}</p>
      <h3 className="mt-3 text-sm font-bold">How to apply</h3>
      <p className="whitespace-pre-line text-sm">{job.how_to_apply}</p>
      <p className="mt-3 text-xs text-[#68756e]">Closes {job.closing_date}</p>
    </article>)}
  </div></Site>;
}
