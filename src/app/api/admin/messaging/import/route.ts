import { NextResponse } from "next/server";
import { z } from "zod";
import { getAdminSession } from "@/lib/auth";
import { channels, contactSchema } from "@/lib/messaging/shared";
import { messagingError } from "@/lib/messaging/server";

export async function POST(request: Request) {
  try {
    const session = await getAdminSession();
    if (!session) return NextResponse.json({ error: "Admin sign-in required." }, { status: 401 });
    const parsed = z.object({ list_id: z.uuid(), contacts: z.array(contactSchema).min(1).max(500), channels: z.array(z.enum(channels)).min(1).max(3), consent_source: z.string().trim().min(3).max(300) }).safeParse(await request.json());
    if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0].message }, { status: 400 });
    const rows = parsed.data.contacts.map(contact => ({ ...contact, channels: parsed.data.channels, consent_source: parsed.data.consent_source }));
    const { data, error } = await session.supabase.rpc("messaging_import_contacts", { target_list: parsed.data.list_id, rows });
    if (error) throw error;
    return NextResponse.json({ imported: data });
  } catch (error) { return messagingError(error); }
}
