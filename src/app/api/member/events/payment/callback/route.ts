import { NextResponse } from "next/server";
import { getMemberSession } from "@/lib/member-auth";
import { verifyPaystackTransaction } from "@/lib/payments/paystack";
import { createSupabaseServiceClient } from "@/lib/supabase/admin";
export const runtime="nodejs";
export async function GET(request:Request){
  const origin=new URL(request.url).origin,reference=new URL(request.url).searchParams.get("reference")??"";const session=await getMemberSession();
  if(!session)return NextResponse.redirect(new URL("/member/login",origin));
  if(!reference||reference.length>100)return NextResponse.redirect(new URL("/member/events?payment=invalid",origin));
  const {data:payment}=await session.supabase.from("member_event_payments").select("id,status").eq("provider_reference",reference).maybeSingle();
  if(!payment)return NextResponse.redirect(new URL("/member/events?payment=not-found",origin));
  try{const verified=await verifyPaystackTransaction(reference);if(verified.reference!==reference)throw new Error("mismatch");const admin=createSupabaseServiceClient();
    if(["failed","abandoned","reversed"].includes(verified.status??"")){await admin.rpc("fail_paystack_member_event_payment",{provider_ref:reference,provider_status:verified.status??"failed"});return NextResponse.redirect(new URL("/member/events?payment=failed",origin));}
    if(verified.status!=="success"||!verified.id||!verified.amount||!verified.currency)throw new Error("not confirmed");
    const {error}=await admin.rpc("confirm_paystack_member_event_payment",{provider_ref:reference,provider_txn:String(verified.id),verified_amount:verified.amount,verified_currency:verified.currency});if(error)throw error;
    return NextResponse.redirect(new URL("/member/events?payment=success",origin));
  }catch{return NextResponse.redirect(new URL("/member/events?payment=not-confirmed",origin));}
}
