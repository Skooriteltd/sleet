alter table studio_settings add column if not exists domain_txt text not null default '';
alter table studio_settings add column if not exists domain_open text not null default '';

update studio_settings
set domain_status = 'pending', domain_verified_at = null, public_base = ''
where domain_status = 'verified';
