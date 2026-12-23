-- One future destination, workspace grants, and a private camera history.
-- The history stores decoded text only. Never a frame.

alter table qr_codes add column if not exists next_url text not null default '';
alter table qr_codes add column if not exists switch_at timestamptz;

create table if not exists workspace_grants (
  id text primary key,
  owner_id text not null,
  email text not null,
  role text not null,
  created_at timestamptz not null default now(),
  revoked_at timestamptz
);

create unique index if not exists workspace_grants_live
  on workspace_grants (owner_id, lower(email))
  where revoked_at is null;

create table if not exists scan_reads (
  id text primary key,
  user_id text not null,
  text text not null,
  read_at timestamptz not null default now()
);

create index if not exists scan_reads_user on scan_reads (user_id, read_at desc);
