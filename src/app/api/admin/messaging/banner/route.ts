import { NextResponse } from "next/server";
import { randomUUID } from "node:crypto";
import { getAdminSession } from "@/lib/auth";
import { messagingError } from "@/lib/messaging/server";

export const runtime = "nodejs";

const allowedTypes: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

export async function POST(request: Request) {
  try {
    const session = await getAdminSession();
    if (!session) return NextResponse.json({ error: "Admin sign-in required." }, { status: 401 });
    const form = await request.formData();
    const file = form.get("file");
    if (!(file instanceof File)) return NextResponse.json({ error: "Choose a banner image to upload." }, { status: 400 });
    const extension = allowedTypes[file.type];
    if (!extension) return NextResponse.json({ error: "Use a JPG, PNG or WebP image." }, { status: 400 });
    if (file.size <= 0 || file.size > 3 * 1024 * 1024) return NextResponse.json({ error: "Banner images must be 3 MB or smaller." }, { status: 400 });

    const path = `${randomUUID()}.${extension}`;
    const { error } = await session.supabase.storage.from("campaign-banners").upload(path, file, {
      contentType: file.type,
      cacheControl: "31536000",
      upsert: false,
    });
    if (error) throw error;
    const { data } = session.supabase.storage.from("campaign-banners").getPublicUrl(path);
    return NextResponse.json({ url: data.publicUrl }, { status: 201, headers: { "Cache-Control": "private, no-store" } });
  } catch (error) { return messagingError(error); }
}
