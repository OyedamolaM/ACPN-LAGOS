import { NextResponse } from "next/server";
import { getAdminSession } from "@/lib/auth";
const departments=["Programme","Operations","Venue","Communications","Partnerships","Digital","Other"] as const;
const priorities=["low","medium","high","critical"] as const;
const statuses=["open","in_progress","blocked","done"] as const;

export async function GET() {
  const session=await getAdminSession(); if(!session)return NextResponse.json({error:"Admin sign-in required."},{status:401});
  const {data,error}=await session.supabase.from("improvement_tasks").select("id,title,description,department,priority,status,due_date,source_response_id,created_at,updated_at,task_activity(id,action,before_state,after_state,created_at)").order("created_at",{ascending:false});
  if(error)return NextResponse.json({error:"Could not load improvement tasks."},{status:500});
  return NextResponse.json({tasks:data});
}

export async function POST(request:Request) {
  const session=await getAdminSession(); if(!session)return NextResponse.json({error:"Admin sign-in required."},{status:401});
  const body=await request.json().catch(()=>null);
  if(!body||typeof body.title!=="string"||body.title.trim().length<3||body.title.length>180||typeof body.description!=="string"||body.description.length>3000||!departments.includes(body.department)||!priorities.includes(body.priority)||!statuses.includes(body.status)||!(body.due_date===null||typeof body.due_date==="string"))return NextResponse.json({error:"Review the task details and try again."},{status:400});
  const {data:{user}}=await session.supabase.auth.getUser();
  const {data,error}=await session.supabase.from("improvement_tasks").insert({title:body.title.trim(),description:body.description,department:body.department,priority:body.priority,status:body.status,due_date:body.due_date||null,source_response_id:body.source_response_id||null,created_by:user!.id}).select("id").single();
  if(error)return NextResponse.json({error:"Could not save this task."},{status:500});
  return NextResponse.json({id:data.id},{status:201});
}

export async function PATCH(request:Request) {
  const session=await getAdminSession(); if(!session)return NextResponse.json({error:"Admin sign-in required."},{status:401});
  const body=await request.json().catch(()=>null); if(!body||typeof body.id!=="string")return NextResponse.json({error:"Invalid task."},{status:400});
  const patch:Record<string,unknown>={};
  if(typeof body.title==="string"&&body.title.trim().length>=3&&body.title.length<=180)patch.title=body.title.trim();
  if(typeof body.description==="string"&&body.description.length<=3000)patch.description=body.description;
  if(departments.includes(body.department))patch.department=body.department;
  if(priorities.includes(body.priority))patch.priority=body.priority;
  if(statuses.includes(body.status))patch.status=body.status;
  if(body.due_date===null||typeof body.due_date==="string")patch.due_date=body.due_date||null;
  if(!Object.keys(patch).length)return NextResponse.json({error:"No valid changes provided."},{status:400});
  const {error}=await session.supabase.from("improvement_tasks").update(patch).eq("id",body.id);
  if(error)return NextResponse.json({error:"Could not update this task."},{status:500});
  return NextResponse.json({ok:true});
}
