import { redirect } from "next/navigation";

export default function LegacySurveyPage() {
  redirect("/conference/surveys");
}
