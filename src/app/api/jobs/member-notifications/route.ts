import {NextResponse} from 'next/server';
import {authorizedSecret} from '@/lib/messaging/server';
import {dispatchMemberNotifications} from '@/lib/notifications/member-service';
export const runtime='nodejs';
export const maxDuration=60;
export async function POST(request:Request){
  if(!authorizedSecret(request,process.env.CRON_SECRET))return NextResponse.json({error:'Unauthorized'},{status:401});
  try{return NextResponse.json(await dispatchMemberNotifications());}
  catch{return NextResponse.json({error:'Notification worker unavailable. Check the workflow migration.'},{status:503});}
}
