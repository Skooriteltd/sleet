-- Rate limits, idempotent creates, and a scan-age index for retention.

create table if not exists rate_buckets (
  bucket text primary key,
  window_start timestamptz not null,
  hits integer not null
);

create table if not exists idempotency_keys (
  user_id text not null,
  method text not null,
  path text not null,
  idem_key text not null,
  request_hash text not null,
  status integer not null,
  response text not null,
  created_at timestamptz not null default now(),
  primary key (user_id, method, path, idem_key)
);

create index if not exists idempotency_created_idx on idempotency_keys (created_at);
create index if not exists scans_scanned_idx on scans (scanned_at);
