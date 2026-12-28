export function memberProfileError(cause: unknown) {
  const failure = cause && typeof cause === "object" ? cause as { message?: unknown; code?: unknown } : {};
  const message = typeof failure.message === "string" ? failure.message : "";
  const code = typeof failure.code === "string" ? failure.code : "";
  if (message.includes("member_profiles_member_class_check")) return "The database does not support Regular membership yet. Ask an administrator to apply migration 20270324000002_member_profile_regular_class.sql, then submit again.";
  if (message.includes("practice_role") && code === "23514") return "The database needs the member practice roles migration (20270306000000_member_practice_roles.sql) before this professional role can be saved.";
  if (message.includes("graduation_year") && (code === "23514" || code === "22003")) return "Enter a graduation year between 1950 and 2100.";
  if (message.includes("current status")) return "Your profile cannot be submitted in its current review status. Return to Member home to check its status before making another submission.";
  if (message.includes("Confirm your account email")) return "Confirm your account email before submitting your member profile.";
  if (message.includes("Member profile not found")) return "Your member profile could not be found. Return to Member home to set up your membership.";
  if (message.startsWith("Complete your name")) return message;
  if (code === "42501") return "Your account does not have permission to save these profile details. Sign in again and contact an administrator if this continues.";
  if (code === "PGRST301" || code === "PGRST303" || message.includes("JWT expired")) return "Your sign-in session has expired. Sign in again before submitting your profile.";
  if (code === "23505") return "A record with these details already exists. Contact an administrator to check your membership record.";
  if (code.startsWith("PGRST2") || message.includes("schema cache") || message.includes("does not exist")) return "The member profile database setup is incomplete. Ask an administrator to apply the pending member profile migrations.";
  if (message.includes("Failed to fetch") || message.includes("NetworkError")) return "The connection was interrupted. Your entries are still here; check your connection and try again.";
  return `We couldn't submit your profile. Your entries are still here. Contact an administrator${code ? ` with error code ${code}` : " if this continues"}.`;
}
