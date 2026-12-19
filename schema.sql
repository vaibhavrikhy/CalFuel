create table profiles (
  user_id      uuid primary key references auth.users on delete cascade,
  display_name text not null default '' check (char_length(display_name) <= 40),
  age          int  not null,
  sex          text not null check (sex in ('m','f')),
  height_in    int  not null,
  weight_lb    numeric(5,1) not null,
  activity     numeric(4,3) not null,
  goal         text not null check (goal in ('lose','lose_slow','maintain','gain')),
  health_notes text not null default '',
  custom_kcal    int check (custom_kcal    between 800 and 6000),
  custom_protein int check (custom_protein between 0 and 600),
  custom_carbs   int check (custom_carbs   between 0 and 1000),
  custom_fat     int check (custom_fat     between 0 and 400),
  drinks_alcohol boolean,
  tracks_skin    boolean,
  updated_at   timestamptz not null default now()
);

create table meals (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null references auth.users on delete cascade,
  log_date     date not null,
  eaten_at     timestamptz not null,
  label        text not null,
  raw_text     text not null default '',
  items        jsonb not null default '[]',
  kcal         numeric(7,1) not null default 0,
  protein_g    numeric(6,1) not null default 0,
  carbs_g      numeric(6,1) not null default 0,
  fat_g        numeric(6,1) not null default 0,
  sugar_g      numeric(6,1) check (sugar_g >= 0),
  alcohol_std  numeric(4,1) not null default 0,
  assumptions  text not null default '',
  note         text not null default '',
  photo_path   text,
  model        text,
  created_at   timestamptz not null default now()
);
create index meals_user_date on meals (user_id, log_date);

create table skin_notes (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null references auth.users on delete cascade,
  log_date       date not null,
  noted_at       timestamptz not null,
  severity       smallint check (severity between 0 and 3),
  severity_score smallint check (severity_score between 0 and 5),
  text           text not null default '',
  tags           text[] not null default '{}',
  created_at     timestamptz not null default now()
);
create index skin_user_date on skin_notes (user_id, log_date);

create table weights (
  id        uuid primary key default gen_random_uuid(),
  user_id   uuid not null references auth.users on delete cascade,
  log_date  date not null,
  weight_lb numeric(5,1) not null
);

create table push_subscriptions (
  id        uuid primary key default gen_random_uuid(),
  user_id   uuid not null references auth.users on delete cascade,
  endpoint  text not null unique,
  keys      jsonb not null,
  created_at timestamptz not null default now()
);

create table water_logs (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references auth.users on delete cascade,
  log_date   date not null,
  logged_at  timestamptz not null,
  ml         numeric(6,1) not null check (ml > 0 and ml <= 5000)
);
create index water_logs_user_day on water_logs (user_id, log_date);

create table water_settings (
  user_id          uuid primary key references auth.users on delete cascade,
  target_ml        int check (target_ml between 250 and 10000),
  unit             text not null default 'ml' check (unit in ('ml','oz')),
  remind           boolean not null default false,
  remind_from      smallint not null default 9 check (remind_from between 0 and 23),
  remind_to        smallint not null default 21 check (remind_to between 1 and 24),
  remind_every_min smallint not null default 120 check (remind_every_min between 30 and 480),
  time_zone        text not null default 'UTC',
  reminded_at      timestamptz,
  updated_at       timestamptz not null default now(),
  check (remind_to > remind_from)
);

alter table profiles           enable row level security;
alter table meals              enable row level security;
alter table skin_notes         enable row level security;
alter table weights            enable row level security;
alter table push_subscriptions enable row level security;
alter table water_logs         enable row level security;
alter table water_settings     enable row level security;

create policy own_profile on profiles           for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy own_meals   on meals              for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy own_skin    on skin_notes         for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy own_weights on weights            for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy own_push    on push_subscriptions for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy own_water   on water_logs         for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy own_water_settings on water_settings for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

insert into storage.buckets (id, name, public)
values ('meal-photos', 'meal-photos', false)
on conflict (id) do update set public = false;

create policy meal_photos_own on storage.objects for all
  using      (bucket_id = 'meal-photos' and (storage.foldername(name))[1] = auth.uid()::text)
  with check (bucket_id = 'meal-photos' and (storage.foldername(name))[1] = auth.uid()::text);
