create table if not exists campaigns (
  id text primary key,
  user_id text not null,
  name text not null,
  status text not null default 'active',
  starts_at timestamptz,
  expires_at timestamptz,
  expired_message text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists campaigns_user_idx on campaigns (user_id, created_at);

alter table qr_codes add column if not exists campaign_id text references campaigns (id) on delete restrict;

create index if not exists qr_codes_campaign_idx on qr_codes (campaign_id);
