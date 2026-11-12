-- A claimed webhook stays in the table until it is delivered or attempts run out.

alter table webhook_jobs add column if not exists attempts integer not null default 0;
alter table webhook_jobs add column if not exists run_after timestamptz not null default now();
alter table webhook_jobs add column if not exists locked_until timestamptz;
