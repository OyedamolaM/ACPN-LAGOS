import { NextResponse } from "next/server";
import { getMemberSession } from "@/lib/member-auth";
import { makeEventReceiptPdf, type EventReceipt } from "@/lib/payments/dues-receipt-pdf";

type ReceiptData={payment:EventReceipt & {id:string;user_id:string};member:{first_name:string;middle_names:string;surname:string;pcn_number:string;profile_status:string}|null};
export const runtime="nodejs";
export async function GET(_request:Request,{params}:{params:Promise<{paymentId:string}>}){
  const session=await getMemberSession();
  if(!session)return NextResponse.json({error:"Sign in to access this receipt."},{status:401});
  const {paymentId}=await params;
  if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(paymentId))return NextResponse.json({error:"Receipt not found."},{status:404});
  try{
    const {data,error}=await session.supabase.rpc("member_event_receipt_data",{target_payment:paymentId});
    if(error)throw error;
    const result=data as ReceiptData|null;
    if(!result?.payment)return NextResponse.json({error:"Receipt not found."},{status:404});
    const pdf=await makeEventReceiptPdf(result.payment,result.member);
    if(result.payment.user_id!==session.user.id){const {error:auditError}=await session.supabase.rpc("admin_log_event_receipt_reissue",{target_payment:paymentId});if(auditError)throw auditError;}
    const filename=result.payment.receipt_number.replace(/[^a-zA-Z0-9_-]/g,"");
    return new Response(Buffer.from(pdf),{headers:{"Content-Type":"application/pdf","Content-Disposition":`attachment; filename="${filename}.pdf"`,"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff"}});
  }catch{return NextResponse.json({error:"Could not generate this receipt. Please try again or contact ACPN Lagos."},{status:503});}
}
