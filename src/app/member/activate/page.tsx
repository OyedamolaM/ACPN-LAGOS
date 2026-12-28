import { MemberActivationForm } from "@/components/member/member-activation-form";

export default async function MemberActivationPage({ searchParams }: { searchParams: Promise<{ error?: string; identifier?: string; kind?: string }> }) {
  const { error, identifier, kind } = await searchParams;
  return <MemberActivationForm verificationFailed={error === "verification"} initialIdentifier={identifier?.slice(0,254)} initialKind={kind === "pcn" || kind === "email" || kind === "phone" ? kind : undefined}/>;
}
