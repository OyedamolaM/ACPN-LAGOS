export const improvementAreas = [
  "Session content and relevance",
  "Speaker quality",
  "Time management",
  "Venue and accessibility",
  "Registration and communication",
  "Networking opportunities",
  "Refreshments and catering",
  "Technology and audio-visuals",
  "Exhibition experience",
  "Other",
] as const;

export const experienceAreas = [
  "Registration and welcome",
  "Programme and sessions",
  "Speakers and facilitation",
  "Venue and accessibility",
  "Event logistics and timekeeping",
  "Food and refreshments",
  "Exhibition and exhibitors",
  "Networking opportunities",
  "Communication and support",
  "Technology and audio-visuals",
] as const;

export type AreaFeedback = { rating: number | "not_applicable" | null; comment: string };

export type MemberDetails = { full_name: string; email: string; phone: string; premise: string; zone: string };

export function validateMemberDetails(value: Record<string, unknown>): value is Record<string, unknown> & MemberDetails {
  const required = (item: unknown, max: number) => typeof item === "string" && item.trim().length > 0 && item.length <= max;
  return required(value.full_name, 150) && required(value.email, 254) && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(value.email).trim()) &&
    required(value.phone, 30) && /^[+\d\s().-]+$/.test(String(value.phone).trim()) && String(value.phone).replace(/\D/g, "").length >= 7 &&
    required(value.premise, 200) && required(value.zone, 120);
}

export type PreconferenceResponse = {
  full_name: string;
  email: string;
  phone: string;
  premise: string;
  zone: string;
  experience_feedback: Record<string, AreaFeedback>;
  overall_rating: number;
  content_rating: number;
  speaker_rating: number;
  venue_rating: number;
  would_attend_again: string;
  improvement_areas: string[];
  best_part: string;
  improvement_suggestion: string;
  topics_2027: string;
  expectations_2027: string;
};

export function validateResponse(value: unknown): value is PreconferenceResponse {
  if (!value || typeof value !== "object") return false;
  const r = value as Record<string, unknown>;
  const rating = (v: unknown) => Number.isInteger(v) && Number(v) >= 1 && Number(v) <= 5;
  const text = (v: unknown, max: number) => typeof v === "string" && v.length <= max;
  const areaFeedback = r.experience_feedback;
  if (!areaFeedback || typeof areaFeedback !== "object" || Array.isArray(areaFeedback)) return false;
  if (!Object.entries(areaFeedback).every(([area, value]) => {
    if (!experienceAreas.includes(area as (typeof experienceAreas)[number]) || !value || typeof value !== "object" || Array.isArray(value)) return false;
    const item = value as Record<string, unknown>;
    return (item.rating === null || item.rating === "not_applicable" || rating(item.rating)) && text(item.comment, 1000);
  })) return false;
  return validateMemberDetails(r) &&
    rating(r.overall_rating) && rating(r.content_rating) && rating(r.speaker_rating) &&
    rating(r.venue_rating) && ["Yes", "Maybe", "No"].includes(String(r.would_attend_again)) &&
    Array.isArray(r.improvement_areas) && r.improvement_areas.length <= improvementAreas.length &&
    r.improvement_areas.every((v) => improvementAreas.includes(v as (typeof improvementAreas)[number])) &&
    text(r.best_part, 2000) && text(r.improvement_suggestion, 3000) && text(r.topics_2027, 2000) &&
    text(r.expectations_2027, 2000);
}
