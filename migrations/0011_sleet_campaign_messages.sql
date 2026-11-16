alter table campaigns add column if not exists paused_message text not null default '';
alter table campaigns add column if not exists scheduled_message text not null default '';
