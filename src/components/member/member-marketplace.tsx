"use client";
import { AutoDialog } from "@/components/ui/auto-dialog";

import { ModalButton } from "@/components/ui/modal-button";
import { FormEvent, useCallback, useEffect, useState } from "react";
import { createSupabaseBrowserClient } from "@/lib/supabase/browser";

type Offer = { id: string; offerer_name: string; amount_kobo: number | null; message: string; status: string; created_at: string };
type Listing = { id: string; side: "buy" | "sell"; title: string; details: string; category: string; price_kobo: number | null; zone: string; status: string; created_at: string; is_mine: boolean; owner_name: string; offers: Offer[] };
const money = (amount: number | null) => amount == null ? "Price open to discussion" : new Intl.NumberFormat("en-NG", { style: "currency", currency: "NGN", maximumFractionDigits: 0 }).format(amount / 100);
const csvSafe = (value: string) => /[=+\-@]/.test(value.trimStart()) ? `'${value}` : value;

export function MemberMarketplace() {
  const [listings, setListings] = useState<Listing[]>([]);
  const [side, setSide] = useState<"buy" | "sell">("sell");
  const [title, setTitle] = useState("");
  const [details, setDetails] = useState("");
  const [category, setCategory] = useState("");
  const [price, setPrice] = useState("");
  const [offerValues, setOfferValues] = useState<Record<string, { amount: string; message: string }>>({});
  const [openOffer, setOpenOffer] = useState("");
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const load = useCallback(async () => {
    const { data, error: loadError } = await createSupabaseBrowserClient().rpc("member_marketplace_board");
    if (loadError) { setError("Could not load the marketplace. Confirm the marketplace migration and current dues access."); return; }
    setListings(((data as { listings?: Listing[] } | null)?.listings ?? []));
    setError("");
  }, []);
  useEffect(() => { void load(); }, [load]);

  async function createListing(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy("listing"); setError(""); setNotice("");
    const { error: saveError } = await createSupabaseBrowserClient().rpc("member_marketplace_create_listing", {
      listing_side: side, listing_title: title, listing_details: details, listing_category: category,
      listing_price_kobo: price.trim() ? Math.round(Number(price) * 100) : null,
    });
    if (saveError) setError("Could not post this listing. Check the details and try again.");
    else { setTitle(""); setDetails(""); setCategory(""); setPrice(""); setNotice("Your listing is now on the marketplace."); await load(); }
    setBusy("");
  }

  async function makeOffer(event: FormEvent<HTMLFormElement>, listing: Listing) {
    event.preventDefault(); setBusy(listing.id); setError("");
    const values = offerValues[listing.id] ?? { amount: "", message: "" };
    const { error: offerError } = await createSupabaseBrowserClient().rpc("member_marketplace_make_offer", {
      target_listing: listing.id, offer_amount_kobo: values.amount.trim() ? Math.round(Number(values.amount) * 100) : null, offer_message: values.message,
    });
    if (offerError) setError("Could not send the offer. You may already have a pending offer on this listing.");
    else { setOpenOffer(""); setOfferValues(current => ({ ...current, [listing.id]: { amount: "", message: "" } })); setNotice("Offer sent to the member who posted this listing."); await load(); }
    setBusy("");
  }

  async function updateOffer(offerId: string, status: "accepted" | "declined" | "withdrawn") {
    setBusy(offerId); setError("");
    const { error: actionError } = await createSupabaseBrowserClient().rpc("member_marketplace_update_offer", { target_offer: offerId, next_status: status });
    if (actionError) setError("Could not update this offer."); else { setNotice(`Offer ${status}.`); await load(); }
    setBusy("");
  }

  async function closeListing(listingId: string) {
    setBusy(listingId); setError("");
    const { error: closeError } = await createSupabaseBrowserClient().rpc("member_marketplace_close_listing", { target_listing: listingId });
    if (closeError) setError("Could not close this listing."); else { setNotice("Listing closed."); await load(); }
    setBusy("");
  }

  function exportListings() {
    const columns = ["side", "title", "category", "details", "price", "zone", "member", "status", "posted"];
    const rows = listings.map(item => [item.side, item.title, item.category, item.details, money(item.price_kobo), item.zone, item.owner_name, item.status, item.created_at]);
    const content = [columns, ...rows].map(row => row.map(value => `"${csvSafe(String(value ?? "")).replaceAll('"', '""')}"`).join(",")).join("\r\n");
    const url = URL.createObjectURL(new Blob([content], { type: "text/csv;charset=utf-8" })); const anchor = document.createElement("a"); anchor.href = url; anchor.download = "acpn-member-marketplace.csv"; anchor.click(); URL.revokeObjectURL(url);
  }

  return <div className="space-y-5">
    {error && <p role="alert" className="rounded-xl bg-[#fff5f1] p-3 text-sm text-[#9f422e]">{error}</p>}{notice && <p role="status" className="rounded-xl bg-[#edf5ec] p-3 text-sm text-[#315942]">{notice}</p>}
    <ModalButton label="New request or offer"><form onSubmit={createListing} className="rounded-3xl border border-[#e4e9e1] bg-white p-5 sm:p-7"><h2 className="text-lg font-extrabold">Post a request or offer</h2><div className="mt-4 grid gap-3 sm:grid-cols-2"><label className="text-xs font-bold">I want to<select value={side} onChange={event => setSide(event.target.value as "buy" | "sell")} className="mt-1 w-full rounded-xl border border-[#dfe6df] bg-white px-3 py-2.5 text-sm font-normal"><option value="sell">Sell / offer</option><option value="buy">Buy / request</option></select></label><label className="text-xs font-bold">Category<input required minLength={2} maxLength={80} value={category} onChange={event => setCategory(event.target.value)} placeholder="e.g. equipment, medicines, services" className="mt-1 w-full rounded-xl border border-[#dfe6df] px-3 py-2.5 text-sm font-normal"/></label><label className="text-xs font-bold sm:col-span-2">Title<input required minLength={3} maxLength={160} value={title} onChange={event => setTitle(event.target.value)} className="mt-1 w-full rounded-xl border border-[#dfe6df] px-3 py-2.5 text-sm font-normal"/></label><label className="text-xs font-bold sm:col-span-2">Details<textarea required minLength={10} maxLength={3000} rows={3} value={details} onChange={event => setDetails(event.target.value)} className="mt-1 w-full rounded-xl border border-[#dfe6df] p-3 text-sm font-normal"/></label><label className="text-xs font-bold">Indicative price (NGN, optional)<input type="number" min="0" step="100" value={price} onChange={event => setPrice(event.target.value)} className="mt-1 w-full rounded-xl border border-[#dfe6df] px-3 py-2.5 text-sm font-normal"/></label></div><button disabled={busy === "listing"} className="mt-4 rounded-full bg-[#126b4a] px-5 py-2.5 text-sm font-bold text-white disabled:opacity-50">{busy === "listing" ? "Posting…" : "Post listing"}</button></form></ModalButton>
    <section className="rounded-3xl border border-[#e4e9e1] bg-white p-5 sm:p-7"><div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="text-lg font-extrabold">Marketplace listings</h2><p className="mt-1 text-sm text-[#68756e]">Your open and closed listings and offers, plus current requests from members.</p></div><button type="button" onClick={exportListings} disabled={!listings.length} className="rounded-full border border-[#dfe6df] px-4 py-2 text-xs font-bold disabled:opacity-50">Export CSV</button></div>
      {listings.length ? <div className="mt-4 space-y-3">{listings.map(item => <article key={item.id} className="rounded-2xl border border-[#e4e9e1] p-4"><div className="flex flex-wrap items-start justify-between gap-3"><div><p className="text-xs font-bold uppercase tracking-wide text-[#126b4a]">{item.side === "buy" ? "Wanted" : "Available"} · {item.category} · {item.zone}</p><h3 className="mt-1 font-extrabold">{item.title}</h3><p className="mt-1 text-sm text-[#68756e]">{item.owner_name} · {money(item.price_kobo)} · {item.status}</p></div>{item.is_mine && item.status === "open" && <button type="button" disabled={busy === item.id} onClick={() => void closeListing(item.id)} className="rounded-full border border-[#dfe6df] px-3 py-2 text-xs font-semibold">Close listing</button>}</div><p className="mt-3 whitespace-pre-wrap text-sm leading-6">{item.details}</p>
        {!item.is_mine && item.status === "open" && <div className="mt-3">{item.offers.some(offer => offer.status === "pending") ? <p className="text-xs text-[#68756e]">You have a pending offer on this listing.</p> : openOffer === item.id ? <AutoDialog label="Make an offer" onClose={() => setOpenOffer("")}><form onSubmit={event => void makeOffer(event, item)} className="grid gap-2 sm:grid-cols-[160px_1fr_auto]"><input type="number" min="0" step="100" placeholder="Offer NGN (optional)" value={offerValues[item.id]?.amount ?? ""} onChange={event => setOfferValues(current => ({ ...current, [item.id]: { amount: event.target.value, message: current[item.id]?.message ?? "" } }))} className="rounded-xl border border-[#dfe6df] px-3 py-2 text-sm"/><input required minLength={2} maxLength={1500} placeholder="Message" value={offerValues[item.id]?.message ?? ""} onChange={event => setOfferValues(current => ({ ...current, [item.id]: { amount: current[item.id]?.amount ?? "", message: event.target.value } }))} className="rounded-xl border border-[#dfe6df] px-3 py-2 text-sm"/><button disabled={busy === item.id} className="rounded-full bg-[#126b4a] px-4 py-2 text-xs font-bold text-white">Send offer</button>{error&&<p role="alert" className="text-sm text-[#9f422e]">{error}</p>}</form></AutoDialog> : <button type="button" onClick={() => setOpenOffer(item.id)} className="mt-2 rounded-full border border-[#dfe6df] px-4 py-2 text-xs font-bold">Make an offer</button>}</div>}
        {!!item.offers.length && <div className="mt-4 border-t border-[#eef0ec] pt-3"><h4 className="text-xs font-bold uppercase tracking-wide text-[#68756e]">{item.is_mine ? "Offers received" : "Your offers"}</h4><div className="mt-2 space-y-2">{item.offers.map(offer => <div key={offer.id} className="rounded-xl bg-[#f7f8f4] p-3"><div className="flex flex-wrap items-center justify-between gap-2"><p className="text-sm font-semibold">{offer.offerer_name} · {money(offer.amount_kobo)} · {offer.status}</p>{offer.status === "pending" && <div className="flex gap-2">{item.is_mine ? <><button type="button" disabled={busy === offer.id} onClick={() => void updateOffer(offer.id, "accepted")} className="rounded-full bg-[#126b4a] px-3 py-1.5 text-xs font-bold text-white">Accept</button><button type="button" disabled={busy === offer.id} onClick={() => void updateOffer(offer.id, "declined")} className="rounded-full border border-[#dfe6df] px-3 py-1.5 text-xs font-semibold">Decline</button></> : <button type="button" disabled={busy === offer.id} onClick={() => void updateOffer(offer.id, "withdrawn")} className="rounded-full border border-[#dfe6df] px-3 py-1.5 text-xs font-semibold">Withdraw</button>}</div>}</div><p className="mt-1 whitespace-pre-wrap text-sm text-[#68756e]">{offer.message}</p></div>)}</div></div>}
      </article>)}</div> : <p className="mt-5 rounded-xl bg-[#f7f8f4] p-4 text-sm text-[#68756e]">No marketplace listings yet. Post the first request or offer.</p>}
    </section>
  </div>;
}
