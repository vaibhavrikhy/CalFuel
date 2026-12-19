alter table profiles add column if not exists display_name text not null default ''
  check (char_length(display_name) <= 40);

alter table profiles alter column age       drop default;
alter table profiles alter column sex       drop default;
alter table profiles alter column height_in drop default;
alter table profiles alter column weight_lb drop default;
alter table profiles alter column activity  drop default;
alter table profiles alter column goal      drop default;
