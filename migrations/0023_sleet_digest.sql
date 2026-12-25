alter table studio_settings add column if not exists digest text not null default 'off';
alter table studio_settings add column if not exists digest_sent_on date;
