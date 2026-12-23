-- Coarse place from an edge header. Never a point and never an IP.

alter table scans add column if not exists region text not null default '';
alter table scans add column if not exists city text not null default '';
