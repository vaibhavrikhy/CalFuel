alter table profiles add column if not exists custom_kcal    int check (custom_kcal    between 800 and 6000);
alter table profiles add column if not exists custom_protein int check (custom_protein between 0 and 600);
alter table profiles add column if not exists custom_carbs   int check (custom_carbs   between 0 and 1000);
alter table profiles add column if not exists custom_fat     int check (custom_fat     between 0 and 400);
