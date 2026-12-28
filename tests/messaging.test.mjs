import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";
import { normalizePhone, contactSchema, campaignSchema, personalize } from "../src/lib/messaging/shared.ts";
import { parseMemberWorkbook } from "../src/lib/messaging/excel.ts";
import { emailActionSchema } from "../src/lib/messaging/email-controls.ts";

async function emailDatabase(t) {
  const db = new PGlite(); t.after(() => db.close());
  await db.exec(`
    create role anon; create role authenticated; create role service_role bypassrls;
    create schema auth; create table auth.users(id uuid primary key);
    insert into auth.users values ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa');
    create function auth.uid() returns uuid language sql stable as $$ select 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'::uuid $$;
    create function public.is_admin() returns boolean language sql stable as $$ select current_setting('test.admin',true)='true' $$;
    grant usage on schema public,auth to anon,authenticated,service_role;
    set test.admin='true';
  `);
  for (const migration of ["20270207000000_member_campaigns.sql", "20270208000000_email_sending_controls.sql", "20270209000000_email_batch_checkpoints.sql", "20270211000000_meta_whatsapp_campaigns.sql", "20270212000000_meta_inbound_webhook.sql"]) {
    await db.exec(await readFile(new URL(`../supabase/migrations/${migration}`, import.meta.url), "utf8"));
  }
  return db;
}

test("email controls validate limits and require an explicit review note", () => {
  const options = { daily_limit: 100, maximum_limit: 2000, warmup_enabled: true, growth_percent: 25, minimum_sample: 20, bounce_percent: 2, complaint_percent: 0.1 };
  assert.equal(emailActionSchema.safeParse({ action: "settings", options }).success, true);
  assert.equal(emailActionSchema.safeParse({ action: "settings", options: { ...options, maximum_limit: 50 } }).success, false);
  assert.equal(emailActionSchema.safeParse({ action: "resume", note: "okay" }).success, false);
  assert.equal(emailActionSchema.safeParse({ action: "resume", note: "Reviewed provider reports and corrected the list." }).success, true);
});

test("email quotas span campaigns, pause on confirmed reports, preserve pending work and leave SMS available", async t => {
  const db = await emailDatabase(t);
  await db.exec("set role authenticated");
  const options = { daily_limit: 10, maximum_limit: 40, warmup_enabled: true, growth_percent: 50, minimum_sample: 10, bounce_percent: 2, complaint_percent: 0.1 };
  await db.query("select messaging_update_email_controls('settings',$1::jsonb)", [JSON.stringify(options)]);
  const contacts = Array.from({ length: 14 }, (_, i) => ({ full_name: `Member ${i}`, email: `member${i}@example.com`, phone: i === 0 ? "2348012345678" : "", zone: "Ikeja", channels: i === 0 ? ["email", "sms"] : ["email"], consent_source: "Member preferences" }));
  await db.query("select messaging_import_contacts($1::jsonb)", [JSON.stringify(contacts)]);
  const campaign = (await db.query("insert into messaging_campaigns(title,subject,body,channels,scheduled_at) values('Launch','CEC','Hello',array['email','sms'],now()) returning id")).rows[0].id;
  await db.query("select messaging_launch_campaign($1,15)", [campaign]);
  const another = (await db.query("insert into messaging_campaigns(title,subject,body,channels,scheduled_at) values('Reminder','CEC','Hello',array['email'],now()) returning id")).rows[0].id;
  await db.query("select messaging_launch_campaign($1,14)", [another]);
  await assert.rejects(db.query("select messaging_email_refresh()"), /permission denied/);
  await assert.rejects(db.query("update messaging_email_controls set paused=false"), /permission denied/);
  await db.exec("set role service_role");
  const sent = [];
  for (let n = 0; n < 40; n++) {
    const item = (await db.query("select * from messaging_claim_one()")).rows[0];
    if (!item) break;
    sent.push(item);
    await db.query("update messaging_outbox set status='accepted',provider_id=$2,email_submitted_at=case when channel='email' then now() end where id=$1", [item.id, `provider-${n}`]);
  }
  assert.equal(sent.filter(row => row.channel === "email").length, 10);
  assert.equal(sent.filter(row => row.channel === "sms").length, 1);
  assert.equal((await db.query("select used from messaging_email_days")).rows[0].used, 10);
  assert.equal((await db.query("select count(*)::integer as n from messaging_outbox where status='pending' and channel='email'")).rows[0].n, 18);
  assert.equal((await db.query("select paused from messaging_email_controls")).rows[0].paused, false, "accepted without delivery is not itself a bounce");
  const bounced = sent.find(row => row.channel === "email");
  for (let n = 0; n < 2; n++) await db.query("select messaging_record_email_event($1,$2,'hard_bounce',null)", [bounced.id, bounced.destination]);
  assert.equal((await db.query("select paused from messaging_email_controls")).rows[0].paused, true);
  assert.equal((await db.query("select (messaging_email_metrics(now()-interval '1 day')->>'bounced')::integer as n")).rows[0].n, 1, "duplicate webhooks count only once");
  await db.exec("set role authenticated");
  const sms = (await db.query("insert into messaging_campaigns(title,body,channels,scheduled_at) values('SMS continues','Hello',array['sms'],now()) returning id")).rows[0].id;
  await db.query("select messaging_launch_campaign($1,1)", [sms]);
  await db.exec("set role service_role");
  assert.equal((await db.query("select * from messaging_claim_one()")).rows[0].channel, "sms");
  await db.exec("set role authenticated");
  await db.query("select messaging_update_email_controls('resume','{}','Reviewed provider reports and cleaned the list.')");
  const status = (await db.query("select messaging_email_status() as s")).rows[0].s;
  assert.equal(status.settings.paused, false);
  assert.equal(status.used, 10);
  assert.equal(status.remaining, 0, "manual resume cannot reset the daily budget");
  assert.equal((await db.query("select count(*)::integer as n from messaging_suppressions")).rows[0].n, 1);
  await db.exec("set test.admin='false'");
  await assert.rejects(db.query("select messaging_update_email_controls('resume','{}','Trying to resume without access')"), /Admin required/);
  assert.equal((await db.query("select messaging_email_status() as s")).rows[0].s, null);
});

test("daily rollover grows once with sufficient reports, caps growth and pauses on missing reports", async t => {
  const db = await emailDatabase(t);
  await db.exec(`
    update messaging_email_controls set daily_limit=20,maximum_limit=25,warmup_enabled=true,growth_percent=50,minimum_sample=10,monitoring_since=now()-interval '4 days';
    insert into messaging_email_days(day,allowance,used) values ((now() at time zone 'Africa/Lagos')::date-1,20,20);
    insert into messaging_contacts(contact_key,full_name,email,channels,consent_source) values('a@example.com','Member','a@example.com',array['email'],'Member preference');
    insert into messaging_campaigns(title,body,channels,scheduled_at,status) values('Previous','Hello',array['email'],now(),'completed');
    insert into messaging_outbox(campaign_id,contact_id,full_name,zone,channel,destination,status,email_submitted_at,email_delivered_at,email_reported_at)
      select c.id,t.id,'Member','','email','member'||n||'@example.com','delivered',
        (((now() at time zone 'Africa/Lagos')::date-1)::timestamp+interval '12 hours') at time zone 'Africa/Lagos',
        case when n<=15 then now() end,case when n<=15 then now() end
      from messaging_campaigns c cross join messaging_contacts t cross join generate_series(1,20) n;
    set role service_role;
    select messaging_email_refresh();
  `);
  assert.equal((await db.query("select daily_limit from messaging_email_controls")).rows[0].daily_limit, 20, "75% confirmed delivery is insufficient for growth");
  await db.exec(`
    update messaging_outbox set email_delivered_at=now(),email_reported_at=now();
    delete from messaging_email_days where day=(now() at time zone 'Africa/Lagos')::date;
    select messaging_email_refresh(); select messaging_email_refresh();
  `);
  assert.equal((await db.query("select daily_limit from messaging_email_controls")).rows[0].daily_limit, 25, "increase is capped and cannot repeat within the same day");
  assert.equal((await db.query("select count(*)::integer as n from messaging_email_control_events where action='daily_increase'")).rows[0].n, 1);
  await db.exec("update messaging_outbox set email_delivered_at=null,email_reported_at=null,email_submitted_at=now()-interval '2 days'; select messaging_email_refresh()");
  const paused = (await db.query("select * from messaging_email_controls")).rows[0];
  assert.equal(paused.paused, true);
  assert.match(paused.pause_reason, /reports are missing/);
  await db.exec("set role authenticated");
  await db.query("select messaging_update_email_controls('resume','{}','Webhook repaired and delivery reports reviewed.')");
  await db.exec("set role service_role");
  const id = (await db.query("select id from messaging_outbox limit 1")).rows[0].id;
  await db.query("update messaging_outbox set email_submitted_at=now(),status='accepted' where id=$1", [id]);
  const address = (await db.query("select destination from messaging_outbox where id=$1", [id])).rows[0].destination;
  await db.query("select messaging_record_email_event($1,$2,'spam',null)", [id, address]);
  assert.equal((await db.query("select paused from messaging_email_controls")).rows[0].paused, true, "spam complaints do not wait for the minimum bounce sample");
});

test("the downloadable Excel template parses through the real import reader", async () => {
  const workbook = await readFile(new URL("../public/members-template.xlsx", import.meta.url));
  const parsed = await parseMemberWorkbook(workbook);
  assert.deepEqual(parsed.headers, ["Full name", "Email", "Phone", "Zone"]);
  assert.equal(parsed.rows[0][0], "Example Member");
  assert.equal(parsed.rows[0][2], "08012345678");
  await assert.rejects(parseMemberWorkbook(Buffer.from("invalid")), /Invalid Excel/);
});

test("Excel contact validation preserves Nigerian numbers and rejects bad contact data", () => {
  assert.equal(normalizePhone("0801 234 5678"), "2348012345678");
  assert.equal(normalizePhone("8012345678"), "2348012345678");
  assert.equal(normalizePhone("+44 7700 900123"), "447700900123");
  const base = { full_name: "Member", email: "", phone: "08012345678", zone: "Ikeja" };
  assert.equal(contactSchema.parse(base).phone, "2348012345678");
  assert.equal(contactSchema.safeParse({ ...base, email: "invalid" }).success, false);
  assert.equal(contactSchema.safeParse({ ...base, phone: "" }).success, false);
  assert.equal(contactSchema.safeParse({ ...base, phone: "abc08012345678" }).success, false);
  assert.equal(contactSchema.parse({ ...base, email: "MEMBER@example.com" }).email, "member@example.com");
});

test("campaign validation requires channel-specific fields and WhatsApp opt-out variables", () => {
  const base = { title: "CEC", contact_list_id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa", subject: "Invitation", body: "Hello {name}", channels: ["email"], scheduled_at: "2027-03-01T08:00:00+01:00" };
  assert.equal(campaignSchema.safeParse(base).success, true);
  assert.equal(campaignSchema.safeParse({ ...base, contact_list_id: undefined }).success, false);
  assert.equal(campaignSchema.safeParse({ ...base, subject: "" }).success, false);
  assert.equal(campaignSchema.safeParse({ ...base, channels: [] }).success, false);
  assert.equal(campaignSchema.safeParse({ ...base, channels: ["whatsapp"], whatsapp_template_name: "approved" }).success, false);
  assert.equal(campaignSchema.safeParse({ ...base, channels: ["whatsapp"], whatsapp_template_name: "cec_announcement", whatsapp_template_language: "en_US", whatsapp_variables: { "1": "{name}", "2": "{unsubscribe_url}" } }).success, true);
  assert.equal(personalize("Dear {name}, {zone}", { full_name: "Ada", zone: "Ikeja" }), "Dear Ada, Ikeja");
});

test("PostgreSQL migration enforces access, destination deduplication, atomic activation and durable opt outs", async t => {
  const db = new PGlite();
  t.after(() => db.close());
  await db.exec(`
    create role anon;
    create role authenticated;
    create role service_role bypassrls;
    create schema auth;
    create table auth.users(id uuid primary key);
    insert into auth.users values ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa');
    create function auth.uid() returns uuid language sql stable as $$ select 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'::uuid $$;
    create function public.is_admin() returns boolean language sql stable as $$ select current_setting('test.admin',true)='true' $$;
    grant usage on schema public,auth to anon,authenticated,service_role;
    set test.admin='true';
  `);
  await db.exec(await readFile(new URL("../supabase/migrations/20270207000000_member_campaigns.sql", import.meta.url), "utf8"));
  await db.exec("set role anon");
  await assert.rejects(db.query("select id from messaging_contacts"), /permission denied/);
  await db.exec("set role authenticated");
  await assert.rejects(db.query("select unsubscribe_token from messaging_contacts"), /permission denied/);
  await assert.rejects(db.query("select * from messaging_claim_one()"), /permission denied/);
  const contacts = [
    { full_name: "Ada", email: "ada@example.com", phone: "2348012345678", zone: "Ikeja", channels: ["email", "sms", "whatsapp"], consent_source: "Membership preferences" },
    { full_name: "Bola", email: "bola@example.com", phone: "2348012345678", zone: "Ikeja", channels: ["email", "sms", "whatsapp"], consent_source: "Membership preferences" },
  ];
  await db.query("select messaging_import_contacts($1::jsonb)", [JSON.stringify(contacts)]);
  await db.exec("set test.admin='false'");
  assert.equal((await db.query("select id from messaging_contacts")).rows.length, 0);
  await assert.rejects(db.query("select messaging_import_contacts($1::jsonb)", [JSON.stringify(contacts)]), /Admin required/);
  await db.exec("set test.admin='true'");
  const campaign = (await db.query(`insert into messaging_campaigns(title,subject,body,channels,scheduled_at,whatsapp_template_id)
    values ('CEC','Invitation','Dear {name}',array['email','sms','whatsapp'],now()-interval '1 minute','approved') returning id`)).rows[0].id;
  const audience = (await db.query("select * from messaging_audience($1)", [campaign])).rows;
  assert.deepEqual(Object.fromEntries(audience.map(row => [row.channel, Number(row.recipients)])), { email: 2, sms: 1, whatsapp: 1 });
  await assert.rejects(db.query("select messaging_launch_campaign($1,999)", [campaign]), /audience changed/);
  assert.equal((await db.query("select id from messaging_outbox")).rows.length, 0);
  assert.equal((await db.query("select messaging_launch_campaign($1,4) as n", [campaign])).rows[0].n, 4);
  await assert.rejects(db.query("select messaging_launch_campaign($1,4)", [campaign]), /not a draft/);
  await db.exec("set role service_role");
  const first = (await db.query("select * from messaging_claim_one()")).rows[0];
  const second = (await db.query("select * from messaging_claim_one()")).rows[0];
  assert.notEqual(first.id, second.id);
  await db.query("update messaging_outbox set last_attempt_at=now()-interval '11 minutes' where id=$1", [first.id]);
  await db.query("select * from messaging_claim_one()");
  assert.equal((await db.query("select status from messaging_outbox where id=$1", [first.id])).rows[0].status, "review");
  const token = (await db.query("select unsubscribe_token from messaging_contacts where email='ada@example.com'")).rows[0].unsubscribe_token;
  assert.equal((await db.query("select messaging_unsubscribe($1) as ok", [token])).rows[0].ok, true);
  await db.exec("set role authenticated");
  await db.query("select messaging_import_contacts($1::jsonb)", [JSON.stringify(contacts)]);
  const remaining = (await db.query("select * from messaging_audience($1)", [campaign])).rows;
  assert.deepEqual(remaining.map(row => [row.channel, Number(row.recipients)]), [["email", 1]]);
  await db.query("select messaging_cancel_campaign($1)", [campaign]);
  assert.equal((await db.query("select status from messaging_campaigns where id=$1", [campaign])).rows[0].status, "cancelled");
  assert.equal((await db.query("select id from messaging_outbox where status='pending'")).rows.length, 0);
  const overview = (await db.query("select messaging_overview() as data")).rows[0].data;
  assert.equal(overview.contacts, 2);
  assert.equal(overview.campaigns.length, 1);
  const future = (await db.query(`insert into messaging_campaigns(title,subject,body,channels,scheduled_at)
    values ('Future reminder','CEC','Reminder',array['email'],now()+interval '1 day') returning id`)).rows[0].id;
  await db.query("select messaging_launch_campaign($1,1)", [future]);
  await db.exec("set role service_role");
  assert.equal((await db.query("select * from messaging_claim_one()")).rows.length, 0, "future campaigns must not be sent early");
});
