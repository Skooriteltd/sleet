alter table campaigns add column if not exists fence_lat double precision;
alter table campaigns add column if not exists fence_lng double precision;
alter table campaigns add column if not exists fence_radius_m integer;
