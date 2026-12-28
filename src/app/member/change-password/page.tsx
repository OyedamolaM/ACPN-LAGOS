import { Suspense } from "react";
import FirstLoginPasswordForm from "./first-login-password-form";

export default function FirstLoginPasswordPage() {
  return <Suspense fallback={<main className="grid min-h-screen place-items-center bg-[#f7f8f4] px-4"><p className="text-sm text-[#68756e]">Loading password form…</p></main>}><FirstLoginPasswordForm /></Suspense>;
}
