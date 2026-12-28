import { Site } from "@/components/site-chrome";
import { photo } from "@/lib/site";
export default function About() {
  return <Site><article className="mx-auto max-w-4xl px-5 py-16"><h1 className="text-4xl font-extrabold">About ACPN Lagos</h1><img src={photo("0354")} alt="" className="mt-8 w-full rounded-2xl" /><p className="mt-8 leading-7">The Association of Community Pharmacists of Nigeria, Lagos State, represents pharmacists serving people and communities through pharmacy practice. We work to strengthen the profession, encourage continuing education and support public health.</p></article></Site>;
}
