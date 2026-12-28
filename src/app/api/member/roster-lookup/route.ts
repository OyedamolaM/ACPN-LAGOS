import { NextResponse } from "next/server";

// Roster details are no longer disclosed before mailbox ownership is verified.
export async function POST() {
  return NextResponse.json({ error: "Use account activation to verify the email attached to your PCN.", next: "/member/activate" }, { status: 410, headers: { "Cache-Control": "private, no-store" } });
}
