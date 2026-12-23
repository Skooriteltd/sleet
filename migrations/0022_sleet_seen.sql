create table if not exists scan_seen (
  code_id text not null,
  user_id text not null,
  fingerprint text not null,
  primary key (code_id, fingerprint)
);

create index if not exists scan_seen_user on scan_seen (user_id);

insert into scan_seen (code_id, user_id, fingerprint)
select distinct code_id, user_id, fingerprint
from scans
where fingerprint <> ''
on conflict (code_id, fingerprint) do nothing;
