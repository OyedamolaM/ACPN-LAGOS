import { NextResponse } from "next/server";
import { getMemberSession } from "@/lib/member-auth";

export const runtime = "nodejs";
export async function POST(request: Request) {
  const session = await getMemberSession();
  if (!session) return NextResponse.json({ error: "Sign in to submit payment proof." }, { status: 401 });
  try {
    const form = await request.formData(); const file = form.get("file"); const paymentId = String(form.get("paymentId") ?? "");
    if (!(file instanceof File) || !/^[0-9a-f-]{36}$/i.test(paymentId)) return NextResponse.json({ error: "Choose the payment and proof file." }, { status: 400 });
    if (file.size < 1 || file.size > 5_000_000 || !["application/pdf", "image/jpeg", "image/png"].includes(file.type)) return NextResponse.json({ error: "Proof must be a PDF, JPG or PNG up to 5 MB." }, { status: 400 });
    const extension = file.type === "application/pdf" ? "pdf" : file.type === "image/png" ? "png" : "jpg";
    const path = `${session.user.id}/${paymentId}/${crypto.randomUUID()}.${extension}`;
    const { error: uploadError } = await session.supabase.storage.from("member-payment-proofs").upload(path, Buffer.from(await file.arrayBuffer()), { contentType: file.type, upsert: false });
    if (uploadError) throw uploadError;
    const { error } = await session.supabase.rpc("submit_manual_dues_payment", { payment: paymentId, proof_path: path });
    if (error) return NextResponse.json({ error: "Proof upload could not be linked to this payment. Refresh your dues page and retry." }, { status: 400 });
    return NextResponse.json({ submitted: true });
  } catch {
    return NextResponse.json({ error: "Could not submit payment proof." }, { status: 503 });
  }
}
