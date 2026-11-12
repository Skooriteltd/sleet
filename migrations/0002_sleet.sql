-- Sleet: per-user QR symbols, offline touchpoints, scans, scoped API keys.

create table if not exists studio_settings (
  user_id text primary key,
  workspace_name text not null default 'Studio',
  public_base text not null default '',
  created_at timestamptz not null default now()
);

create table if not exists touchpoints (
  id text primary key,
  user_id text not null,
  name text not null,
  medium text not null default 'other',
  venue text not null default '',
  city text not null default '',
  status text not null default 'draft',
  print_qty integer not null default 0,
  distributed_qty integer not null default 0,
  notes text not null default '',
  starts_on text not null default '',
  ends_on text not null default '',
  created_at timestamptz not null default now()
);

create index if not exists touchpoints_user_idx on touchpoints (user_id, created_at);

create table if not exists qr_codes (
  id text primary key,
  user_id text not null,
  touchpoint_id text references touchpoints (id) on delete set null,
  name text not null,
  slug text not null unique,
  kind text not null,
  tracked boolean not null default true,
  status text not null default 'active',
  destination text not null default '',
  payload jsonb not null default '{}'::jsonb,
  design jsonb not null default '{}'::jsonb,
  ios_url text not null default '',
  android_url text not null default '',
  desktop_url text not null default '',
  utm_source text not null default '',
  utm_medium text not null default '',
  utm_campaign text not null default '',
  password_hash text not null default '',
  expires_at timestamptz,
  active_from timestamptz,
  scan_limit integer,
  expired_message text not null default '',
  tags text not null default '',
  scan_count integer not null default 0,
  unique_count integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists qr_codes_user_idx on qr_codes (user_id, created_at);
create index if not exists qr_codes_touch_idx on qr_codes (touchpoint_id);

create table if not exists scans (
  id text primary key,
  code_id text not null references qr_codes (id) on delete cascade,
  user_id text not null,
  scanned_at timestamptz not null default now(),
  fingerprint text not null default '',
  device text not null default 'unknown',
  os text not null default 'unknown',
  browser text not null default 'unknown',
  referrer text not null default '',
  locale text not null default '',
  is_unique boolean not null default true,
  outcome text not null default 'redirect'
);

create index if not exists scans_code_idx on scans (code_id, scanned_at);
create index if not exists scans_user_idx on scans (user_id, scanned_at);
create index if not exists scans_fp_idx on scans (code_id, fingerprint, scanned_at);

create table if not exists drops (
  id text primary key,
  touchpoint_id text not null references touchpoints (id) on delete cascade,
  user_id text not null,
  qty integer not null,
  placed_on text not null,
  note text not null default '',
  created_at timestamptz not null default now()
);

create index if not exists drops_touch_idx on drops (touchpoint_id, created_at);

create table if not exists api_keys (
  id text primary key,
  user_id text not null,
  name text not null,
  prefix text not null,
  key_hash text not null unique,
  scopes text not null,
  last_used_at timestamptz,
  revoked_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists api_keys_user_idx on api_keys (user_id, created_at);

create table if not exists webhooks (
  id text primary key,
  user_id text not null,
  url text not null,
  secret text not null,
  events text not null,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create index if not exists webhooks_user_idx on webhooks (user_id);

create table if not exists webhook_deliveries (
  id text primary key,
  webhook_id text not null,
  user_id text not null,
  event text not null,
  ok boolean not null,
  status_code integer,
  detail text not null default '',
  created_at timestamptz not null default now()
);

create index if not exists webhook_deliveries_user_idx on webhook_deliveries (user_id, created_at);
