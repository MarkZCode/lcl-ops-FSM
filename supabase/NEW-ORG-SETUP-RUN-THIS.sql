-- ============================================================================
-- LCL Ops — full database setup for the NEW Supabase project.
-- Run ONCE in the new project's SQL editor, on an empty project. Safe to re-run.
-- Recreates: every table, security rules (signed-in only, engineers refused),
-- live updates, change stamps, the freshness check and the job-files bucket.
-- Data, files and logins are copied across afterwards by script.
-- ============================================================================

-- 1. Document tables (id + JSON + change stamp) -----------------------------
do $$
declare t text;
begin
  foreach t in array array[
    'clients','jobs','engineers','app_settings','tasks',
    'prospects','leads','cold_leads','letting_agents','engineer_recruits'
  ] loop
    execute format('create table if not exists public.%I (
      id text primary key,
      data jsonb not null,
      updated_at timestamptz not null default now()
    )', t);
    execute format('create index if not exists %I on public.%I (updated_at)', t || '_updated_at_idx', t);
  end loop;
end $$;

-- 2. Email tables ------------------------------------------------------------
create table if not exists public.email_sends (
  id             text primary key,
  to_email       text not null,
  subject        text,
  status         text not null,
  sent_at        timestamptz not null default now(),
  sent_by        uuid,
  message_id     text,
  prospect_id    text,
  campaign_label text,
  error          text,
  replied_at     timestamptz,
  reply_snippet  text,
  data           jsonb not null default '{}'::jsonb
);
create index if not exists email_sends_to_email_idx on public.email_sends (lower(to_email));
create index if not exists email_sends_sent_at_idx  on public.email_sends (sent_at desc);
create index if not exists email_sends_prospect_idx on public.email_sends (prospect_id);

create table if not exists public.email_queue (
  id                text primary key,
  to_email          text not null,
  subject           text,
  body              text,
  body_text         text,
  body_html         text,
  from_name         text,
  reply_to          text,
  bcc               text,
  prospect_id       text,
  campaign_label    text,
  parent_send_id    text,
  step_index        int not null default 1,
  scheduled_for     timestamptz not null default now(),
  status            text not null default 'pending',
  sent_at           timestamptz,
  sent_send_id      text,
  cancelled_reason  text,
  failure_reason    text,
  error             text,
  created_by        uuid,
  created_at        timestamptz not null default now(),
  data              jsonb not null default '{}'::jsonb
);
create index if not exists email_queue_due_idx      on public.email_queue (scheduled_for) where status = 'pending';
create index if not exists email_queue_prospect_idx on public.email_queue (prospect_id) where status = 'pending';
create index if not exists email_queue_status_idx   on public.email_queue (status, scheduled_for desc);

-- 3. Push notifications ------------------------------------------------------
create table if not exists public.push_subscriptions (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references auth.users(id) on delete cascade,
  endpoint    text not null unique,
  p256dh      text not null,
  auth        text not null,
  user_agent  text,
  created_at  timestamptz not null default now()
);
create index if not exists push_subscriptions_user_idx on public.push_subscriptions (user_id);

-- 4. Change stamps (every save updates updated_at) ---------------------------
create or replace function public.lcl_touch_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end $$;

do $$
declare t text;
begin
  foreach t in array array[
    'clients','jobs','engineers','app_settings','tasks',
    'prospects','leads','cold_leads','letting_agents','engineer_recruits'
  ] loop
    execute format('drop trigger if exists lcl_touch_updated_at on public.%I', t);
    execute format('create trigger lcl_touch_updated_at before insert or update on public.%I
                    for each row execute function public.lcl_touch_updated_at()', t);
  end loop;
end $$;

create or replace function public.lcl_fresh_ready()
returns boolean language sql stable as $$ select true $$;
grant execute on function public.lcl_fresh_ready() to authenticated;

-- 5. Security: signed-in users only; engineer logins refused -----------------
do $$
declare t text;
begin
  foreach t in array array[
    'clients','jobs','engineers','app_settings','tasks',
    'prospects','leads','cold_leads','letting_agents','engineer_recruits',
    'email_sends','email_queue'
  ] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists "auth all %s" on public.%I', t, t);
    execute format('create policy "auth all %s" on public.%I for all to authenticated using (true) with check (true)', t, t);
    execute format('drop policy if exists "no engineer logins" on public.%I', t);
    execute format(
      'create policy "no engineer logins" on public.%I as restrictive for all to authenticated '
      || 'using (coalesce(auth.jwt() -> ''app_metadata'' ->> ''role'', '''') <> ''engineer'') '
      || 'with check (coalesce(auth.jwt() -> ''app_metadata'' ->> ''role'', '''') <> ''engineer'')', t);
  end loop;
end $$;

alter table public.push_subscriptions enable row level security;
drop policy if exists "own push subscriptions" on public.push_subscriptions;
create policy "own push subscriptions" on public.push_subscriptions
  for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

-- 6. Live updates -------------------------------------------------------------
do $$
declare t text;
begin
  foreach t in array array['jobs','clients','engineers','app_settings','tasks'] loop
    execute format('alter table public.%I replica identity full', t);
  end loop;
  foreach t in array array[
    'jobs','clients','engineers','app_settings','tasks',
    'prospects','leads','letting_agents','engineer_recruits'
  ] loop
    begin
      execute format('alter publication supabase_realtime add table public.%I', t);
    exception when duplicate_object then null;
    end;
  end loop;
end $$;

-- 7. File storage: public bucket for certificates and photos -----------------
insert into storage.buckets (id, name, public)
values ('job-files', 'job-files', true)
on conflict (id) do nothing;

drop policy if exists "authed write job-files"  on storage.objects;
drop policy if exists "authed update job-files" on storage.objects;
drop policy if exists "authed delete job-files" on storage.objects;
create policy "authed write job-files"  on storage.objects for insert to authenticated with check (bucket_id = 'job-files');
create policy "authed update job-files" on storage.objects for update to authenticated using (bucket_id = 'job-files');
create policy "authed delete job-files" on storage.objects for delete to authenticated using (bucket_id = 'job-files');

drop policy if exists "no engineer file writes"  on storage.objects;
drop policy if exists "no engineer file changes" on storage.objects;
drop policy if exists "no engineer file deletes" on storage.objects;
create policy "no engineer file writes"  on storage.objects as restrictive for insert to authenticated
  with check (coalesce(auth.jwt() -> 'app_metadata' ->> 'role', '') <> 'engineer');
create policy "no engineer file changes" on storage.objects as restrictive for update to authenticated
  using (coalesce(auth.jwt() -> 'app_metadata' ->> 'role', '') <> 'engineer');
create policy "no engineer file deletes" on storage.objects as restrictive for delete to authenticated
  using (coalesce(auth.jwt() -> 'app_metadata' ->> 'role', '') <> 'engineer');

notify pgrst, 'reload schema';

-- Check: should list 12 tables with RLS on.
select count(*) as tables_with_security
from pg_tables where schemaname = 'public' and rowsecurity;
