-- Draft schema. Content tables are shared and read-only to users;
-- everything keyed by user_id is private to that user via row-level security.

create table passages (
  id uuid primary key default gen_random_uuid(),
  section text not null check (section in ('CARS','BB','CP','PS')),
  area text,                      -- CARS: HUM/SS + discipline; science: content category id
  title text,
  body text not null,
  word_count int,
  source text not null check (source in ('generated','public_domain')),
  attribution text,               -- author/work for public-domain excerpts
  created_at timestamptz default now()
);

create table questions (
  id uuid primary key default gen_random_uuid(),
  passage_id uuid references passages(id) on delete cascade, -- null = discrete question
  section text not null check (section in ('CARS','BB','CP','PS')),
  category_id text,               -- e.g. '1A'; null for CARS
  topic text,                     -- topic name from content/outline.json
  skill_id text not null,         -- C1-C3 for CARS, S1-S4 for science
  question_type text,             -- CARS: main idea, inference, application, ...
  stem text not null,
  options jsonb not null,         -- [{key:'A', text:'...', explanation:'...'}, ...]
  correct_key text not null,
  difficulty smallint check (difficulty between 1 and 5),
  verified boolean default false, -- passed the blind second-pass answer check
  created_at timestamptz default now()
);
create index on questions (section, category_id, topic);

create table sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  mode text not null check (mode in ('passage','section','topic_drill','error_retest','adaptive')),
  section text not null,
  started_at timestamptz default now(),
  finished_at timestamptz
);

create table answers (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  session_id uuid references sessions(id) on delete cascade,
  question_id uuid not null references questions(id),
  chosen_key text,
  correct boolean not null,
  seconds int not null,
  flagged boolean default false,
  answered_at timestamptz default now()
);
create index on answers (user_id, question_id);

create table passage_times (
  user_id uuid not null references auth.users(id) on delete cascade,
  session_id uuid not null references sessions(id) on delete cascade,
  passage_id uuid not null references passages(id),
  seconds int not null,
  primary key (session_id, passage_id)
);

-- One row per question she has got wrong; cleared after correct re-tests.
create table error_log (
  user_id uuid not null references auth.users(id) on delete cascade,
  question_id uuid not null references questions(id),
  first_missed_at timestamptz default now(),
  retests int default 0,
  consecutive_correct int default 0,
  resolved boolean default false,
  note text,                      -- her own "why I missed it"
  primary key (user_id, question_id)
);

-- Per-topic mastery state, updated after every answer (see src/lib/mastery.mjs).
create table mastery (
  user_id uuid not null references auth.users(id) on delete cascade,
  section text not null,
  key text not null,              -- 'category|topic' for science, skill or question type for CARS
  alpha real not null default 1,
  beta real not null default 1,
  attempts int not null default 0,
  last_seen timestamptz,
  primary key (user_id, section, key)
);

create table official_scores (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  test_name text not null,        -- e.g. 'AAMC Practice Test 2'
  taken_on date not null,
  cars smallint check (cars between 118 and 132),
  bb smallint check (bb between 118 and 132),
  cp smallint check (cp between 118 and 132),
  ps smallint check (ps between 118 and 132)
);

create table plan_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  day date not null,
  kind text not null,             -- 'cars', 'content', 'full_length', 'review', 'rest'
  title text not null,
  link text,
  done boolean default false
);

create table habits (
  user_id uuid not null references auth.users(id) on delete cascade,
  day date not null,
  practiced boolean default false,
  article_read boolean default false,
  primary key (user_id, day)
);

alter table passages enable row level security;
alter table questions enable row level security;
create policy "read content" on passages for select to authenticated using (true);
create policy "read content" on questions for select to authenticated using (true);

do $$
declare t text;
begin
  foreach t in array array['sessions','answers','passage_times','error_log','mastery','official_scores','plan_items','habits']
  loop
    execute format('alter table %I enable row level security', t);
    execute format('create policy "own rows" on %I for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid())', t);
  end loop;
end $$;
