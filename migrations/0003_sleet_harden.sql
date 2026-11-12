-- Cap counts only successful opens. Webhook jobs survive the scan response.

alter table qr_codes add column if not exists success_count integer not null default 0;

update qr_codes set success_count = (
  select count(*)::int from scans
  where scans.code_id = qr_codes.id and scans.outcome in ('redirect', 'view')
);

create table if not exists webhook_jobs (
  id text primary key,
  user_id text not null,
  event text not null,
  payload jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists webhook_jobs_created_idx on webhook_jobs (created_at);
