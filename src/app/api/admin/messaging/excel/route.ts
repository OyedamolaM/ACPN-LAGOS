import { NextResponse } from "next/server";
import { parseMemberWorkbook } from "@/lib/messaging/excel";
import { getAdminSession } from "@/lib/auth";

export const runtime = "nodejs";
export async function POST(request: Request) {
  if (!await getAdminSession()) return NextResponse.json({ error: "Admin sign-in required." }, { status: 401 });
  try {
    const form = await request.formData();
    const file = form.get("file");
    if (!(file instanceof File) || !file.name.toLowerCase().endsWith(".xlsx") || file.size > 2_000_000) return NextResponse.json({ error: "Upload an Excel .xlsx file under 2 MB. Save older .xls files as .xlsx first." }, { status: 400 });
    const result = await parseMemberWorkbook(Buffer.from(await file.arrayBuffer()));
    return NextResponse.json(result, { headers: { "Cache-Control": "private, no-store" } });
  } catch {
    return NextResponse.json({ error: "Could not read this workbook. Upload an unencrypted .xlsx file with members on its first sheet." }, { status: 400 });
  }
}
