import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "ACPN Lagos | Member & Conference Portal",
  description: "The digital home for ACPN Lagos members, chapter services and the Continuing Education Conference.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en"><body>{children}</body></html>;
}
