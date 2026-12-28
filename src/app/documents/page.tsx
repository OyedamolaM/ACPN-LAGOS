import { Site } from "@/components/site-chrome";
import { Documents } from "@/components/public/extras";

export default function Page() {
  return <Site><div className="mx-auto max-w-3xl px-5 py-12"><h1 className="text-3xl font-extrabold">Documents and resources</h1><Documents /></div></Site>;
}
