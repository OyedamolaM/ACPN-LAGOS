import { NextResponse } from "next/server";
import { getMemberSession } from "@/lib/member-auth";
import { makeDuesClearancePdf, type DuesReceipt } from "@/lib/payments/dues-receipt-pdf";

export const runtime="nodejs";
export async function GET(_request:Request,{params}:{params:Promise<{paymentId:string}>}){
  const session=await getMemberSession();
  if(!session)return NextResponse.json({error:"Sign in to access this clearance."},{status:401});
  const {paymentId}=await params;
  if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(paymentId))return NextResponse.json({error:"Clearance not found."},{status:404});
  try{
    const {data:payment,error}=await session.supabase.from("member_dues_payments")
      .select("id,user_id,status,receipt_number,provider_reference,paid_at,payer_email,membership_year,membership_expires_on,zone,pharmacy_name,pharmacy_address,payment_method,national_amount_kobo,state_amount_kobo,zonal_amount_kobo,building_levy_amount_kobo,additional_levies_amount_kobo,levy_snapshot,penalty_amount_kobo,total_amount_kobo")
      .eq("id",paymentId).maybeSingle();
    if(error)throw error;
    if(!payment||payment.status!=="paid"||!payment.receipt_number||!payment.paid_at)return NextResponse.json({error:"Confirmed clearance not found."},{status:404});
    const adminAccess=payment.user_id!==session.user.id;
    if(adminAccess){const {data:role,error:roleError}=await session.supabase.from("admin_roles").select("role").eq("user_id",session.user.id).maybeSingle();if(roleError)throw roleError;if(role?.role!=="admin")return NextResponse.json({error:"Clearance not found."},{status:404});}
    const {data:member,error:profileError}=await session.supabase.from("member_profiles").select("first_name,middle_names,surname,pcn_number,profile_status").eq("user_id",payment.user_id).maybeSingle();
    if(profileError)throw profileError;
    if(!member||member.profile_status!=="active")return NextResponse.json({error:"Clearance is available after administrative membership approval."},{status:403});
    const {error:auditError}=await session.supabase.rpc("member_log_dues_clearance_download",{payment:payment.id});if(auditError)throw auditError;
    const pdf=await makeDuesClearancePdf(payment as DuesReceipt,member);
    const safeNumber=String(payment.receipt_number).replace(/[^a-zA-Z0-9_-]/g,"");
    return new Response(Buffer.from(pdf),{headers:{"Content-Type":"application/pdf","Content-Disposition":`attachment; filename="ACPN-Clearance-${safeNumber}.pdf"`,"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff"}});
  }catch{return NextResponse.json({error:"Could not generate this clearance. Please try again or contact ACPN Lagos."},{status:503});}
}
