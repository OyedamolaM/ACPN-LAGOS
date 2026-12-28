import { EventFeedbackForm } from "@/components/survey/event-feedback-form";
import { SurveyUnavailable } from "@/components/survey/survey-unavailable";
import { isEventSurveyOpen } from "@/lib/survey-availability";
export const dynamic = "force-dynamic";
export default function DuringSurveyPage(){return isEventSurveyOpen("during") ? <EventFeedbackForm stage="during"/> : <SurveyUnavailable stage="during"/>;}
