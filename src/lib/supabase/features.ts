// App-side opt-in only. The Auth server must also support recovery codes.
export const recoveryCodesEnabled = process.env.NEXT_PUBLIC_MFA_RECOVERY_CODES_ENABLED === "true";
