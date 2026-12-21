import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "CEC Feedback Survey | ACPN Lagos",
  description: "Share your experience of CEC 2026 and help shape the ACPN Lagos CEC 2027 conference.",
};

export default function ConferenceSurveysLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return children;
}
