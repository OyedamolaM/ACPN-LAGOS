import { Site, Heading, People } from "@/components/site-chrome";
import { executives } from "@/lib/site";
export default function Executives() {
  return <Site><section className="mx-auto max-w-7xl px-5 py-16"><Heading title="Executive committee" /><People list={executives} /></section></Site>;
}
