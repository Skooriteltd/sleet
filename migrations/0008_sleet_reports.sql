-- Country is a two-letter edge code. The route key is which rule opened. Neither is an address.

alter table scans add column if not exists country text not null default '';
alter table scans add column if not exists route_key text not null default '';

create table if not exists report_shares (
  id text primary key,
  user_id text not null,
  token text not null,
  subject text not null,
  subject_id text not null,
  created_at timestamptz not null default now(),
  revoked_at timestamptz
);

create unique index if not exists report_shares_token_idx on report_shares (token);
create unique index if not exists report_shares_live_idx
  on report_shares (user_id, subject, subject_id)
  where revoked_at is null;
