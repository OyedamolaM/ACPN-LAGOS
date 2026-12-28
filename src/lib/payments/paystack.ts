import "server-only";

export function getPaystackSecret() {
  const secret = process.env.PAYSTACK_SECRET_KEY;
  if (!secret) throw new Error("PAYSTACK_NOT_CONFIGURED");
  return secret;
}

export async function initializePaystackTransaction(input: { email: string; amount: number; reference: string; callbackUrl: string; paymentId: string; split?: object }) {
  const response = await fetch("https://api.paystack.co/transaction/initialize", {
    method: "POST",
    cache: "no-store",
    headers: { Authorization: `Bearer ${getPaystackSecret()}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      email: input.email,
      amount: input.amount,
      currency: "NGN",
      reference: input.reference,
      split: input.split,
      callback_url: input.callbackUrl,
      metadata: { payment_id: input.paymentId, dues_payment_id: input.paymentId, source: "acpn_lagos_member_portal" },
    }),
  });
  const result = await response.json() as { status?: boolean; message?: string; data?: { authorization_url?: string; reference?: string } };
  if (!response.ok || !result.status || !result.data?.authorization_url || result.data.reference !== input.reference) {
    throw new Error("PAYSTACK_INITIALIZATION_FAILED");
  }
  return result.data.authorization_url;
}

export async function verifyPaystackTransaction(reference: string) {
  const response = await fetch(`https://api.paystack.co/transaction/verify/${encodeURIComponent(reference)}`, {
    cache: "no-store",
    headers: { Authorization: `Bearer ${getPaystackSecret()}` },
  });
  const result = await response.json() as { status?: boolean; data?: { status?: string; reference?: string; amount?: number; currency?: string; id?: string | number } };
  if (!response.ok || !result.status || !result.data) throw new Error("PAYSTACK_VERIFICATION_FAILED");
  return result.data;
}
