import Link from "next/link";
import { Site } from "@/components/site-chrome";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";
export default async function MarketPage() {
  const { data, error } = await (await createSupabaseServerClient()).rpc("market_listings");
  const items = (data ?? []) as { id: string; title: string; details: string; category: string; price_kobo: number | null; zone: string; image_url: string }[];
  return <Site><div className="mx-auto max-w-6xl px-5 py-12"><h1 className="text-3xl font-extrabold">Market and products</h1>
    <p className="mt-2 text-sm">Members can <Link href="/member/marketplace" className="underline">sign in to make an offer</Link>.</p>
    {error ? <p role="alert">Products could not be loaded.</p> : !items.length && <p className="mt-5">No products listed yet.</p>}
    <div className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">{items.map(item => <article id={`product-${item.id}`} key={item.id} className="rounded-2xl border border-[#e4e9e1] bg-white p-6">{item.image_url && <img src={item.image_url} alt={item.title} loading="lazy" className="mb-4 h-48 w-full object-contain" />}<p className="text-xs font-bold uppercase text-[#126b4a]">{item.category}</p><h2 className="mt-2 font-extrabold">{item.title}</h2><p className="mt-2 whitespace-pre-line text-sm text-[#68756e]">{item.details}</p><p className="mt-3 font-bold">{item.price_kobo === null ? "Price on request" : `₦${(item.price_kobo / 100).toLocaleString("en-NG")}`}</p><p className="text-xs">{item.zone}</p></article>)}</div></div></Site>;
}
