import Image from "next/image";

export function AcpnLogo() {
  return <Image src="/acpn-logo.jpg" alt="Association of Community Pharmacists of Nigeria logo" width={64} height={64} className="h-16 w-16 shrink-0 rounded-lg bg-white object-contain"/>;
}
