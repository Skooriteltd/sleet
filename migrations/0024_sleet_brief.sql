alter table studio_settings add column if not exists digest_daily text not null default 'off';
alter table studio_settings add column if not exists digest_weekday integer not null default 1;
alter table studio_settings add column if not exists daily_sent_on date;
alter table studio_settings add column if not exists brand jsonb not null default '{}'::jsonb;
