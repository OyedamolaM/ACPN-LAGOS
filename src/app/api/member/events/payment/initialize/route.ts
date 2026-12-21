import { NextResponse } from "next/server";
import { z } from "zod";
import { getMemberSession } from "@/lib/member-auth";
import { initializePaystackTransaction } from "@/lib/payments/paystack";

const schema=z.object({eventId:z.string().uuid(),method:z.enum(["paystack","manual_transfer","pos"])});
export const runtime="nodejs";
export async function POST(request:Request){
  const session=await getMemberSession();if(!session)return NextResponse.json({error:"Sign in to continue."},{status:401});
  try{const parsed=schema.safeParse(await request.json());if(!parsed.success)return NextResponse.json({error:"Choose a valid event payment method."},{status:400});
    if(parsed.data.method==="paystack"&&!process.env.PAYSTACK_SECRET_KEY)return NextResponse.json({error:"Online checkout is not configured. Use bank transfer or POS and submit proof."},{status:503});
    const {data,error}=await session.supabase.rpc("create_member_event_payment",{target_event:parsed.data.eventId,payment_kind:parsed.data.method});if(error||!data)return NextResponse.json({error:error?.message??"Could not prepare event payment."},{status:400});
    if(parsed.data.method!=="paystack")return NextResponse.json({paymentId:data.payment_id,amountKobo:data.amount_kobo,reference:data.reference,method:parsed.data.method});
    try{const authorizationUrl=await initializePaystackTransaction({email:data.email,amount:data.amount_kobo,reference:data.reference,callbackUrl:`${new URL(request.url).origin}/api/member/events/payment/callback`,paymentId:data.payment_id});return NextResponse.json({authorizationUrl});}
    catch{await session.supabase.rpc("fail_member_event_payment",{target_payment:data.payment_id});return NextResponse.json({error:"Paystack could not start checkout. Try again."},{status:502});}
  }catch{return NextResponse.json({error:"Event checkout is temporarily unavailable."},{status:503});}
}
