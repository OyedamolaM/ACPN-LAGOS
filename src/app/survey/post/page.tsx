import { redirect } from "next/navigation";

export default function LegacyPostSurveyPage() {
  redirect("/conference/surveys/post");
}
