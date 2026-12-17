import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "ACPN Lagos CEC 2027 | Feedback",
  description: "Share your experience of CEC 2026 and help shape the 2027 conference.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en"><body>{children}</body></html>;
}
