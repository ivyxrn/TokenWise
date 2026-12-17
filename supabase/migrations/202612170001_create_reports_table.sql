-- TokenWise Milestone D: Persistent Immutable Reports & Secure Guest Sharing
-- Applies to Supabase PostgreSQL.
-- IMPORTANT: Run this migration via Supabase CLI (`supabase db push`) or the Supabase SQL Editor.

create extension if not exists pgcrypto;

create table if not exists public.reports (
  id uuid primary key default gen_random_uuid(),
  schema_version integer not null check (schema_version = 1),
  created_at timestamptz not null default timezone('utc', now()),
  as_of_date date not null,
  catalog_verified_date date not null,
  calculation_engine_version text not null check (char_length(calculation_engine_version) between 1 and 64),
  workloads jsonb not null check (jsonb_typeof(workloads) = 'array'),
  calculation_options jsonb not null check (jsonb_typeof(calculation_options) = 'object'),
  summary jsonb not null check (jsonb_typeof(summary) = 'object'),
  metadata jsonb not null check (jsonb_typeof(metadata) = 'object'),
  share_token_hash text not null check (share_token_hash ~ '^[0-9a-f]{64}$'),
  management_token_hash text not null check (management_token_hash ~ '^[0-9a-f]{64}$'),
  share_revoked_at timestamptz null,
  share_rotated_at timestamptz null,
  constraint reports_share_token_hash_unique unique (share_token_hash)
);

create index if not exists idx_reports_created_at_desc
  on public.reports (created_at desc);

comment on table public.reports is
  'Immutable persisted TokenWise cost optimization report snapshots with SHA-256 hashed guest share and management tokens.';

-- Deny all direct browser/anonymous/authenticated access; only server-side service_role handlers interact with this table.
alter table public.reports enable row level security;
alter table public.reports force row level security;

revoke all on table public.reports from anon, authenticated;

-- Enforce snapshot immutability after creation: only sharing lifecycle fields may change.
create or replace function public.enforce_reports_immutability()
returns trigger
language plpgsql
as $$
begin
  if new.id is distinct from old.id
    or new.schema_version is distinct from old.schema_version
    or new.created_at is distinct from old.created_at
    or new.as_of_date is distinct from old.as_of_date
    or new.catalog_verified_date is distinct from old.catalog_verified_date
    or new.calculation_engine_version is distinct from old.calculation_engine_version
    or new.workloads is distinct from old.workloads
    or new.calculation_options is distinct from old.calculation_options
    or new.summary is distinct from old.summary
    or new.metadata is distinct from old.metadata
    or new.management_token_hash is distinct from old.management_token_hash
  then
    raise exception 'Persisted cost report snapshots are immutable; only share link metadata may be updated.';
  end if;

  return new;
end;
$$;

drop trigger if exists trg_enforce_reports_immutability on public.reports;

create trigger trg_enforce_reports_immutability
before update on public.reports
for each row
execute function public.enforce_reports_immutability();
