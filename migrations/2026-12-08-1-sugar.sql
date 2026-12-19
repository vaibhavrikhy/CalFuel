alter table meals
  add column if not exists sugar_g numeric(6,1) check (sugar_g >= 0);
