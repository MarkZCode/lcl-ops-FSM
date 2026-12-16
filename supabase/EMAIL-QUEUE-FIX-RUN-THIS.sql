-- ============================================================================
-- LCL Ops — fix the email queue so campaigns can be queued again.
-- Run once in the Supabase SQL editor of the LIVE project. Safe to re-run,
-- keeps every existing row (the 2,793 August sends stay exactly as they are).
--
-- Why: the live email_queue table has an older layout (body_text, with
-- from_name / reply_to / bcc tucked inside `data`). The app now writes real
-- columns, so queuing failed with "Could not find the 'bcc' column".
-- ============================================================================

alter table public.email_queue
  add column if not exists body             text,
  add column if not exists from_name        text,
  add column if not exists reply_to         text,
  add column if not exists bcc              text,
  add column if not exists parent_send_id   text,
  add column if not exists sent_send_id     text,
  add column if not exists cancelled_reason text,
  add column if not exists failure_reason   text,
  add column if not exists created_by       uuid;

-- Old layout columns must not block new rows.
do $$
declare c text;
begin
  foreach c in array array['body_text', 'body_html', 'error'] loop
    if exists (select 1 from information_schema.columns
               where table_schema = 'public' and table_name = 'email_queue' and column_name = c) then
      execute format('alter table public.email_queue alter column %I drop not null', c);
    end if;
  end loop;
end $$;

-- Bring old rows across so history and the Email log keep reading correctly.
update public.email_queue set
  body              = coalesce(body, body_text),
  from_name         = coalesce(from_name, data->>'from_name'),
  reply_to          = coalesce(reply_to, data->>'reply_to'),
  bcc               = coalesce(bcc, data->>'bcc'),
  parent_send_id    = coalesce(parent_send_id, data->>'parent_send_id'),
  sent_send_id      = coalesce(sent_send_id, data->>'sent_send_id'),
  cancelled_reason  = coalesce(cancelled_reason, data->>'cancelled_reason'),
  failure_reason    = coalesce(failure_reason, data->>'failure_reason', error),
  created_by        = coalesce(created_by, nullif(data->>'created_by', '')::uuid)
where body is null;

-- Tell the API to pick up the new columns straight away.
notify pgrst, 'reload schema';

select count(*) as rows_in_queue,
       count(*) filter (where body is not null) as rows_with_body
from public.email_queue;
