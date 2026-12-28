import { ExhibitorEventForm } from "@/components/survey/exhibitor-event-form";
import { SurveyUnavailable } from "@/components/survey/survey-unavailable";
import { isEventSurveyOpen } from "@/lib/survey-availability";
export const dynamic = "force-dynamic";
export default function ExhibitorDuringPage(){return isEventSurveyOpen("during") ? <ExhibitorEventForm stage="during"/> : <SurveyUnavailable stage="during"/>;}
