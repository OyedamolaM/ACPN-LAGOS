import Link from "next/link";

type Item={pharmacy_name:string;zone:string;due_amount_kobo:number;state_dues_kobo:number;penalty_kobo:number;payment_status:string;due_date:string;membership_expires_on:string};
type Summary={membership_year:number;configured_branch_count:number;due_date:string;as_of:string;items:Item[];total_due_kobo:number;legacy_payment_needs_reconciliation:boolean;current_year_paid_branch_count:number};
const money=(kobo:number)=>new Intl.NumberFormat("en-NG",{style:"currency",currency:"NGN",maximumFractionDigits:2}).format(kobo/100);
const date=(value:string)=>new Intl.DateTimeFormat("en-NG",{day:"numeric",month:"long",year:"numeric",timeZone:"Africa/Lagos"}).format(new Date(`${value.slice(0,10)}T12:00:00Z`));

export function SuspensionDuesPanel({summary,error}:{summary:Summary|null;error:boolean}){
  return <section className="mt-4 rounded-2xl border border-[#f0d1c7] bg-white p-5 sm:p-6"><p className="text-xs font-bold uppercase tracking-wide text-[#a33e2a]">Manual suspension · restoration requires ACPN review</p><h2 className="mt-2 text-lg font-extrabold">Outstanding dues and next steps</h2>
    {error?<p className="mt-2 text-sm leading-6 text-[#68756e]">We could not load your dues summary. Open dues to review your branch payments, or contact the ACPN Lagos Secretariat for help.</p>:summary&&<>
      <p className="mt-2 text-sm leading-6 text-[#68756e]">Current membership year: {summary.membership_year}. Renewal deadline: {date(summary.due_date)}.</p>
      {summary.configured_branch_count===0?<p className="mt-3 rounded-xl bg-[#fff7e9] p-3 text-sm leading-6 text-[#76582a]">No active dues rate is configured for your current pharmacy branches. Contact the Secretariat to confirm your balance.</p>:summary.items.length? <><div className="mt-3 divide-y divide-[#eef0ec]">{summary.items.map((item,index)=><div key={`${item.pharmacy_name}-${index}`} className="flex flex-wrap justify-between gap-3 py-3 text-sm"><div><strong>{item.pharmacy_name}</strong><p className="text-xs text-[#68756e]">{item.zone}{item.payment_status?` · ${item.payment_status.replaceAll("_"," ")} payment awaiting confirmation`:""}</p>{item.penalty_kobo>0&&<p className="mt-1 text-xs text-[#9f422e]">Includes {money(item.penalty_kobo)} late penalty (50% of Lagos State dues).</p>}</div><strong>{money(item.due_amount_kobo)}</strong></div>)}</div><p className="mt-3 flex justify-between border-t border-[#e4e9e1] pt-3 text-base font-extrabold"><span>Total due</span><span>{money(summary.total_due_kobo)}</span></p></>:<p className="mt-3 rounded-xl bg-[#f7f8f4] p-3 text-sm leading-6 text-[#53645a]">No unpaid branch dues were found for this membership year. Your suspension may relate to another administrative matter; contact the Secretariat using the administrator note above.</p>}
      {summary.legacy_payment_needs_reconciliation&&<p className="mt-3 rounded-xl bg-[#fff7e9] p-3 text-sm leading-6 text-[#76582a]">An earlier payment is not linked to a pharmacy branch. ACPN Lagos must reconcile it before the balance can be confirmed.</p>}
    </>}
    <p className="mt-3 text-sm leading-6 text-[#53645a]">To request restoration, settle any confirmed balance (or ask ACPN to reconcile a payment), then contact the Secretariat and provide your receipt number. An administrator reviews the case and restores access manually; paying dues does not automatically remove a suspension.</p>
    <Link href="/member/dues" className="mt-4 inline-flex rounded-full bg-[#126b4a] px-4 py-2.5 text-sm font-bold text-white">Review dues and payments</Link>
  </section>;
}
