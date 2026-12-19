alter table skin_notes
  add column if not exists severity_score smallint check (severity_score between 0 and 5);

update skin_notes
set severity_score = case severity
  when 0 then 0
  when 1 then 1
  when 2 then 3
  when 3 then 5
  else null
end
where severity_score is null and severity is not null;
