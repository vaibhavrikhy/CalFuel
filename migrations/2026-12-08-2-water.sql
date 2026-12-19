create table if not exists water_logs (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references auth.users on delete cascade,
  log_date   date not null,
  logged_at  timestamptz not null,
  ml         numeric(6,1) not null check (ml > 0 and ml <= 5000)
);
create index if not exists water_logs_user_day on water_logs (user_id, log_date);

create table if not exists water_settings (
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

alter table water_logs     enable row level security;
alter table water_settings enable row level security;

do $$
begin
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'water_logs' and policyname = 'own_water') then
    create policy own_water on water_logs for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'water_settings' and policyname = 'own_water_settings') then
    create policy own_water_settings on water_settings for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
  end if;
end $$;
