-- ============================================================================
-- LCL Ops — always-fresh data.  Run once in the Supabase SQL editor of the
-- LIVE project. Safe to re-run.
--
-- 1. Stamps `updated_at` on EVERY save (it was only set when a row was first
--    created). The app then asks "what changed since I last looked?" every
--    30 seconds and whenever it comes back to the foreground — a tiny request
--    instead of re-downloading ~12MB of jobs.
-- 2. Puts prospects, leads, letting agents and engineer recruits on the live
--    (realtime) feed alongside jobs/clients/engineers.
-- ============================================================================

create or replace function public.lcl_touch_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end $$;

do $$
declare
  t text;
begin
  foreach t in array array[
    'jobs', 'clients', 'engineers', 'app_settings', 'tasks',
    'prospects', 'leads', 'letting_agents', 'engineer_recruits'
  ] loop
    if exists (
      select 1 from information_schema.columns
      where table_schema = 'public' and table_name = t and column_name = 'updated_at'
    ) then
      execute format('drop trigger if exists lcl_touch_updated_at on public.%I', t);
      execute format(
        'create trigger lcl_touch_updated_at before insert or update on public.%I
           for each row execute function public.lcl_touch_updated_at()', t);
      execute format('create index if not exists %I on public.%I (updated_at)', t || '_updated_at_idx', t);
      raise notice 'updated_at trigger on %', t;
    else
      raise notice '% has no updated_at column (or does not exist) — skipped', t;
    end if;
  end loop;

  foreach t in array array['prospects', 'leads', 'letting_agents', 'engineer_recruits'] loop
    if to_regclass('public.' || t) is not null then
      begin
        execute format('alter publication supabase_realtime add table public.%I', t);
        raise notice 'added % to realtime', t;
      exception when duplicate_object then
        raise notice '% already on realtime — skipped', t;
      end;
    end if;
  end loop;
end $$;

-- Lets the app confirm this script has been run before it relies on
-- "changed since" queries instead of full downloads.
create or replace function public.lcl_fresh_ready()
returns boolean language sql stable as $$ select true $$;
grant execute on function public.lcl_fresh_ready() to authenticated;

-- Check: every table listed should show the trigger.
select event_object_table as table_with_trigger
from information_schema.triggers
where trigger_name = 'lcl_touch_updated_at'
group by event_object_table
order by 1;
