import { NextResponse } from "next/server";
import { z } from "zod";
import { getAdminSession } from "@/lib/auth";
import { messagingError } from "@/lib/messaging/server";

export async function POST(request: Request) {
  try {
    const session = await getAdminSession();
    if (!session) return NextResponse.json({ error: "Please sign in as an administrator." }, { status: 401 });
    const parsed = z.object({ name: z.string().trim().min(1).max(120), kind: z.enum(["import", "manual"]), source_file: z.string().max(200).default("") }).safeParse(await request.json());
    if (!parsed.success) return NextResponse.json({ error: "Enter a name for this list." }, { status: 400 });
    const { data, error } = await session.supabase.from("messaging_contact_lists").insert({ ...parsed.data, created_by: session.user.id }).select("id,name,kind,source_file,created_at").single();
    if (error) throw error;
    return NextResponse.json(data, { status: 201 });
  } catch (error) { return messagingError(error); }
}
