import { NextResponse } from "next/server";
import { getAdminSession } from "@/lib/auth";
import { emailActionSchema } from "@/lib/messaging/email-controls";
import { messagingError } from "@/lib/messaging/server";

export async function POST(request: Request) {
  try {
    const session = await getAdminSession();
    if (!session) return NextResponse.json({ error: "Admin sign-in required." }, { status: 401 });
    const parsed = emailActionSchema.safeParse(await request.json());
    if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0].message }, { status: 400 });
    const value = parsed.data;
    const { error } = await session.supabase.rpc("messaging_update_email_controls", {
      action: value.action,
      options: value.action === "settings" ? value.options : {},
      note: value.action === "settings" ? "" : value.note,
    });
    if (error) throw error;
    return NextResponse.json({ saved: true });
  } catch (error) { return messagingError(error); }
}
