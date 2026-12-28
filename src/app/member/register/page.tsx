import { MemberActivationForm } from "@/components/member/member-activation-form";

export default async function MemberRegisterPage({ searchParams }: { searchParams: Promise<{ identifier?: string; kind?: string }> }) {
  const { identifier, kind } = await searchParams;
  return <MemberActivationForm initialIdentifier={identifier?.slice(0,254)} initialKind={kind === "pcn" || kind === "email" || kind === "phone" ? kind : undefined}/>;
}
