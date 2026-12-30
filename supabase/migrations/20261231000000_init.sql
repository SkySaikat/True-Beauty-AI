-- V1 schema: docs/plan.md section 6. Users reach only their own rows; money and job tables are written by the server.

create table public.profiles (
  user_id uuid primary key references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  age_confirmed_at timestamptz,
  style_presentation text
);

create table public.consents (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  kind text not null check (kind in ('photo_on_device', 'photo_upload', 'vendor_sharing', 'memory', 'marketing')),
  policy_version text not null,
  granted_at timestamptz not null default now(),
  revoked_at timestamptz
);

create table public.scans (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  questionnaire jsonb not null default '{}',
  reading jsonb not null default '{}',
  season text,
  matching_tags text[] not null default '{}',
  unique (id, user_id)
);

create table public.memories (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  key text not null,
  value text not null,
  source text not null check (source in ('questionnaire', 'correction', 'feedback', 'chat')),
  scan_id uuid,
  -- the pair stops a row pointing at someone else's scan (foreign keys ignore row-level security)
  foreign key (scan_id, user_id) references public.scans (id, user_id) on delete set null (scan_id)
);

create table public.subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  provider text not null check (provider in ('stripe', 'apple', 'google')),
  provider_ref text not null unique,
  status text not null check (status in ('active', 'past_due', 'canceled')),
  period_start timestamptz not null,
  period_end timestamptz not null
);

create table public.payments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  provider text not null check (provider in ('stripe', 'apple', 'google')),
  provider_ref text not null unique,
  package_id text not null,
  amount_cents integer not null check (amount_cents >= 0),
  currency text not null,
  status text not null check (status in ('paid', 'refunded', 'disputed'))
);

create table public.generation_jobs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  -- nullable: deleting a scan must not delete the job that the ledger points at
  scan_id uuid,
  look_kind text not null,
  look_index integer not null,
  request_key text not null unique,
  paid_by text not null check (paid_by in ('allowance', 'credit')),
  status text not null default 'pending' check (status in ('pending', 'processing', 'completed', 'failed')),
  provider_request_id text,
  attempts integer not null default 0 check (attempts >= 0),
  photo_path text,
  photo_expires_at timestamptz,
  output_path text,
  error text,
  completed_at timestamptz,
  foreign key (scan_id, user_id) references public.scans (id, user_id) on delete set null (scan_id)
);

create table public.credit_ledger (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  delta integer not null check (delta <> 0),
  reason text not null check (reason in ('purchase', 'generation', 'refund', 'redo')),
  payment_id uuid references public.payments (id),
  job_id uuid references public.generation_jobs (id),
  unique (job_id, reason),
  unique (payment_id, reason)
);

create table public.ai_usage (
  user_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  period_start timestamptz not null,
  kind text not null check (kind in ('image', 'message')),
  count integer not null default 0 check (count >= 0),
  primary key (user_id, period_start, kind)
);

create function public.reject_ledger_update() returns trigger
language plpgsql
set search_path = ''
as $$
begin
  raise exception 'credit_ledger is append-only';
end;
$$;

create trigger credit_ledger_append_only
before update on public.credit_ledger
for each row execute function public.reject_ledger_update();

-- profiles and ai_usage are already indexed on user_id by their primary keys
create index consents_user_id_idx on public.consents (user_id);
create index scans_user_id_created_at_idx on public.scans (user_id, created_at desc);
create index scans_matching_tags_idx on public.scans using gin (matching_tags);
create index memories_user_id_idx on public.memories (user_id);
create index subscriptions_user_id_idx on public.subscriptions (user_id);
create index payments_user_id_idx on public.payments (user_id);
create index generation_jobs_user_id_idx on public.generation_jobs (user_id);
create index credit_ledger_user_id_idx on public.credit_ledger (user_id);

alter table public.profiles enable row level security;
alter table public.consents enable row level security;
alter table public.scans enable row level security;
alter table public.memories enable row level security;
alter table public.subscriptions enable row level security;
alter table public.payments enable row level security;
alter table public.generation_jobs enable row level security;
alter table public.credit_ledger enable row level security;
alter table public.ai_usage enable row level security;

-- Explicit grants: do not depend on the project's default privileges.
revoke all on
  public.profiles, public.consents, public.scans, public.memories, public.subscriptions,
  public.payments, public.generation_jobs, public.credit_ledger, public.ai_usage
from anon, authenticated;

grant select, insert, update on public.profiles to authenticated;
-- a consent row is evidence: the user may withdraw it, never rewrite what they agreed to
grant select, insert on public.consents to authenticated;
grant update (revoked_at) on public.consents to authenticated;
grant select, insert, update, delete on public.scans, public.memories to authenticated;
grant select on
  public.subscriptions, public.payments, public.generation_jobs, public.credit_ledger, public.ai_usage
to authenticated;

grant all on
  public.profiles, public.consents, public.scans, public.memories, public.subscriptions,
  public.payments, public.generation_jobs, public.credit_ledger, public.ai_usage
to service_role;

create policy "read own" on public.profiles for select to authenticated using ((select auth.uid()) = user_id);
create policy "add own" on public.profiles for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "change own" on public.profiles for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

create policy "read own" on public.consents for select to authenticated using ((select auth.uid()) = user_id);
create policy "add own" on public.consents for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "change own" on public.consents for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

create policy "read own" on public.scans for select to authenticated using ((select auth.uid()) = user_id);
create policy "add own" on public.scans for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "change own" on public.scans for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "remove own" on public.scans for delete to authenticated using ((select auth.uid()) = user_id);

create policy "read own" on public.memories for select to authenticated using ((select auth.uid()) = user_id);
create policy "add own" on public.memories for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "change own" on public.memories for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "remove own" on public.memories for delete to authenticated using ((select auth.uid()) = user_id);

create policy "read own" on public.subscriptions for select to authenticated using ((select auth.uid()) = user_id);
create policy "read own" on public.payments for select to authenticated using ((select auth.uid()) = user_id);
create policy "read own" on public.generation_jobs for select to authenticated using ((select auth.uid()) = user_id);
create policy "read own" on public.credit_ledger for select to authenticated using ((select auth.uid()) = user_id);
create policy "read own" on public.ai_usage for select to authenticated using ((select auth.uid()) = user_id);
