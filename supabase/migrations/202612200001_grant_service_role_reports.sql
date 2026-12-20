-- TokenWise Follow-Up Migration: Grant Explicit Server Privileges to service_role
-- Fixes PostgreSQL 42501 ("permission denied for table reports") when service_role
-- connects via Supabase PostgREST without inherited default table grants.
-- Preserves forced Row Level Security and keeps anon/authenticated privileges revoked.

alter table public.reports enable row level security;
alter table public.reports force row level security;

revoke all on table public.reports from anon, authenticated;

grant usage on schema public to service_role;
grant select, insert, update on table public.reports to service_role;
