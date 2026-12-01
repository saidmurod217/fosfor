-- Supabase schema for Mini App

create table if not exists public.owners (
    id uuid primary key default gen_random_uuid(),
    tg_id text unique not null,
    login text unique not null,
    password text not null,
    created_at timestamptz default now()
);

create table if not exists public.user_entries (
    id uuid primary key default gen_random_uuid(),
    owner_id uuid not null references public.owners(id) on delete cascade,
    name text,
    email text not null,
    password text not null,
    created_at timestamptz default now()
);

create index if not exists idx_user_entries_owner_id on public.user_entries(owner_id);

-- Automatic token refresh (tokens expire after ~72h, the bot renews every ~50h).
-- Safe to run on an existing database: only adds columns.
alter table public.user_entries add column if not exists token text;
alter table public.user_entries add column if not exists token_expiry timestamptz;
alter table public.user_entries add column if not exists token_refreshed_at timestamptz;

create index if not exists idx_user_entries_token_refreshed_at
    on public.user_entries(token_refreshed_at);
