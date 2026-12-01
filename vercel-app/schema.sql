begin;
create table if not exists public.attendance_connection (
    id integer primary key check (id = 1)
);
alter table public.attendance_connection enable row level security;
revoke all on public.attendance_connection from public, anon, authenticated;
grant select on public.attendance_connection to service_role;
insert into public.attendance_connection (id) values (1) on conflict do nothing;
commit;
