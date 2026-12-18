import { z } from "zod";

export const emailSettingsSchema = z.object({
  daily_limit: z.number().int().min(10).max(10000),
  maximum_limit: z.number().int().min(10).max(10000),
  warmup_enabled: z.boolean(),
  growth_percent: z.number().int().min(1).max(100),
  minimum_sample: z.number().int().min(10).max(1000),
  bounce_percent: z.number().min(0.1).max(10),
  complaint_percent: z.number().min(0.01).max(1),
  batch_size: z.number().int().min(10).max(500).default(100),
  review_minutes: z.number().int().min(1).max(60).default(5),
}).refine(value => value.daily_limit <= value.maximum_limit, "Daily allowance must not exceed the maximum allowance.");

export const emailActionSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("settings"), options: emailSettingsSchema }),
  z.object({ action: z.enum(["pause", "resume"]), note: z.string().trim().min(10).max(500) }),
]);
export type EmailSettings = z.infer<typeof emailSettingsSchema>;
export type EmailStatus = {
  settings: EmailSettings & { paused: boolean; pause_reason: string | null; monitoring_since: string };
  day: string; allowance: number; used: number; remaining: number; sent_today: number; queued: number; next_reset: string;
  metrics: { submitted: number; delivered: number; bounced: number; rejected: number; complaints: number; reported: number; bounce_rate: number; complaint_rate: number; failure_rate: number; missing_old_reports: number };
  batch: { id: string; size: number; used: number; submitted: number; delivered: number; bounced: number; rejected: number; complaints: number; in_flight: number; review_after: string } | null;
};
