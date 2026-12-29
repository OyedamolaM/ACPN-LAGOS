create extension if not exists pgcrypto;

create table if not exists public.preconference_responses (
  id uuid primary key default gen_random_uuid(),
  submitted_at timestamptz not null default now(),
  overall_rating smallint not null check (overall_rating between 1 and 5),
  content_rating smallint not null check (content_rating between 1 and 5),
  speaker_rating smallint not null check (speaker_rating between 1 and 5),
  venue_rating smallint not null check (venue_rating between 1 and 5),
  would_attend_again text not null check (would_attend_again in ('Yes', 'Maybe', 'No')),
  improvement_areas text[] not null default '{}' check (
    cardinality(improvement_areas) <= 10 and improvement_areas <@ array[
      'Session content and relevance', 'Speaker quality', 'Time management',
      'Venue and accessibility', 'Registration and communication',
      'Networking opportunities', 'Refreshments and catering',
      'Technology and audio-visuals', 'Exhibition experience', 'Other'
    ]::text[]
  ),
  best_part text not null default '' check (char_length(best_part) <= 2000),
  improvement_suggestion text not null default '' check (char_length(improvement_suggestion) <= 3000),
  topics_2027 text not null default '' check (char_length(topics_2027) <= 2000),
  expectations_2027 text not null default '' check (char_length(expectations_2027) <= 2000)
);

alter table public.preconference_responses enable row level security;
revoke all on public.preconference_responses from anon, authenticated;
grant insert (
  overall_rating, content_rating, speaker_rating, venue_rating, would_attend_again,
  improvement_areas, best_part, improvement_suggestion, topics_2027,
  expectations_2027
) on public.preconference_responses to anon;

DROP POLICY IF EXISTS "Anyone can submit a preconference response" ON public.preconference_responses;
create policy "Anyone can submit a preconference response"
  on public.preconference_responses for insert to anon
  with check (true);

-- No public SELECT, UPDATE, or DELETE policy. Admin access will be added with
-- authenticated roles in a later migration. Sponsor/exhibitor data belongs in
-- separate tables with separate policies.
