-- Calendar dates preserve the owner's intended day across time zones. The
-- revision changes on every edit, including clearing a reminder.
alter table public.leads
  add column if not exists follow_up_due_on date,
  add column if not exists follow_up_revision uuid;

create index if not exists leads_user_follow_up_due_on_idx
  on public.leads (user_id, follow_up_due_on, id)
  where follow_up_due_on is not null;
