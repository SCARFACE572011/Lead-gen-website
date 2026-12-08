alter table public.saved_searches
  add column if not exists alert_cadence text not null default 'daily'
    check (alert_cadence in ('daily', 'weekly')),
  add column if not exists weekly_enabled_at timestamptz;

-- The existing active-alert entitlement still applies to both frequencies.
create or replace function public.set_saved_search_weekly_start()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if not new.alert_enabled or new.alert_cadence <> 'weekly' then
    new.weekly_enabled_at := null;
  elsif tg_op = 'INSERT' then
    new.weekly_enabled_at := now();
  elsif old.alert_enabled and old.alert_cadence = 'weekly' then
    new.weekly_enabled_at := coalesce(old.weekly_enabled_at, now());
  else
    new.weekly_enabled_at := now();
  end if;
  return new;
end;
$$;

revoke all on function public.set_saved_search_weekly_start() from public, anon, authenticated;

create or replace trigger set_saved_search_weekly_start
  before insert or update on public.saved_searches
  for each row execute function public.set_saved_search_weekly_start();

create table if not exists public.saved_territory_state (
  search_id uuid primary key references public.saved_searches(id) on delete cascade,
  version integer not null default 0,
  source text,
  completed_at timestamptz,
  listings jsonb not null default '{}' check (jsonb_typeof(listings) = 'object'),
  weekly_claim uuid,
  weekly_claim_until timestamptz,
  weekly_last_sent_at timestamptz,
  weekly_cursor_at timestamptz
);

create table if not exists public.saved_territory_events (
  id uuid primary key default gen_random_uuid(),
  search_id uuid not null references public.saved_searches(id) on delete cascade,
  source text not null,
  lead_id text not null,
  event_key text not null,
  event jsonb not null check (jsonb_typeof(event) = 'object'),
  observed_at timestamptz not null,
  dismissed_at timestamptz,
  unique (search_id, source, lead_id, event_key)
);

create index if not exists saved_territory_events_feed_idx
  on public.saved_territory_events (search_id, observed_at desc, id)
  where dismissed_at is null;

alter table public.saved_territory_state enable row level security;
alter table public.saved_territory_events enable row level security;
revoke all on public.saved_territory_state, public.saved_territory_events from public, anon, authenticated;
grant select, insert, update on public.saved_territory_state, public.saved_territory_events to service_role;

-- The baseline and its changes are a single write. Another refresh can win the
-- version, but a slower refresh cannot overwrite a newer comparison.
create or replace function public.commit_saved_territory_snapshot(
  p_search_id uuid, p_user_id uuid, p_version integer, p_source text,
  p_observed_at timestamptz, p_listings jsonb, p_events jsonb
) returns boolean
language plpgsql
set search_path = ''
as $$
begin
  insert into public.saved_territory_state (search_id)
    select id from public.saved_searches where id = p_search_id and user_id = p_user_id
    on conflict do nothing;

  update public.saved_territory_state st
    set version = st.version + 1, source = p_source, completed_at = p_observed_at, listings = p_listings
    where st.search_id = p_search_id and st.version = p_version
      and (st.completed_at is null or st.completed_at < p_observed_at)
      and exists (select 1 from public.saved_searches ss where ss.id = st.search_id and ss.user_id = p_user_id);
  if not found then return false; end if;

  insert into public.saved_territory_events (search_id, source, lead_id, event_key, event, observed_at)
    select p_search_id, p_source, event->>'leadId', event->>'key', event - 'leadId' - 'key', p_observed_at
    from jsonb_array_elements(p_events) event
    on conflict (search_id, source, lead_id, event_key) do nothing;
  return true;
end;
$$;

create or replace function public.read_saved_territory_updates(
  p_user_id uuid, p_search_id uuid, p_after timestamptz, p_limit integer
) returns jsonb
language sql stable
set search_path = ''
as $$
  with searches as (
    select ss.id, ss.name, st.source, st.completed_at
      from public.saved_searches ss
      left join public.saved_territory_state st on st.search_id = ss.id
      where ss.user_id = p_user_id and (p_search_id is null or ss.id = p_search_id)
  ), visible as (
    select e.id, e.search_id, e.observed_at, e.event, ss.name
      from searches ss
      join public.saved_territory_events e on e.search_id = ss.id and e.source = ss.source
      where e.dismissed_at is null and e.observed_at >= now() - interval '45 days'
        and (p_after is null or e.observed_at > p_after)
        and not exists (
          select 1 from public.leads l
            where l.user_id = p_user_id and l.id::text = e.lead_id
              and (coalesce(l.status, 'new') <> 'new' or coalesce(l.pipeline_stage, 'new') <> 'new')
        )
  ), limited as (
    select * from visible order by observed_at desc, id limit least(greatest(p_limit, 0), 50)
  )
  select jsonb_build_object(
    'count', (select count(*) from visible),
    'updates', coalesce((
      select jsonb_agg(event || jsonb_build_object(
        'id', id, 'searchId', search_id, 'territoryName', name, 'observedAt', observed_at
      ) order by observed_at desc, id) from limited
    ), '[]'::jsonb),
    'completedAt', (
      select coalesce(jsonb_object_agg(id, completed_at), '{}'::jsonb) from searches where completed_at is not null
    )
  );
$$;

create or replace function public.claim_saved_territory_weekly_email(
  p_search_id uuid, p_user_id uuid, p_claim uuid, p_week_start timestamptz
) returns boolean
language plpgsql
set search_path = ''
as $$
begin
  update public.saved_territory_state st
    set weekly_claim = p_claim, weekly_claim_until = now() + interval '10 minutes'
    where st.search_id = p_search_id
      and (st.weekly_last_sent_at is null or st.weekly_last_sent_at < p_week_start)
      and (st.weekly_claim_until is null or st.weekly_claim_until <= now())
      and exists (
        select 1 from public.saved_searches ss
          where ss.id = st.search_id and ss.user_id = p_user_id and ss.alert_enabled
            and ss.alert_cadence = 'weekly' and ss.weekly_enabled_at is not null
      );
  return found;
end;
$$;

revoke all on function public.commit_saved_territory_snapshot(uuid, uuid, integer, text, timestamptz, jsonb, jsonb)
  from public, anon, authenticated;
revoke all on function public.read_saved_territory_updates(uuid, uuid, timestamptz, integer)
  from public, anon, authenticated;
revoke all on function public.claim_saved_territory_weekly_email(uuid, uuid, uuid, timestamptz)
  from public, anon, authenticated;
grant execute on function public.commit_saved_territory_snapshot(uuid, uuid, integer, text, timestamptz, jsonb, jsonb)
  to service_role;
grant execute on function public.read_saved_territory_updates(uuid, uuid, timestamptz, integer)
  to service_role;
grant execute on function public.claim_saved_territory_weekly_email(uuid, uuid, uuid, timestamptz)
  to service_role;
