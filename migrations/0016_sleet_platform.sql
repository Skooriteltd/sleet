create table if not exists platform_roles (
  user_id text primary key references "user" ("id") on delete cascade,
  role text not null check (role in ('owner', 'admin')),
  created_at timestamptz not null default now()
);

create table if not exists platform_invites (
  id text primary key,
  email text not null,
  role text not null check (role in ('owner', 'admin', 'member')),
  token text not null unique,
  created_by text not null,
  created_at timestamptz not null default now(),
  accepted_at timestamptz
);

create index if not exists platform_invites_email_idx on platform_invites (email);
