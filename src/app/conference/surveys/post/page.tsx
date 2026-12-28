import { EventFeedbackForm } from "@/components/survey/event-feedback-form";
import { SurveyUnavailable } from "@/components/survey/survey-unavailable";
import { isEventSurveyOpen } from "@/lib/survey-availability";
export const dynamic = "force-dynamic";
export default function PostSurveyPage(){return isEventSurveyOpen("post") ? <EventFeedbackForm stage="post"/> : <SurveyUnavailable stage="post"/>;}
