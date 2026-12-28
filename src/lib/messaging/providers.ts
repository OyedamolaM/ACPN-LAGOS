import "server-only";
import { personalize, type Channel } from "./shared";
import { siteUrl } from "./server";

export type SendItem = { id: string; channel: Channel; destination: string; full_name: string; zone: string };
export type CampaignContent = { subject: string; body: string; email_banner_url?: string; email_cta_label?: string; email_cta_url?: string; whatsapp_template_name: string; whatsapp_template_language: string; whatsapp_variables: Record<string, string> };
export class SendFailure extends Error {
  constructor(message: string, public disposition: "failed" | "pending" | "review") { super(message); }
}
function escapeHtml(value: string) {
  return value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");
}
function termiiUrl(path: string) {
  const base = new URL(process.env.TERMII_BASE_URL!);
  if (base.protocol !== "https:" || !base.hostname.endsWith(".termii.com")) throw new SendFailure("Set the HTTPS Termii base URL from your dashboard.", "failed");
  return new URL(path, base.origin).href;
}
export async function termiiWalletBalance(): Promise<{ balance: number; currency: string }> {
  if (!process.env.TERMII_API_KEY || !process.env.TERMII_BASE_URL) throw new Error("Termii is not configured.");
  const url = new URL(termiiUrl("/api/get-balance"));
  url.searchParams.set("api_key", process.env.TERMII_API_KEY);
  const response = await fetch(url, { signal: AbortSignal.timeout(8000), redirect: "error" });
  if (!response.ok) throw new Error("Termii balance request failed.");
  const data = await response.json() as { balance?: unknown; currency?: unknown };
  const balance = Number(data.balance);
  if (!Number.isFinite(balance) || typeof data.currency !== "string") throw new Error("Termii returned an invalid balance.");
  return { balance, currency: data.currency };
}
export async function sendMessage(item: SendItem, campaign: CampaignContent, token: string) {
  const unsubscribe = `${siteUrl()}/messages/unsubscribe?token=${token}`;
  const body = personalize(campaign.body, item);
  let url: string;
  let headers: Record<string, string> = { "Content-Type": "application/json", accept: "application/json" };
  let payload: object;
  if (item.channel === "email") {
    url = "https://api.brevo.com/v3/smtp/email";
    headers = { ...headers, "api-key": process.env.BREVO_API_KEY! };
    const paragraphs = body.split(/\n\s*\n/).map(line => `<p style="margin:0 0 18px">${escapeHtml(line).replaceAll("\n", "<br>")}</p>`).join("");
    const banner = campaign.email_banner_url && /^https:\/\//i.test(campaign.email_banner_url)
      ? `<img src="${escapeHtml(campaign.email_banner_url)}" alt="ACPN Lagos campaign" width="600" style="display:block;width:100%;max-width:600px;height:auto;border:0">` : "";
    const cta = campaign.email_cta_label && campaign.email_cta_url && /^https:\/\//i.test(campaign.email_cta_url)
      ? `<p style="margin:28px 0"><a href="${escapeHtml(campaign.email_cta_url)}" style="display:inline-block;background:#126b4a;color:#fff;text-decoration:none;font-weight:bold;padding:14px 24px;border-radius:6px">${escapeHtml(personalize(campaign.email_cta_label, item))}</a></p>` : "";
    const followupPhone = process.env.EMAIL_FOLLOWUP_PHONE?.trim() || "";
    const phoneDigits = followupPhone.replace(/[^+\d]/g, "");
    const signaturePhoneHtml = phoneDigits ? `<br><a href="tel:${escapeHtml(phoneDigits)}" style="color:#126b4a;text-decoration:none">${escapeHtml(followupPhone)}</a>` : "";
    const signaturePhoneText = phoneDigits ? `\n${followupPhone}` : "";
    payload = {
      sender: { name: process.env.EMAIL_FROM_NAME || "ACPN Lagos", email: process.env.EMAIL_FROM },
      replyTo: { email: process.env.EMAIL_REPLY_TO || process.env.EMAIL_FROM! },
      to: [{ email: item.destination, name: item.full_name }],
      subject: personalize(campaign.subject, item),
      htmlContent: `<div style="margin:0;background:#f4f7f4;padding:24px 12px;font-family:Arial,Helvetica,sans-serif;color:#26332d"><div style="max-width:600px;margin:0 auto;background:#fff;border:1px solid #e3e9e4"><div style="padding:18px 24px;background:#126b4a;color:#fff;font-size:18px;font-weight:bold">ACPN Lagos</div>${banner}<div style="padding:28px 30px;line-height:1.7;font-size:16px">${paragraphs}${cta}<p style="margin:24px 0 0">Regards,<br><strong>ACPN Lagos</strong>${signaturePhoneHtml}</p></div><div style="padding:18px 24px;background:#f7f8f4;color:#68756e;font-size:12px;line-height:1.5">You are receiving this message because ACPN Lagos has your contact details for member and conference communications.<br><a style="color:#126b4a" href="${escapeHtml(unsubscribe)}">Unsubscribe from ACPN conference publicity</a></div></div></div>`,
      textContent: `${body}${campaign.email_cta_label && campaign.email_cta_url ? `\n\n${personalize(campaign.email_cta_label, item)}: ${campaign.email_cta_url}` : ""}\n\nRegards,\nACPN Lagos${signaturePhoneText}\n\nUnsubscribe: ${unsubscribe}`,
      headers: { idempotencyKey: item.id, "X-Mailin-custom": item.id },
      tags: ["acpn-conference-publicity"],
    };
  } else if (item.channel === "sms") {
    url = termiiUrl("/api/sms/send");
    if (body.length > 1600) throw new SendFailure("SMS exceeds Termii's 1,600-character limit.", "failed");
    payload = { api_key: process.env.TERMII_API_KEY, to: item.destination, from: process.env.TERMII_SENDER_ID, sms: body, type: "plain", channel: "generic" };
  } else {
    const graphVersion = process.env.META_WHATSAPP_GRAPH_VERSION || "v24.0";
    if (!/^v\d+\.\d+$/.test(graphVersion)) throw new SendFailure("Set a valid Meta Graph API version, such as v24.0.", "failed");
    url = `https://graph.facebook.com/${graphVersion}/${encodeURIComponent(process.env.META_WHATSAPP_PHONE_NUMBER_ID!)}/messages`;
    headers = { ...headers, Authorization: `Bearer ${process.env.META_WHATSAPP_ACCESS_TOKEN!}` };
    const variables = Object.entries(campaign.whatsapp_variables).map(([key, value]) => [key, personalize(value, item).replaceAll("{unsubscribe_url}", unsubscribe)] as const);
    payload = {
      messaging_product: "whatsapp", recipient_type: "individual", to: item.destination,
      type: "template", template: {
        name: campaign.whatsapp_template_name,
        language: { code: campaign.whatsapp_template_language },
        components: variables.length ? [{ type: "body", parameters: variables.map(([, text]) => ({ type: "text", text })) }] : [],
      },
    };
  }
  let response: Response;
  try {
    response = await fetch(url, { method: "POST", headers, body: JSON.stringify(payload), signal: AbortSignal.timeout(12000), redirect: "error" });
  } catch { throw new SendFailure("Provider response uncertain. Check provider logs before resending.", "review"); }
  if (response.status === 429) throw new SendFailure("Provider rate limit; retrying later.", "pending");
  if (response.status >= 500) throw new SendFailure("Provider response uncertain. Check provider logs before resending.", "review");
  if (!response.ok) throw new SendFailure(`Provider rejected the request (HTTP ${response.status}). Check sender approval, account credits and credentials.`, "failed");
  const data = await response.json().catch(() => null);
  if (item.channel === "sms" && data?.code !== "ok") throw new SendFailure("Termii did not accept the SMS. Check the account dashboard.", "failed");
  const id = item.channel === "email" ? data?.messageId : item.channel === "sms" ? data?.message_id_str || data?.message_id : data?.messages?.[0]?.id;
  if (!id) throw new SendFailure("Provider response has no tracking ID. Check provider logs before resending.", "review");
  return String(id);
}

export async function termiiDelivery(id: string): Promise<"delivered" | "failed" | null> {
  const url = new URL(termiiUrl("/api/sms/inbox"));
  url.searchParams.set("api_key", process.env.TERMII_API_KEY!);
  url.searchParams.set("message_id", id);
  const response = await fetch(url, { signal: AbortSignal.timeout(5000), cache: "no-store", redirect: "error" });
  if (!response.ok) return null;
  const reports = await response.json();
  const report = Array.isArray(reports) ? reports.find(row => String(row.message_id) === id) : null;
  const status = String(report?.status ?? "").toLowerCase().replace(/[\s_-]/g, "");
  if (status === "delivered") return "delivered";
  return ["failed", "messagefailed", "rejected", "undelivered", "expired", "dndactive", "dndactiveonphonenumber"].includes(status) ? "failed" : null;
}
