import { z } from "zod";

export const channels = ["email", "sms", "whatsapp"] as const;
export type Channel = typeof channels[number];
export function normalizePhone(value: string) {
  let digits = value.replace(/\D/g, "");
  if (digits.startsWith("00")) digits = digits.slice(2);
  if (/^0\d{10}$/.test(digits)) digits = `234${digits.slice(1)}`;
  if (/^[789]\d{9}$/.test(digits)) digits = `234${digits}`; // Excel may drop the leading zero.
  return digits;
}
export const contactSchema = z.object({
  full_name: z.string().trim().min(1).max(150),
  email: z.union([z.email().max(254), z.literal("")]).transform(value => value.toLowerCase()),
  phone: z.string().trim().regex(/^[+0-9 ().-]*$/, "Invalid phone number").transform(normalizePhone).refine(value => !value || /^[1-9]\d{6,14}$/.test(value), "Invalid phone number"),
  zone: z.string().trim().max(120).default(""),
}).refine(value => Boolean(value.email || value.phone), "Email or phone is required");
export type ImportedContact = z.output<typeof contactSchema>;
export const campaignSchema = z.object({
  title: z.string().trim().min(1).max(180),
  contact_list_id: z.uuid(),
  subject: z.string().trim().max(180).default(""),
  body: z.string().trim().min(1).max(3000),
  email_banner_url: z.union([z.literal(""), z.url({ protocol: /^https$/ }).max(2000)]).default(""),
  email_cta_label: z.string().trim().max(60).default(""),
  email_cta_url: z.union([z.literal(""), z.url({ protocol: /^https$/ }).max(2000)]).default(""),
  channels: z.array(z.enum(channels)).min(1).max(3).transform(value => [...new Set(value)]),
  zone: z.string().trim().max(120).default(""),
  scheduled_at: z.iso.datetime({ offset: true }),
  whatsapp_template_name: z.string().trim().max(200).default(""),
  whatsapp_template_language: z.string().trim().max(20).default("en_US"),
  whatsapp_variables: z.record(z.string().max(60), z.string().max(600)).default({}),
}).superRefine((value, context) => {
  if (value.channels.includes("email") && !value.subject) context.addIssue({ code: "custom", path: ["subject"], message: "Email subject is required" });
  if (value.channels.includes("email") && Boolean(value.email_cta_label) !== Boolean(value.email_cta_url)) context.addIssue({ code: "custom", path: ["email_cta_url"], message: "Add both a button label and HTTPS destination, or leave both blank." });
  if (value.channels.includes("whatsapp") && !value.whatsapp_template_name) context.addIssue({ code: "custom", path: ["whatsapp_template_name"], message: "Approved WhatsApp template name is required" });
  if (value.channels.includes("whatsapp") && !/^[a-z]{2,3}(?:_[A-Z]{2,3})?$/.test(value.whatsapp_template_language)) context.addIssue({ code: "custom", path: ["whatsapp_template_language"], message: "Use the template language code from WhatsApp Manager, such as en_US." });
  if (value.channels.includes("whatsapp") && !Object.values(value.whatsapp_variables).some(text => text.includes("{unsubscribe_url}"))) context.addIssue({ code: "custom", path: ["whatsapp_variables"], message: "Include {unsubscribe_url} in a WhatsApp template variable so members can opt out." });
});
export function personalize(value: string, contact: { full_name: string; zone: string }) {
  return value.replaceAll("{name}", contact.full_name).replaceAll("{zone}", contact.zone);
}
