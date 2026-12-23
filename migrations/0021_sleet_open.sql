create table if not exists studio_slots (
  user_id text not null,
  kind text not null,
  n integer not null default 0,
  primary key (user_id, kind)
);

insert into studio_slots (user_id, kind, n)
select user_id, 'symbols', count(*)::int from qr_codes group by user_id
on conflict (user_id, kind) do update set n = excluded.n;

insert into studio_slots (user_id, kind, n)
select user_id, 'campaigns', count(*)::int from campaigns group by user_id
on conflict (user_id, kind) do update set n = excluded.n;

insert into studio_slots (user_id, kind, n)
select user_id, 'placements', count(*)::int from touchpoints group by user_id
on conflict (user_id, kind) do update set n = excluded.n;

insert into studio_slots (user_id, kind, n)
select user_id, 'webhooks', count(*)::int from webhooks group by user_id
on conflict (user_id, kind) do update set n = excluded.n;

insert into studio_slots (user_id, kind, n)
select user_id, 'keys', count(*)::int from api_keys where revoked_at is null group by user_id
on conflict (user_id, kind) do update set n = excluded.n;

insert into studio_slots (user_id, kind, n)
select owner_id, 'people', count(*)::int from workspace_grants where revoked_at is null group by owner_id
on conflict (user_id, kind) do update set n = excluded.n;

create table if not exists studio_focus (
  user_id text primary key,
  owner_id text not null
);

create table if not exists scan_days (
  code_id text not null,
  user_id text not null,
  day date not null,
  scans integer not null default 0,
  primary key (code_id, day)
);

create index if not exists scan_days_user_day on scan_days (user_id, day);

insert into scan_days (code_id, user_id, day, scans)
select code_id, user_id, (scanned_at at time zone 'utc')::date, count(*)::int
from scans
group by 1, 2, 3
on conflict (code_id, day) do update set scans = excluded.scans;
