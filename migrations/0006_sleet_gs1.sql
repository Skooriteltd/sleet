-- GS1 identity and market routes. A bare GTIN and a lotted one can coexist.

alter table qr_codes add column if not exists gtin text not null default '';
alter table qr_codes add column if not exists gs1_lot text not null default '';
alter table qr_codes add column if not exists gs1_serial text not null default '';
alter table qr_codes add column if not exists routes jsonb not null default '[]'::jsonb;

create unique index if not exists qr_codes_gs1_idx
  on qr_codes (gtin, gs1_lot, gs1_serial)
  where gtin <> '';
