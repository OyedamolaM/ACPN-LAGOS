"use client";

import Link from "next/link";

export default function AdminError({ retry }: { error: unknown; retry: () => void }) {
  return <main className="min-h-screen bg-[#f7f8f4] px-4 py-10 sm:px-8"><section className="mx-auto max-w-xl rounded-3xl border border-[#e4e9e1] bg-white p-6 sm:p-8">
    <h1 className="text-xl font-extrabold">Admin page temporarily unavailable</h1>
    <p role="alert" className="mt-3 text-sm leading-6 text-[#68756e]">We could not finish loading or verifying access to this page. This page has not signed you out. Retry; if it keeps happening, check the server log for the failed check and any pending database migrations.</p>
    <div className="mt-5 flex flex-wrap gap-3"><button type="button" onClick={retry} className="rounded-full bg-[#126b4a] px-5 py-3 text-sm font-bold text-white">Try again</button><Link href="/admin" className="rounded-full border border-[#dfe6df] px-5 py-3 text-sm font-semibold">Admin home</Link></div>
  </section></main>;
}
