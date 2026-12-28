import { AdminLoginForm } from "@/components/admin/login-form";
import { isAuthenticatorRequired } from "@/lib/auth-settings";

export const dynamic = "force-dynamic";
export default async function AdminLoginPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams;
  const initialError = error === "session" ? "Your admin session is missing or has expired. Sign in again."
    : error === "role" ? "This account does not have the reporting role required for that page." : "";
  return <AdminLoginForm authenticatorRequired={isAuthenticatorRequired()} initialError={initialError}/>;
}
