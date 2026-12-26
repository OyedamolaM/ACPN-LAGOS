import { NextResponse } from "next/server";
import { z } from "zod";
import { getAdminSession } from "@/lib/auth";
import { normalizePhone } from "@/lib/messaging/shared";
import { messagingError } from "@/lib/messaging/server";

export async function PATCH(request: Request) {
  try {
    const session = await getAdminSession();
    if (!session) return NextResponse.json({ error: "Please sign in as an administrator." }, { status: 401 });
    const parsed = z.object({ id: z.uuid(), phone: z.string().trim().max(40) }).safeParse(await request.json());
    if (!parsed.success) return NextResponse.json({ error: "Enter a valid phone number." }, { status: 400 });
    const phone = normalizePhone(parsed.data.phone);
    if (phone && !/^[1-9]\d{6,14}$/.test(phone)) return NextResponse.json({ error: "Enter a valid phone number, including its country code if needed." }, { status: 400 });
    const { data, error } = await session.supabase.from("messaging_contacts").update({ phone: phone || null }).eq("id", parsed.data.id).select("id,phone").single();
    if (error) throw error;
    return NextResponse.json(data);
  } catch (error) { return messagingError(error); }
}
