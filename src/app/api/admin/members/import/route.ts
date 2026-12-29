import { NextResponse } from "next/server";
import { z } from "zod";
import { getAdminSession } from "@/lib/auth";
import { createSupabaseServiceClient } from "@/lib/supabase/admin";
import { provisionRosterAccounts } from "@/lib/member-roster-activation";

const text = z.preprocess(value => value == null ? "" : String(value), z.string());
const rosterRow = z.object({pcn_number:text,full_name:text,email:text,phone:text,zone:text,premise_name:text,source_pcn_number:z.string().optional()});

export async function POST(request: Request) {
  const session = await getAdminSession();
  if (!session) return NextResponse.json({ error: "Administrator sign-in required." }, { status: 401 });
  try {
    const body: unknown = await request.json();
    const parsed = z.object({ rows: z.array(rosterRow).min(1).max(500),phase:z.enum(["records","accounts"]).default("records") }).safeParse(body);
    if (!parsed.success) return NextResponse.json({ error: "Roster batch is invalid. Upload rows with readable values." }, { status: 400 });
    if(parsed.data.phase==="accounts"){
      if(parsed.data.rows.length>10)return NextResponse.json({error:"Prepare up to 10 accounts per batch."},{status:400});
      const accounts=await provisionRosterAccounts(createSupabaseServiceClient(),parsed.data.rows);
      return NextResponse.json({accounts});
    }
    const {data,error}=await session.supabase.rpc("admin_import_roster_records",{import_rows:parsed.data.rows});
    if(error){
      console.error("Member registry import failed",{code:error.code});
      const missing=["42P01","42883","PGRST202","PGRST204"].includes(error.code);
      return NextResponse.json({error:missing?"Apply migration 20270412000000_lossless_roster_import_progress.sql, then retry. No rows in this batch were saved.":`This batch was not saved (${error.code}). Retry the import; already saved records are retained.`,code:error.code},{status:503});
    }
    const result=typeof data==='object'&&data?data:{inserted:Number(data)||0,duplicates:0,records:[]};
    return NextResponse.json({imported:result.inserted,duplicates:result.duplicates,records:result.records});
  } catch {
    return NextResponse.json({ error: "The roster batch could not be read." }, { status: 400 });
  }
}


