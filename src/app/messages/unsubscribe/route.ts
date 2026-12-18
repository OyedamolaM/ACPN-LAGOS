import { NextResponse } from "next/server";
import { z } from "zod";
import { messagingDatabase } from "@/lib/messaging/server";

function page(content: string, status = 200) {
  return new NextResponse(`<!doctype html><html lang="en"><head><meta name="viewport" content="width=device-width, initial-scale=1"><title>ACPN Lagos message preferences</title></head><body style="font-family:Arial;background:#f7f8f4;padding:32px"><main style="max-width:480px;margin:48px auto;background:white;padding:32px;border-radius:24px"><h1>ACPN Lagos messages</h1>${content}</main></body></html>`, { status, headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store", "Referrer-Policy": "no-referrer", "X-Robots-Tag": "noindex" } });
}
export async function GET(request: Request) {
  const token = z.uuid().safeParse(new URL(request.url).searchParams.get("token"));
  if (!token.success) return page("<p>This preference link is invalid.</p>", 400);
  // GET only confirms intent: email scanners must not unsubscribe recipients.
  return page(`<p>Stop conference publicity messages to your imported contact details?</p><form method="post"><input type="hidden" name="token" value="${token.data}"><button style="background:#126b4a;color:white;padding:14px;border:0;border-radius:24px" type="submit">Unsubscribe</button></form>`);
}
export async function POST(request: Request) {
  try {
    const token = z.uuid().safeParse((await request.formData()).get("token"));
    if (!token.success) return page("<p>This preference link is invalid.</p>", 400);
    const { data, error } = await messagingDatabase().rpc("messaging_unsubscribe", { token: token.data });
    if (error) throw error;
    return data ? page("<p>You have been unsubscribed from conference publicity messages.</p>") : page("<p>This preference link is invalid.</p>", 400);
  } catch { return page("<p>We could not update your preferences. Please try again.</p>", 503); }
}
