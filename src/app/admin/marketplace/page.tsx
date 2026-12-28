import { ModalButton } from "@/components/ui/modal-button";
import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth";

export const dynamic = "force-dynamic";
async function decide(form: FormData) {
  "use server";
  const { supabase } = await requireAdmin();
  const { error } = await supabase.rpc("approve_listing", { target: form.get("id"), approved: form.get("approved") === "yes" });
  if (error) throw new Error("Could not update the listing.");
  revalidatePath("/admin/marketplace");
}
export default async function AdminMarketPage() {
  const { supabase } = await requireAdmin();
  const { data } = await supabase.rpc("market_listings", { include_all: true });
  const items = (data ?? []) as { id: string; title: string; details: string; approved: boolean }[];
  return <main className="mx-auto max-w-4xl px-5 py-8"><h1 className="text-3xl font-extrabold">Product approvals</h1>
    {!items.length && <p className="mt-4">No open sale listings.</p>}
    {items.map(item => <div key={item.id} className="mt-4"><p className="font-bold">{item.title}</p><ModalButton label="Review listing"><form action={decide} className="mt-4 rounded-2xl border bg-white p-5"><input type="hidden" name="id" value={item.id} /><input type="hidden" name="approved" value={item.approved ? "no" : "yes"} /><h2 className="font-bold">{item.title}</h2><p className="text-sm">{item.details}</p><button className="mt-3 rounded-full bg-[#126b4a] px-4 py-2 text-sm font-bold text-white">{item.approved ? "Remove from website" : "Approve for website"}</button></form></ModalButton></div>)}</main>;
}
