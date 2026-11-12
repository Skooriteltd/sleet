-- Verified print host, and a scan that can close into an outcome.

alter table studio_settings add column if not exists domain_host text not null default '';
alter table studio_settings add column if not exists domain_token text not null default '';
alter table studio_settings add column if not exists domain_status text not null default 'none';
alter table studio_settings add column if not exists domain_verified_at timestamptz;

create unique index if not exists studio_domain_host_idx
  on studio_settings (domain_host)
  where domain_host <> '';

create table if not exists scan_outcomes (
  scan_id text primary key references scans (id) on delete cascade,
  code_id text not null,
  user_id text not null,
  touchpoint_id text,
  kind text not null,
  created_at timestamptz not null default now()
);

create index if not exists scan_outcomes_touch_idx on scan_outcomes (touchpoint_id);
create index if not exists scan_outcomes_user_idx on scan_outcomes (user_id, created_at);
