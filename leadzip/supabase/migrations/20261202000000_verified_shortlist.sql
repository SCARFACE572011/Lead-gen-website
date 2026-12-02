create table if not exists public.website_check_observations (
  user_id uuid not null references auth.users(id) on delete cascade,
  website_hash text not null check (website_hash ~ '^[a-f0-9]{64}$'),
  website text not null check (octet_length(website) between 1 and 8192),
  checked_at timestamptz not null,
  result jsonb not null check (jsonb_typeof(result) = 'object'),
  primary key (user_id, website_hash)
);

alter table public.website_check_observations enable row level security;
revoke all on public.website_check_observations from public, anon, authenticated;
grant select on public.website_check_observations to authenticated;
grant select, insert, update on public.website_check_observations to service_role;

drop policy if exists "Read own website check observations" on public.website_check_observations;
create policy "Read own website check observations" on public.website_check_observations
  for select to authenticated using ((select auth.uid()) = user_id);

-- An older probe may finish writing after a newer one. Retain the latest observation.
create or replace function public.record_website_check_observation(
  p_user_id uuid,
  p_website_hash text,
  p_website text,
  p_checked_at timestamptz,
  p_result jsonb
) returns void
language sql
set search_path = ''
as $$
  insert into public.website_check_observations as current_observation
    (user_id, website_hash, website, checked_at, result)
  values (p_user_id, p_website_hash, p_website, p_checked_at, p_result)
  on conflict (user_id, website_hash) do update
    set checked_at = excluded.checked_at, result = excluded.result
    where current_observation.website = excluded.website and current_observation.checked_at < excluded.checked_at;
$$;

revoke all on function public.record_website_check_observation(uuid, text, text, timestamptz, jsonb)
  from public, anon, authenticated;
grant execute on function public.record_website_check_observation(uuid, text, text, timestamptz, jsonb)
  to service_role;

alter table public.leads add column if not exists opportunity_evidence jsonb;

-- Authenticated users can still save and edit ordinary lead fields. Evidence comes from the server cache.
create or replace function public.protect_lead_opportunity_evidence()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if current_user = 'service_role' or auth.role() = 'service_role' then
    return new;
  end if;
  if tg_op = 'INSERT' then
    if new.opportunity_evidence is null then return new; end if;
  elsif new.opportunity_evidence is not distinct from old.opportunity_evidence then
    return new;
  end if;
  raise exception 'Only server checks can set lead opportunity evidence.' using errcode = '42501';
end;
$$;

revoke all on function public.protect_lead_opportunity_evidence() from public, anon, authenticated;
drop trigger if exists protect_lead_opportunity_evidence on public.leads;
create trigger protect_lead_opportunity_evidence
  before insert or update on public.leads
  for each row execute function public.protect_lead_opportunity_evidence();
