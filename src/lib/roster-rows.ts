export type RosterRecord = { pcn_number: string; full_name: string; email: string; phone: string; zone: string; premise_name: string; source_pcn_number?: string };
function hash(text: string) { let value=2166136261; for(let i=0;i<text.length;i++)value=Math.imul(value^text.charCodeAt(i),16777619);return (value>>>0).toString(36).toUpperCase(); }
function phoneIdentity(value:string){const digits=value.replace(/[+().\s-]/g,'');if(/^0[0-9]{10}$/.test(digits))return '234'+digits.slice(1);if(/^[789][0-9]{9}$/.test(digits))return '234'+digits;return digits;}
export function buildRoster(rows: RosterRecord[]) {
  const records:RosterRecord[]=[];
  const signatures=new Map<string,RosterRecord>();
  const keys=new Set<string>();
  const notes:{index:number;reason:string}[]=[];
  let duplicates=0;
  const keyed=rows.map((input,index)=>{
    const source={pcn_number:input.pcn_number.trim(),full_name:input.full_name.trim(),email:input.email.trim(),phone:input.phone.trim(),zone:input.zone.trim(),premise_name:input.premise_name.trim()};
    const signature=JSON.stringify([source.pcn_number.replace(/\s/g,'').toUpperCase(),source.full_name,source.email.toLowerCase(),phoneIdentity(source.phone),source.zone.toLowerCase(),source.premise_name]);
    const existing=signatures.get(signature);
    if(existing){duplicates++;return {pcn_number:existing.pcn_number,full_name:source.full_name,premise_name:source.premise_name};}
    const base=source.pcn_number.replace(/\s/g,'').toUpperCase()||`NOPCN-${hash(signature)}`;
    let key=base;
    if(keys.has(key)) { key=`${base}#${hash(signature)}`; notes.push({index,reason:'Shared PCN, but other details differ. Kept as a separate member record.'}); }
    for(let suffix=2;keys.has(key);suffix++)key=`${base}#${hash(signature)}-${suffix}`;
    if(!source.pcn_number||!source.full_name)notes.push({index,reason:'Incomplete row imported; missing details left blank.'});
    const record={...source,pcn_number:key,source_pcn_number:source.pcn_number};
    records.push(record);keys.add(key);signatures.set(signature,record);
    return {pcn_number:key,full_name:source.full_name,premise_name:source.premise_name};
  });
  return {records,notes,keyed,duplicates};
}
