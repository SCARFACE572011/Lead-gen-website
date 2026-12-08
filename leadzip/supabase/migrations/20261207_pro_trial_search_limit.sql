-- Set the Pro trial allowance to five live searches over the existing trial period.
-- Keep the reservation function's grants and existing usage counters intact.

create or replace function public.reserve_live_search(uid uuid)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  caller_id uuid := auth.uid();
  requested_id uuid := coalesce(caller_id, uid);
  subject_id uuid := requested_id;
  account_plan text := 'free';
  account_role text := 'user';
  account_status text := 'active';
  account_email text;
  account_is_platform_admin boolean := false;
  workspace_id_value uuid;
  workspace_owner_id uuid;
  owner_plan text;
  owner_role text;
  owner_status text;
  owner_email text;
  owner_is_platform_admin boolean := false;
  owner_subscription_active boolean := false;
  own_subscription_plan text;
  subscription_status_value text;
  subscription_period_start timestamptz;
  monthly_limit integer := 25;
  daily_limit integer := 25;
  current_month integer := 0;
  current_day integer := 0;
  utc_today date := (now() at time zone 'utc')::date;
  utc_month date := date_trunc('month', now() at time zone 'utc')::date;
begin
  if requested_id is null then
    return jsonb_build_object('allowed', false, 'reason', 'unauthorized');
  end if;

  select
    coalesce(plan, 'free'),
    coalesce(role, 'user'),
    coalesce(status, 'active'),
    email,
    workspace_id
  into account_plan, account_role, account_status, account_email, workspace_id_value
  from public.users_profile
  where id = requested_id;

  if not found or account_status <> 'active' then
    return jsonb_build_object('allowed', false, 'reason', 'inactive');
  end if;

  account_is_platform_admin := account_role = 'admin' and exists (
    select 1 from public.admin_allowlist
    where lower(admin_allowlist.email) = lower(account_email)
  );

  -- Profile.plan is a denormalized display value, never billing authority.
  -- Every non-owner resolves from a currently active subscription or Free.
  if not account_is_platform_admin then
    own_subscription_plan := null;
    select plan into own_subscription_plan
    from public.subscriptions
    where user_id = requested_id
      and status in ('active', 'trialing')
      and plan in ('pro', 'agency')
    order by updated_at desc
    limit 1;
    account_plan := coalesce(own_subscription_plan, 'free');
    account_role := 'user';
  end if;

  -- Agency allowances belong to the workspace owner and are shared by every
  -- seat. A stale inherited `plan=agency` on a member is never trusted if the
  -- owner no longer has an active Agency entitlement.
  if workspace_id_value is not null
     and not account_is_platform_admin
     and exists (
       select 1 from public.workspace_members
       where workspace_id = workspace_id_value and user_id = requested_id
     ) then
    select owner_id into workspace_owner_id
    from public.workspaces
    where id = workspace_id_value;

    if workspace_owner_id is not null then
      select
        coalesce(plan, 'free'),
        coalesce(role, 'user'),
        coalesce(status, 'active'),
        email
      into owner_plan, owner_role, owner_status, owner_email
      from public.users_profile
      where id = workspace_owner_id;

      select exists (
        select 1 from public.subscriptions
        where user_id = workspace_owner_id
          and plan = 'agency'
          and status in ('active', 'trialing')
      ) into owner_subscription_active;

      owner_is_platform_admin := owner_status = 'active'
        and owner_role = 'admin'
        and exists (
          select 1 from public.admin_allowlist
          where lower(admin_allowlist.email) = lower(owner_email)
        );

      if owner_status = 'active'
         and (owner_is_platform_admin or (owner_plan = 'agency' and owner_subscription_active)) then
        subject_id := workspace_owner_id;
        account_plan := 'agency';
      else
        -- Restore the member's own paid entitlement, if one exists; otherwise
        -- use Free. This prevents an expired workspace from granting Agency.
        select plan into own_subscription_plan
        from public.subscriptions
        where user_id = requested_id
          and status in ('active', 'trialing')
          and plan in ('pro', 'agency')
        order by updated_at desc
        limit 1;

        subject_id := requested_id;
        account_plan := coalesce(own_subscription_plan, 'free');
        account_role := 'user';
      end if;
    elsif workspace_id_value is not null then
      -- A dangling workspace link must not preserve a copied Agency plan.
      select plan into own_subscription_plan
      from public.subscriptions
      where user_id = requested_id
        and status in ('active', 'trialing')
        and plan in ('pro', 'agency')
      order by updated_at desc
      limit 1;

      subject_id := requested_id;
      account_plan := coalesce(own_subscription_plan, 'free');
      account_role := 'user';
    end if;
  elsif workspace_id_value is not null and not account_is_platform_admin then
    -- A forged/stale profile workspace UUID without a matching membership row
    -- never inherits the copied Agency plan.
    select plan into own_subscription_plan
    from public.subscriptions
    where user_id = requested_id
      and status in ('active', 'trialing')
      and plan in ('pro', 'agency')
    order by updated_at desc
    limit 1;
    subject_id := requested_id;
    account_plan := coalesce(own_subscription_plan, 'free');
    account_role := 'user';
  end if;

  if account_is_platform_admin then
    return jsonb_build_object(
      'allowed', true,
      'reason', null,
      'plan', 'agency',
      'subjectUserId', subject_id,
      'monthlyUsed', 0,
      'monthlyLimit', null,
      'dailyUsed', 0,
      'dailyLimit', null
    );
  elsif account_plan = 'agency' then
    monthly_limit := 300;
    daily_limit := 150;
  elsif account_plan = 'pro' then
    monthly_limit := 100;
    daily_limit := 50;
  else
    account_plan := 'free';
    monthly_limit := 25;
    daily_limit := 25;
  end if;

  -- Trials remain genuinely useful, but do not expose a full month of paid
  -- provider spend before the first invoice: Pro gets 5 live searches and
  -- Agency gets 75 pooled live searches during its seven-day trial.
  select status, current_period_start
  into subscription_status_value, subscription_period_start
  from public.subscriptions
  where user_id = subject_id
    and status in ('active', 'trialing')
  order by updated_at desc
  limit 1;

  if subscription_status_value = 'trialing' then
    if account_plan = 'agency' then
      monthly_limit := 75;
      daily_limit := 75;
    elsif account_plan = 'pro' then
      monthly_limit := 5;
      -- The trial total caps usage even if today's counter includes Free searches.
      daily_limit := null;
    end if;
  end if;

  -- Serialize allowance checks by billing subject. The existing usage row can
  -- be missing for legacy users, so create it before taking the row lock.
  perform pg_advisory_xact_lock(hashtextextended(subject_id::text, 1));
  insert into public.usage_limits (user_id)
  values (subject_id)
  on conflict (user_id) do nothing;

  -- Calendar-month rollover happens inside the reservation itself; no cron is
  -- required for a customer to regain their allowance.
  update public.usage_limits
  set
    searches_this_month = case
      when subscription_status_value = 'trialing'
           and subscription_period_start is not null
           and last_reset_at < subscription_period_start then 0
      when subscription_status_value is distinct from 'trialing'
           and date_trunc('month', last_reset_at at time zone 'utc')::date < utc_month then 0
      else searches_this_month
    end,
    exports_count = case
      when subscription_status_value = 'trialing'
           and subscription_period_start is not null
           and last_reset_at < subscription_period_start then 0
      when subscription_status_value is distinct from 'trialing'
           and date_trunc('month', last_reset_at at time zone 'utc')::date < utc_month then 0
      else exports_count
    end,
    last_reset_at = case
      when subscription_status_value = 'trialing'
           and subscription_period_start is not null
           and last_reset_at < subscription_period_start then now()
      when subscription_status_value is distinct from 'trialing'
           and date_trunc('month', last_reset_at at time zone 'utc')::date < utc_month then now()
      else last_reset_at
    end,
    searches_today = case
      when searches_today_date is distinct from utc_today then 0
      else searches_today
    end,
    searches_today_date = utc_today,
    updated_at = now()
  where user_id = subject_id;

  select searches_this_month, searches_today
  into current_month, current_day
  from public.usage_limits
  where user_id = subject_id
  for update;

  if current_month >= monthly_limit then
    return jsonb_build_object(
      'allowed', false,
      'reason', 'monthly',
      'plan', account_plan,
      'subjectUserId', subject_id,
      'monthlyUsed', current_month,
      'monthlyLimit', monthly_limit,
      'dailyUsed', current_day,
      'dailyLimit', daily_limit
    );
  end if;

  if current_day >= daily_limit then
    return jsonb_build_object(
      'allowed', false,
      'reason', 'daily',
      'plan', account_plan,
      'subjectUserId', subject_id,
      'monthlyUsed', current_month,
      'monthlyLimit', monthly_limit,
      'dailyUsed', current_day,
      'dailyLimit', daily_limit
    );
  end if;

  update public.usage_limits
  set
    searches_this_month = searches_this_month + 1,
    searches_today = searches_today + 1,
    updated_at = now()
  where user_id = subject_id
  returning searches_this_month, searches_today
  into current_month, current_day;

  return jsonb_build_object(
    'allowed', true,
    'reason', null,
    'plan', account_plan,
    'subjectUserId', subject_id,
    'monthlyUsed', current_month,
    'monthlyLimit', monthly_limit,
    'dailyUsed', current_day,
    'dailyLimit', daily_limit
  );
end;
$$;
