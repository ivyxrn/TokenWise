# Supabase Setup for TokenWise Persistent Reports

TokenWise stores immutable cost report snapshots in `public.reports` and validates guest sharing tokens strictly on the Next.js server. Direct browser reads and writes from `anon` or `authenticated` roles are blocked by Row Level Security (RLS) and missing table grants.

## 1. Environment variables

Configure these server-only values in `.env.local` (never prefix `SUPABASE_SERVICE_ROLE_KEY` with `NEXT_PUBLIC_`):

```bash
# Root Supabase project URL only (do NOT append /rest/v1/)
SUPABASE_URL=https://your-project-ref.supabase.co
SUPABASE_SERVICE_ROLE_KEY=your_supabase_service_role_key
```

Optional rate-limit and AI daily budget overrides:

```bash
REPORT_CREATE_RATE_LIMIT_PER_MIN=10
REPORT_READ_RATE_LIMIT_PER_MIN=30
AI_INTAKE_DAILY_LIMIT=50
AI_INTAKE_DAILY_BUDGET_CENTS=500
```

## 2. Apply the migrations

Apply all SQL migrations in order to your Supabase project:
1. [202612170001_create_reports_table.sql](./migrations/202612170001_create_reports_table.sql)
2. [202612200001_grant_service_role_reports.sql](./migrations/202612200001_grant_service_role_reports.sql)
3. [202612200002_create_ai_daily_usage.sql](./migrations/202612200002_create_ai_daily_usage.sql)

### Option A: Supabase CLI

```bash
supabase link --project-ref your-project-ref
supabase db push
```

### Option B: Supabase Dashboard SQL Editor

1. Open your Supabase project -> **SQL Editor**.
2. Run `supabase/migrations/202612170001_create_reports_table.sql` (if not already applied).
3. Run `supabase/migrations/202612200001_grant_service_role_reports.sql` (if not already applied).
4. Run `supabase/migrations/202612200002_create_ai_daily_usage.sql` to create `public.ai_daily_usage` and `public.reserve_ai_daily_budget`.
5. Verify in **Authentication -> Policies** (or **Database -> Tables**) that both `public.reports` and `public.ai_daily_usage` have RLS enabled (`force row level security`), no public policies for `anon`/`authenticated`, and explicit privileges granted to `service_role`.

## 3. Verify persistence status

Once configured, `POST /api/reports` persists snapshots and `/report/[id]?token=...` loads them without recalculating against future `MODEL_CATALOG` updates.
