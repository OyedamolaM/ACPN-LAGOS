import type { Metadata } from "next";
import { MemberAuthForm } from "@/components/member/member-auth-form";

export const metadata: Metadata = { title: "Create member account | ACPN Lagos" };
export default function MemberRegisterPage() { return <MemberAuthForm mode="register"/>; }
