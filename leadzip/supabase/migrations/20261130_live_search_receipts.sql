-- A signed-in interactive search may restore its allowance when no usable
-- provider pool was delivered. The server keeps the receipt private and only
-- the service role may reserve or release a search through these wrappers.
-- The existing reserve_live_search function remains the entitlement authority.

create table if not exists public.live_search_receipts (
  id uuid primary key,
  actor_user_id uuid not null,
  subject_user_id uuid not null references public.users_profile(id) on delete cascade,
  monthly_reset_at timestamptz not null,
  daily_counter_date date not null,
  reservation jsonb not null,
  created_at timestamptz not null default now(),
  released_at timestamptz
);

alter table public.live_search_receipts enable row level security;
revoke all on public.live_search_receipts from public, anon, authenticated;

create index if not exists live_search_receipts_subject_created_idx
  on public.live_search_receipts (subject_user_id, created_at);

create or replace function public.reserve_refundable_live_search(uid uuid, p_receipt_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  existing public.live_search_receipts%rowtype;
  result jsonb;
  subject_id uuid;
begin
  if uid is null or p_receipt_id is null then
    return jsonb_build_object('allowed', false, 'reason', 'unauthorized');
  end if;

  -- A transport retry of the same reservation cannot charge it twice.
  perform pg_advisory_xact_lock(hashtextextended(p_receipt_id::text, 166));
  select * into existing from public.live_search_receipts where id = p_receipt_id;
  if found then
    if existing.actor_user_id is distinct from uid or existing.released_at is not null then
      return jsonb_build_object('allowed', false, 'reason', 'unauthorized');
    end if;
    return existing.reservation;
  end if;

  result := public.reserve_live_search(uid);
  -- A denied or unlimited (platform owner) reservation has no charge to restore.
  if (result ->> 'allowed') is distinct from 'true' or (result ->> 'monthlyLimit') is null then
    return result;
  end if;

  subject_id := (result ->> 'subjectUserId')::uuid;
  result := result || jsonb_build_object('receiptId', p_receipt_id);
  -- reserve_live_search still holds its billing-subject lock through commit.
  insert into public.live_search_receipts (
    id, actor_user_id, subject_user_id, monthly_reset_at, daily_counter_date, reservation
  )
  select p_receipt_id, uid, subject_id, u.last_reset_at, u.searches_today_date, result
  from public.usage_limits as u
  where u.user_id = subject_id;
  if not found then
    raise exception 'Could not record a charged live search receipt';
  end if;

  -- Receipts only serve requests still in flight and recent RPC retries.
  delete from public.live_search_receipts
  where subject_user_id = subject_id and created_at < now() - interval '7 days';
  return result;
end;
$$;

create or replace function public.release_live_search(p_receipt_id uuid)
returns boolean
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  receipt public.live_search_receipts%rowtype;
begin
  perform pg_advisory_xact_lock(hashtextextended(p_receipt_id::text, 166));
  select * into receipt from public.live_search_receipts where id = p_receipt_id;
  if not found then return false; end if;
  if receipt.released_at is not null then return true; end if;

  -- Match the lock used by reserve_live_search so mixed reservations and
  -- refunds on one Agency allowance serialize against the same counters.
  perform pg_advisory_xact_lock(hashtextextended(receipt.subject_user_id::text, 1));
  update public.live_search_receipts set released_at = now()
  where id = p_receipt_id and released_at is null;
  if not found then return false; end if;

  -- The counters may have rolled independently while the provider was busy.
  -- Undo only the day and monthly/trial buckets this receipt incremented.
  update public.usage_limits as u
  set searches_this_month = case when u.last_reset_at = receipt.monthly_reset_at
      then greatest(u.searches_this_month - 1, 0) else u.searches_this_month end,
    searches_today = case when u.searches_today_date = receipt.daily_counter_date
      then greatest(u.searches_today - 1, 0) else u.searches_today end
  where u.user_id = receipt.subject_user_id
    and (u.last_reset_at = receipt.monthly_reset_at or u.searches_today_date = receipt.daily_counter_date);
  return true;
end;
$$;

revoke all on function public.reserve_refundable_live_search(uuid, uuid) from public, anon, authenticated;
revoke all on function public.release_live_search(uuid) from public, anon, authenticated;
grant execute on function public.reserve_refundable_live_search(uuid, uuid) to service_role;
grant execute on function public.release_live_search(uuid) to service_role;
