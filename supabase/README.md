# Supabase Setup for TokenWise Persistent Reports

TokenWise stores immutable cost report snapshots in `public.reports` and validates guest sharing tokens strictly on the Next.js server. Direct browser reads and writes from `anon` or `authenticated` roles are blocked by Row Level Security (RLS) and missing table grants.

## 1. Environment variables

Configure these server-only values in `.env.local` (never prefix `SUPABASE_SERVICE_ROLE_KEY` with `NEXT_PUBLIC_`):

```bash
SUPABASE_URL=https://your-project-ref.supabase.co
SUPABASE_SERVICE_ROLE_KEY=your_supabase_service_role_key
```

Optional rate-limit overrides:

```bash
REPORT_CREATE_RATE_LIMIT_PER_MIN=10
REPORT_READ_RATE_LIMIT_PER_MIN=30
```

## 2. Apply the migration

Apply [202612170001_create_reports_table.sql](./migrations/202612170001_create_reports_table.sql) to your Supabase project using either:

### Option A: Supabase CLI

```bash
supabase link --project-ref your-project-ref
supabase db push
```

### Option B: Supabase Dashboard SQL Editor

1. Open your Supabase project -> **SQL Editor**.
2. Paste the contents of `supabase/migrations/202612170001_create_reports_table.sql` and run it.
3. Verify in **Authentication -> Policies** (or **Database -> Tables**) that `public.reports` has RLS enabled (`force row level security`) with no public policies.

## 3. Verify persistence status

Once configured, `POST /api/reports` persists snapshots and `/report/[id]?token=...` loads them without recalculating against future `MODEL_CATALOG` updates.
