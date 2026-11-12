-- A GTIN belongs to a workspace, not the whole platform.
-- Two studios can print the same pack. A verified host resolves only its own.

drop index if exists qr_codes_gs1_idx;

create unique index if not exists qr_codes_gs1_user_idx
  on qr_codes (user_id, gtin, gs1_lot, gs1_serial)
  where gtin <> '';
