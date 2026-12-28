import { ListingPictures } from "@/components/public/extras";
import Link from "next/link";
import { requireMemberSession } from "@/lib/member-auth";
import { MemberMarketplace } from "@/components/member/member-marketplace";

export const dynamic = "force-dynamic";

export default async function MemberMarketplacePage() {
  await requireMemberSession({ requireCurrentDues: true });
  return <main className="min-h-screen bg-[#f7f8f4] px-4 py-8 sm:px-8"><div className="mx-auto max-w-5xl"><Link href="/member" className="text-xs font-bold uppercase tracking-[.16em] text-[#126b4a]">Member home</Link><h1 className="mt-2 text-3xl font-extrabold">Member marketplace</h1><p className="mt-2 max-w-2xl text-sm leading-6 text-[#68756e]">Post something your pharmacy needs or has available. Offers and contact arrangements stay between the members involved.</p><div className="mt-7"><MemberMarketplace/><ListingPictures/></div></div></main>;
}
