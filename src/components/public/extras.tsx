"use client";
import { ModalButton } from "@/components/ui/modal-button";
import Link from "next/link";
import { FormEvent, useCallback, useEffect, useState } from "react";
import { createSupabaseBrowserClient as db } from "@/lib/supabase/browser";

type Item = Record<string, string>;
const field = "mt-2 block w-full rounded-xl border p-3";
const button = "mt-3 rounded-full bg-[#126b4a] px-5 py-2.5 text-sm font-bold text-white";

function useRows(table: string, columns: string, filter?: [string, string]) {
  const [rows, setRows] = useState<Item[]>([]);
  const [user, setUser] = useState("");
  const [admin, setAdmin] = useState(false);
  const [column, value] = filter ?? [];
  const load = useCallback(async () => {
    const client = db();
    let query = client.from(table).select(columns).order("created_at", { ascending: false }).limit(200);
    if (column && value) query = query.eq(column, value);
    const [{ data }, { data: auth }] = await Promise.all([query, client.auth.getUser()]);
    setRows((data ?? []) as unknown as Item[]); setUser(auth.user?.id ?? "");
    if (auth.user) setAdmin(Boolean((await client.rpc("is_admin")).data));
  }, [table, columns, column, value]);
  useEffect(() => { void Promise.resolve().then(load); }, [load]);
  return { rows, user, admin, load };
}

export function Comments({ eventId }: { eventId: string }) {
  const { rows, user, admin, load } = useRows("event_comments", "id,body,author,created_at", ["event_id", eventId]);
  const [body, setBody] = useState(""); const [error, setError] = useState("");
  async function post(event: FormEvent) {
    event.preventDefault();
    const result = await db().from("event_comments").insert({ event_id: eventId, body });
    setError(result.error ? "Only active members can comment." : ""); if (!result.error) { setBody(""); await load(); }
  }
  return <section className="mt-10"><h2 className="text-xl font-bold">Comments ({rows.length})</h2>
    {user ? <form onSubmit={post}><textarea required minLength={2} maxLength={1000} aria-label="Your comment" value={body} onChange={e => setBody(e.target.value)} className={field} /><button className={button}>Post comment</button></form>
      : <p className="mt-3 rounded-xl border bg-white p-4 text-sm"><Link href="/member/login" className="font-bold">Sign in</Link> to join the conversation.</p>}
    {error && <p role="alert">{error}</p>}
    {rows.map(row => <div key={row.id} className="mt-4 border-t pt-3 text-sm"><strong>{row.author || "Member"}</strong><p>{row.body}</p>
      {admin && <button type="button" className="underline" onClick={async () => { await db().from("event_comments").delete().eq("id", row.id); await load(); }}>Delete</button>}</div>)}
  </section>;
}

export function Documents() {
  const { rows, admin, load } = useRows("chapter_documents", "id,title,url,created_at");
  const [title, setTitle] = useState(""); const [message, setMessage] = useState("");
  async function upload(file?: File) {
    if (!file) return;
    if (title.trim().length < 2) return setMessage("Type a title first.");
    const bucket = db().storage.from("documents"); const path = `${crypto.randomUUID()}.pdf`;
    const sent = await bucket.upload(path, file, { contentType: "application/pdf" });
    const saved = sent.error ? sent : await db().from("chapter_documents").insert({ title, url: bucket.getPublicUrl(path).data.publicUrl });
    setMessage(saved.error ? "Upload failed. Use a PDF under 10 MB." : "Document added."); if (!saved.error) { setTitle(""); await load(); }
  }
  return <>{admin && <div className="mt-5 rounded-2xl border bg-white p-5"><label>Title<input value={title} onChange={e => setTitle(e.target.value)} className={field} /></label><label className="mt-3 block">PDF file<input type="file" accept="application/pdf" onChange={e => void upload(e.target.files?.[0])} className="block" /></label><p role="status">{message}</p><p className="text-xs">Anyone can download documents added here.</p></div>}
    {!rows.length && <p className="mt-5">No documents yet.</p>}
    {rows.map(row => <div key={row.id} className="mt-4 flex justify-between gap-3 rounded-2xl border bg-white p-5"><a href={row.url} target="_blank" rel="noreferrer" className="font-bold underline">{row.title}</a>{admin && <button type="button" onClick={async () => { await db().from("chapter_documents").delete().eq("id", row.id); await load(); }}>Remove</button>}</div>)}</>;
}

export function HallBooking() {
  const { rows, user, admin, load } = useRows("hall_bookings", "id,booking_date,purpose,phone,status,created_at");
  const [form, setForm] = useState({ booking_date: "", purpose: "", phone: "" }); const [message, setMessage] = useState("");
  async function send(event: FormEvent) {
    event.preventDefault();
    const { error } = await db().from("hall_bookings").insert(form);
    setMessage(error ? "Could not send the request. Check the date." : "Request sent for approval."); if (!error) await load();
  }
  async function decide(id: string, status: string) {
    const { error } = await db().from("hall_bookings").update({ status }).eq("id", id);
    setMessage(error ? "That date already has an approved booking." : "Saved."); await load();
  }
  if (!user) return <p className="mt-5"><Link href="/member/login" className="font-bold underline">Sign in</Link> to request the hall.</p>;
  return <><ModalButton label="Request booking"><form onSubmit={send} className="mt-5 rounded-2xl border bg-white p-5">
    <label>Date<input required type="date" value={form.booking_date} onChange={e => setForm({ ...form, booking_date: e.target.value })} className={field} /></label>
    <label className="mt-3 block">Purpose<textarea required minLength={5} maxLength={500} value={form.purpose} onChange={e => setForm({ ...form, purpose: e.target.value })} className={field} /></label>
    <label className="mt-3 block">Phone<input required minLength={7} maxLength={30} value={form.phone} onChange={e => setForm({ ...form, phone: e.target.value })} className={field} /></label>
    <button className={button}>Request booking</button><p role="status">{message}</p></form></ModalButton>
    {rows.map(row => <div key={row.id} className="mt-4 rounded-2xl border bg-white p-5 text-sm"><strong>{row.booking_date}</strong> · {row.status}<p>{row.purpose} · {row.phone}</p>
      {admin && row.status === "pending" && <div className="flex gap-4"><button type="button" className={button} onClick={() => void decide(row.id, "approved")}>Approve</button><button type="button" onClick={() => void decide(row.id, "rejected")}>Reject</button></div>}</div>)}</>;
}

export function ListingPictures() {
  const [items, setItems] = useState<Item[]>([]); const [message, setMessage] = useState("");
  useEffect(() => { void (async () => { const client = db(); const { data: auth } = await client.auth.getUser(); if (!auth.user) return;
    const { data } = await client.from("member_marketplace_listings").select("id,title").eq("owner_id", auth.user.id).eq("side", "sell").eq("status", "open"); setItems((data ?? []) as Item[]); })(); }, []);
  async function add(id: string, file?: File) {
    if (!file) return; setMessage("Uploading…");
    try {
      const image = await createImageBitmap(file); const scale = Math.min(1, 1200 / Math.max(image.width, image.height));
      const canvas = document.createElement("canvas"); canvas.width = image.width * scale; canvas.height = image.height * scale;
      canvas.getContext("2d")!.drawImage(image, 0, 0, canvas.width, canvas.height);
      const blob = await new Promise<Blob | null>(done => canvas.toBlob(done, "image/jpeg", 0.75));
      const client = db(); const { data: auth } = await client.auth.getUser();
      const bucket = client.storage.from("product-images"); const path = `${auth.user!.id}/${crypto.randomUUID()}.jpg`;
      const sent = await bucket.upload(path, blob!, { contentType: "image/jpeg" }); if (sent.error) throw sent.error;
      const saved = await client.rpc("set_listing_picture", { target: id, image: bucket.getPublicUrl(path).data.publicUrl }); if (saved.error) throw saved.error;
      setMessage("Picture saved. An admin will approve the listing.");
    } catch { setMessage("Could not add that picture."); }
  }
  if (!items.length) return null;
  return <section className="mx-auto my-6 max-w-5xl rounded-2xl border bg-white p-5"><h2 className="font-bold">Product pictures (reload after posting a new listing)</h2>{items.map(item => <label key={item.id} className="mt-3 block text-sm">{item.title}<input type="file" accept="image/*" className="block" onChange={e => void add(item.id, e.target.files?.[0])} /></label>)}<p role="status">{message}</p></section>;
}
