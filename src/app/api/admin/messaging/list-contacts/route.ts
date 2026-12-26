import { NextResponse } from "next/server";
import { z } from "zod";
import { getAdminSession } from "@/lib/auth";
import { messagingError } from "@/lib/messaging/server";

export async function GET(request: Request) {
  try {
    const session = await getAdminSession();
    if (!session) return NextResponse.json({ error: "Please sign in as an administrator." }, { status: 401 });
    const params = new URL(request.url).searchParams;
    const listId = z.uuid().safeParse(params.get("list_id"));
    const page = z.coerce.number().int().min(0).max(1000).safeParse(params.get("page") ?? "0");
    if (!listId.success || !page.success) return NextResponse.json({ error: "Choose a valid list." }, { status: 400 });
    const { data, error } = await session.supabase.from("messaging_contacts")
      .select("id,full_name,email,phone,zone,channels", { count: "exact" })
      .eq("list_id", listId.data).order("full_name").range(page.data * 50, page.data * 50 + 49);
    if (error) throw error;
    return NextResponse.json({ contacts: data ?? [], hasMore: (data?.length ?? 0) === 50 }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) { return messagingError(error); }
}
