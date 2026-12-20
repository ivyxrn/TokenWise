-- TokenWise Durable AI Daily Spend Controls
-- Tracks daily UTC AI workload extraction requests and conservative USD-cent spend ceilings
-- atomically via a row-locked PostgreSQL function so concurrent serverless invocations
-- cannot race past the daily cap.

create table if not exists public.ai_daily_usage (
  usage_date date primary key,
  request_count integer not null default 0 check (request_count >= 0),
  estimated_spend_cents integer not null default 0 check (estimated_spend_cents >= 0),
  updated_at timestamptz not null default timezone('utc', now())
);

comment on table public.ai_daily_usage is
  'Server-only daily UTC request and estimated spend ledger enforcing Gemini API intake limits.';

-- Lock down direct client access: only server-side service_role RPC calls may access this ledger.
alter table public.ai_daily_usage enable row level security;
alter table public.ai_daily_usage force row level security;

revoke all on table public.ai_daily_usage from anon, authenticated;

grant usage on schema public to service_role;
grant select, insert, update on table public.ai_daily_usage to service_role;

create or replace function public.reserve_ai_daily_budget(
  p_usage_date date,
  p_max_requests integer,
  p_max_spend_cents integer,
  p_request_cost_cents integer
)
returns table (
  allowed boolean,
  reason text,
  request_count integer,
  estimated_spend_cents integer
)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_row public.ai_daily_usage%rowtype;
begin
  if p_max_requests < 1 or p_max_spend_cents < 1 or p_request_cost_cents < 0 then
    raise exception 'Invalid AI budget guard parameters';
  end if;

  -- Create day bucket idempotently before acquiring row-level lock.
  insert into public.ai_daily_usage (usage_date, request_count, estimated_spend_cents)
  values (p_usage_date, 0, 0)
  on conflict (usage_date) do nothing;

  -- Serialize concurrent serverless instances for this UTC date until commit.
  select *
  into v_row
  from public.ai_daily_usage
  where usage_date = p_usage_date
  for update;

  if v_row.request_count + 1 > p_max_requests
    or v_row.estimated_spend_cents + p_request_cost_cents > p_max_spend_cents
  then
    return query
    select
      false as allowed,
      'daily_limit_reached'::text as reason,
      v_row.request_count,
      v_row.estimated_spend_cents;
    return;
  end if;

  update public.ai_daily_usage
  set
    request_count = v_row.request_count + 1,
    estimated_spend_cents = v_row.estimated_spend_cents + p_request_cost_cents,
    updated_at = timezone('utc', now())
  where usage_date = p_usage_date
  returning * into v_row;

  return query
  select
    true as allowed,
    null::text as reason,
    v_row.request_count,
    v_row.estimated_spend_cents;
end;
$$;

revoke all on function public.reserve_ai_daily_budget(date, integer, integer, integer)
  from public, anon, authenticated;

grant execute on function public.reserve_ai_daily_budget(date, integer, integer, integer)
  to service_role;
