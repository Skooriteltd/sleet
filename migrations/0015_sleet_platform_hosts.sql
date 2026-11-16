create table if not exists platform_hosts (
  host text primary key,
  created_at timestamptz not null default now()
);

insert into platform_hosts (host) values ('sleet.live') on conflict do nothing;
