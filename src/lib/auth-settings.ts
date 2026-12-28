import "server-only";

// Only an explicit false disables the authenticator requirement.
export function isAuthenticatorRequired() {
  return process.env.AUTHENTICATOR_REQUIRED !== "false";
}
