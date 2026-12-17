export type EventSurveyStage = "during" | "post";

// Lagos is UTC+1. The during survey runs from March 16 to 18 inclusive;
// the post-conference survey opens on March 19.
const duringStart = Date.parse("2027-03-15T23:00:00Z");
const postStart = Date.parse("2027-03-18T23:00:00Z");

export function isEventSurveyOpen(stage: EventSurveyStage, now = Date.now()): boolean {
  return stage === "during" ? now >= duringStart && now < postStart : now >= postStart;
}
