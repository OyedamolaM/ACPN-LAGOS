import "server-only";
import { readFile } from "node:fs/promises";
import path from "node:path";
import fontkit from "@pdf-lib/fontkit";
import { PDFDocument, rgb, type PDFFont, type PDFPage } from "pdf-lib";
import { createSupabaseServiceClient } from "@/lib/supabase/admin";

export type DuesReceipt = {
  receipt_number:string; provider_reference:string; paid_at:string; payer_email:string;
  membership_year:number; membership_expires_on:string; zone:string;
  pharmacy_name:string|null; pharmacy_address:string|null; payment_method:string;
  national_amount_kobo:number; state_amount_kobo:number; zonal_amount_kobo:number;
  building_levy_amount_kobo:number; additional_levies_amount_kobo:number; levy_snapshot:{name:string;amount_kobo:number;scope:string}[];
  penalty_amount_kobo:number; total_amount_kobo:number;
};
export type EventReceipt = {
  receipt_number:string; provider_reference:string; paid_at:string; payer_email:string;
  payment_method:string; amount_kobo:number; event_title:string; event_type:string;
  event_starts_at:string; event_ends_at:string;
};
type Member = { first_name:string; middle_names:string; surname:string; pcn_number:string; profile_status:string } | null;
const amount=(kobo:number)=>`NGN ${(kobo/100).toLocaleString("en-NG",{minimumFractionDigits:2,maximumFractionDigits:2})}`;

async function chairmanSignatureBytes(): Promise<Uint8Array> {
  try {
    const storage = createSupabaseServiceClient().storage.from("acpn-admin-assets");
    const { data, error } = await storage.download("chairman/signature");
    if (!error && data) return new Uint8Array(await data.arrayBuffer());
  } catch { /* Keep the existing server environment setting as a fallback. */ }
  const configured = process.env.ACPN_CHAIRMAN_SIGNATURE_BASE64?.trim();
  if (!configured) throw new Error("Chairman's signature is not configured");
  const bytes = Buffer.from(configured.replace(/^data:image\/(png|jpeg);base64,/, ""), "base64");
  return new Uint8Array(bytes);
}

function signatureImageType(image: Uint8Array): "png" | "jpeg" {
  if (image.length > 1_000_000) throw new Error("Invalid signature image");
  if (image[0] === 0x89 && image[1] === 0x50 && image[2] === 0x4e && image[3] === 0x47) return "png";
  if (image[0] === 0xff && image[1] === 0xd8 && image[2] === 0xff) return "jpeg";
  throw new Error("Signature must be a PNG or JPEG image");
}

function wrap(text:string,font:PDFFont,size:number,maxWidth:number):string[]{
  const lines:string[]=[];let current="";
  const clean=text.normalize("NFD").replace(/\s+/g," ").trim();
  const supported=new Set(font.getCharacterSet());
  if(Array.from(clean).some(char=>!supported.has(char.codePointAt(0)!)))throw new Error("Receipt contains characters unavailable in the configured font");
  for(const word of clean.split(" ")){
    const candidate=current?`${current} ${word}`:word;
    if(font.widthOfTextAtSize(candidate,size)<=maxWidth){current=candidate;continue;}
    if(current){lines.push(current);current="";}
    for(const char of Array.from(word)){
      if(current&&font.widthOfTextAtSize(current+char,size)>maxWidth){lines.push(current);current="";}
      current+=char;
    }
  }
  if(current)lines.push(current);
  return lines.length?lines:["-"];
}

function drawWrapped(page:PDFPage,text:string,font:PDFFont,size:number,x:number,y:number,width:number,leading:number,color=rgb(.18,.25,.20)){
  for(const line of wrap(text,font,size,width)){page.drawText(line,{x,y,size,font,color});y-=leading;}
  return y;
}

async function makeReceiptPdf(receipt:DuesReceipt|EventReceipt,member:Member):Promise<Uint8Array>{
  const isEvent="event_title" in receipt;
  const pdf=await PDFDocument.create();pdf.registerFontkit(fontkit);
  const bytes=await readFile(path.join(process.cwd(),"node_modules/next/dist/compiled/@vercel/og/Geist-Regular.ttf"));
  const font=await pdf.embedFont(bytes,{subset:true});
  const green=rgb(.05,.30,.20);const grey=rgb(.39,.45,.41);let page=pdf.addPage([595.28,841.89]);let y=785;
  function nextPage(){
    page=pdf.addPage([595.28,841.89]);y=790;
    page.drawText(`ACPN Lagos - receipt ${receipt.receipt_number} (continued)`,{x:48,y,size:10,font,color:green});y-=32;
  }
  page.drawRectangle({x:0,y:814,width:595.28,height:28,color:green});
  page.drawText("ACPN LAGOS",{x:48,y,size:12,font,color:green});y-=19;
  page.drawText("Association of Community Pharmacists of Nigeria, Lagos State",{x:48,y,size:10,font,color:grey});y-=41;
  page.drawText(isEvent?"Event payment receipt":"Annual dues payment receipt",{x:48,y,size:22,font,color:green});y-=28;
  page.drawText(`Receipt: ${receipt.receipt_number}`,{x:48,y,size:11,font});y-=17;
  y=drawWrapped(page,`Payment reference: ${receipt.provider_reference}`,font,10,48,y,500,15,grey)-6;
  page.drawLine({start:{x:48,y},end:{x:547,y},thickness:.8,color:rgb(.86,.90,.86)});y-=24;
  const name=member?[member.first_name,member.middle_names,member.surname].filter(Boolean).join(" "):"";
  const rows:[string,string][]=[
    ["Member",name||receipt.payer_email],
    ["PCN number",member?.pcn_number||"Not provided"],
    ...(isEvent?[
      ["Event",receipt.event_title] as [string,string],
      ["Event type",receipt.event_type.toUpperCase()] as [string,string],
      ["Event dates",`${new Intl.DateTimeFormat("en-NG",{dateStyle:"long",timeZone:"Africa/Lagos"}).format(new Date(receipt.event_starts_at))} - ${new Intl.DateTimeFormat("en-NG",{dateStyle:"long",timeZone:"Africa/Lagos"}).format(new Date(receipt.event_ends_at))}`] as [string,string],
    ]:[
      ["Pharmacy branch",receipt.pharmacy_name||"Earlier payment - branch not assigned"] as [string,string],
      ...(receipt.pharmacy_address?[["Branch address",receipt.pharmacy_address] as [string,string]]:[]),
      ["Zone",receipt.zone] as [string,string], ["Membership year",String(receipt.membership_year)] as [string,string],
    ]),
    ["Paid on",new Intl.DateTimeFormat("en-NG",{dateStyle:"long",timeZone:"Africa/Lagos"}).format(new Date(receipt.paid_at))],
    ["Payment method",receipt.payment_method.replaceAll("_"," ")],
  ];
  for(const [label,value] of rows){
    const rowHeight=wrap(value,font,10,342).length*15+7;
    if(y-rowHeight<80)nextPage();
    page.drawText(label,{x:48,y,size:10,font,color:grey});y=drawWrapped(page,value,font,10,205,y,342,15)-7;
  }
  if(y<350)nextPage();
  y-=4;page.drawLine({start:{x:48,y},end:{x:547,y},thickness:.8,color:rgb(.86,.90,.86)});y-=23;
  const totals:[string,number][]=isEvent?[["Amount received",receipt.amount_kobo]]:[["National dues",receipt.national_amount_kobo],["Lagos State dues",receipt.state_amount_kobo],["Zonal dues",receipt.zonal_amount_kobo],...[...(receipt.levy_snapshot??[])].map(item=>[item.name,item.amount_kobo] as [string,number]),["Late penalty (50% of Lagos State dues)",receipt.penalty_amount_kobo],["Amount received",receipt.total_amount_kobo]];
  for(const [label,value] of totals){page.drawText(label,{x:48,y,size:11,font,color:label==="Amount received"?green:grey});const valueText=amount(value);page.drawText(valueText,{x:547-font.widthOfTextAtSize(valueText,11),y,size:11,font,color:label==="Amount received"?green:rgb(.18,.25,.20)});y-=21;}
  y-=7;page.drawRectangle({x:48,y:y-45,width:499,height:45,color:rgb(.94,.97,.93)});
  const approval=isEvent?"Event payment received and confirmed.":member?.profile_status==="active"?"Administrative membership approval confirmed. Present this paid dues receipt at the ACPN Lagos Secretariat for PSN clearance.":member?.profile_status==="suspended"?"Membership account suspended. Contact ACPN Lagos for assistance.":member?.profile_status==="rejected"?"Membership application declined. Contact ACPN Lagos for assistance.":"Payment received. Pending Administrative Membership Approval. Present this receipt at the ACPN Lagos Secretariat for PSN clearance after approval.";
  drawWrapped(page,approval,font,10,60,y-18,475,14,green);y-=69;
  if(!isEvent){
    const image=await chairmanSignatureBytes();
    const embedded=signatureImageType(image)==="png"?await pdf.embedPng(image):await pdf.embedJpg(image);const scale=Math.min(150/embedded.width,48/embedded.height);
    page.drawImage(embedded,{x:48,y:y-45,width:embedded.width*scale,height:embedded.height*scale});
  }
  page.drawLine({start:{x:48,y:y-50},end:{x:235,y:y-50},thickness:.7,color:grey});
  page.drawText("Chairman, ACPN Lagos",{x:48,y:y-65,size:9,font,color:grey});
  const footer=isEvent?"Payment receipt only. This document is not a clearance certificate.":"Payment receipt supports PSN clearance. It is not a PSN clearance certificate.";
  for(const receiptPage of pdf.getPages())receiptPage.drawText(footer,{x:48,y:32,size:9,font,color:grey});
  pdf.setTitle(`ACPN Lagos ${isEvent?"event":"dues"} receipt ${receipt.receipt_number}`);
  return pdf.save();
}

export async function makeDuesReceiptPdf(receipt:DuesReceipt,member:Member){return makeReceiptPdf(receipt,member);}
export async function makeEventReceiptPdf(receipt:EventReceipt,member:Member){return makeReceiptPdf(receipt,member);}

export async function makeDuesClearancePdf(receipt:DuesReceipt,member:NonNullable<Member>){
  if(member.profile_status!=="active")throw new Error("Active membership approval is required for clearance");
  const signature=await chairmanSignatureBytes();
  const pdf=await PDFDocument.create();pdf.registerFontkit(fontkit);
  const fontBytes=await readFile(path.join(process.cwd(),"node_modules/next/dist/compiled/@vercel/og/Geist-Regular.ttf"));
  const font=await pdf.embedFont(fontBytes,{subset:true});const green=rgb(.05,.30,.20);const grey=rgb(.39,.45,.41);const page=pdf.addPage([595.28,841.89]);
  page.drawRectangle({x:0,y:814,width:595.28,height:28,color:green});
  page.drawText("ACPN LAGOS",{x:48,y:785,size:12,font,color:green});
  page.drawText("Association of Community Pharmacists of Nigeria, Lagos State",{x:48,y:764,size:10,font,color:grey});
  page.drawText("Annual dues clearance",{x:48,y:710,size:23,font,color:green});
  page.drawText(`Receipt number: ${receipt.receipt_number}`,{x:48,y:674,size:11,font});
  const memberName=[member.first_name,member.middle_names,member.surname].filter(Boolean).join(" ");
  const rows:[[string,string],[string,string],[string,string],[string,string],[string,string]]=[
    ["Member",memberName],["PCN number",member.pcn_number||"Not provided"],["Pharmacy",receipt.pharmacy_name||"Branch not assigned"],
    ["Zone",receipt.zone],["Membership year",String(receipt.membership_year)],
  ];
  let y=625;for(const [label,value] of rows){page.drawText(label,{x:48,y,size:10,font,color:grey});page.drawText(value,{x:205,y,size:11,font});y-=30;}
  y-=8;page.drawLine({start:{x:48,y},end:{x:547,y},thickness:.8,color:rgb(.86,.90,.86)});y-=32;
  const expires=new Intl.DateTimeFormat("en-NG",{dateStyle:"long",timeZone:"Africa/Lagos"}).format(new Date(`${receipt.membership_expires_on}T12:00:00Z`));
  drawWrapped(page,`ACPN Lagos confirms receipt of the annual dues payment recorded under receipt ${receipt.receipt_number}. The member's account has received administrative membership approval. This clearance is valid through ${expires}, subject to current membership status.`,font,12,48,y,499,19);
  const embedded=signatureImageType(signature)==="png"?await pdf.embedPng(signature):await pdf.embedJpg(signature);const scale=Math.min(150/embedded.width,48/embedded.height);
  page.drawImage(embedded,{x:48,y:310,width:embedded.width*scale,height:embedded.height*scale});
  page.drawLine({start:{x:48,y:305},end:{x:235,y:305},thickness:.7,color:grey});page.drawText("Chairman, ACPN Lagos",{x:48,y:290,size:9,font,color:grey});
  page.drawText("Verify this clearance using its receipt number with ACPN Lagos.",{x:48,y:32,size:9,font,color:grey});
  pdf.setTitle(`ACPN Lagos clearance ${receipt.receipt_number}`);return pdf.save();
}
