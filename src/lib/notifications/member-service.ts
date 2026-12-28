import 'server-only';
import {createSupabaseServiceClient} from '@/lib/supabase/admin';
import {normalizePhone} from '@/lib/messaging/shared';

type Notification={id:string;user_id:string;subject:string;body:string};
export async function dispatchMemberNotifications(){
  const service=createSupabaseServiceClient();
  const {data,error}=await service.rpc('claim_member_notifications',{batch_size:10});
  if(error)throw error;
  const totals={sent:0,review:0,waiting:0};
  for(const item of (data??[]) as Notification[]){
    try{
      const {data:{user},error:userError}=await service.auth.admin.getUserById(item.user_id);
      if(userError||!user)throw new Error('Recipient unavailable');
      let response:Response;
      let channel:'email'|'sms';
      if(user.email&&process.env.BREVO_API_KEY&&process.env.EMAIL_FROM){
        channel='email';
        response=await fetch('https://api.brevo.com/v3/smtp/email',{method:'POST',headers:{'Content-Type':'application/json','api-key':process.env.BREVO_API_KEY},body:JSON.stringify({sender:{name:process.env.EMAIL_FROM_NAME||'ACPN Lagos',email:process.env.EMAIL_FROM},to:[{email:user.email}],subject:item.subject,textContent:item.body,headers:{idempotencyKey:item.id},tags:['member-service']}),signal:AbortSignal.timeout(12000),redirect:'error'});
      }else if(process.env.TERMII_API_KEY&&process.env.TERMII_BASE_URL&&process.env.TERMII_SENDER_ID){
        const {data:profile,error:profileError}=await service.from('member_profiles').select('whatsapp_phone').eq('user_id',item.user_id).maybeSingle();
        if(profileError)throw profileError;
        const phone=normalizePhone(profile?.whatsapp_phone||'');
        if(!/^[1-9]\d{6,14}$/.test(phone))throw new Error('No delivery destination');
        const base=new URL(process.env.TERMII_BASE_URL);
        if(base.protocol!=='https:'||!base.hostname.endsWith('.termii.com'))throw new Error('Invalid SMS provider configuration');
        channel='sms';
        response=await fetch(new URL('/api/sms/send',base.origin),{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({api_key:process.env.TERMII_API_KEY,to:phone,from:process.env.TERMII_SENDER_ID,sms:item.body,type:'plain',channel:'generic'}),signal:AbortSignal.timeout(12000),redirect:'error'});
      }else{
        await service.from('member_service_notifications').update({status:'pending',error:'Configure transactional email or SMS delivery'}).eq('id',item.id);totals.waiting++;continue;
      }
      const receipt=await response.json().catch(()=>null);
      const providerId=channel==='email'?receipt?.messageId:receipt?.message_id_str||receipt?.message_id;
      if(!response.ok||!providerId||(channel==='sms'&&receipt?.code!=='ok'))throw new Error(`Provider response needs review (${response.status})`);
      const {error:saved}=await service.from('member_service_notifications').update({status:'sent',sent_at:new Date().toISOString(),provider_id:String(providerId),error:null}).eq('id',item.id);
      if(saved)throw saved;
      totals.sent++;
    }catch{
      // Do not automatically resend after a timeout: delivery may have succeeded.
      await service.from('member_service_notifications').update({status:'review',error:'Delivery uncertain or rejected. Check provider logs before retrying.'}).eq('id',item.id);totals.review++;
    }
  }
  return totals;
}
