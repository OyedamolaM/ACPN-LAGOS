import { Site } from "@/components/site-chrome";
import { HallBooking } from "@/components/public/extras";

export default function Page() {
  return <Site><div className="mx-auto max-w-3xl px-5 py-12"><h1 className="text-3xl font-extrabold">Book a hall</h1><HallBooking /></div></Site>;
}
