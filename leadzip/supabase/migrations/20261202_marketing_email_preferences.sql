-- One auditable, explicit product email preference per account.
-- Existing accounts get no row. All access is through an authenticated API.
create table if not exists public.marketing_email_preferences (
  user_id uuid primary key references auth.users(id) on delete cascade,
  email text,
  opted_in_at timestamptz,
  consent_source text check (consent_source in ('signup', 'settings')),
  consent_version text,
  -- Retain the last grant on suppression. Address changes also suppress it.
  suppressed_at timestamptz,
  check (
    (opted_in_at is null and consent_source is null and consent_version is null and suppressed_at is not null)
    or (opted_in_at is not null and email is not null and consent_source is not null and consent_version is not null)
  )
);

alter table public.marketing_email_preferences enable row level security;
revoke all on public.marketing_email_preferences from public, anon, authenticated, service_role;
grant select on public.marketing_email_preferences to service_role;

create or replace function public.set_marketing_email_preference(
  p_user_id uuid,
  p_email text,
  p_subscribed boolean,
  p_source text,
  p_consent_version text
) returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_email text;
  v_confirmed_at timestamptz;
begin
  -- Serialize preference changes with Auth email changes. The address observed
  -- by the API must still be the current confirmed address when granting consent.
  select nullif(lower(btrim(email)), ''), email_confirmed_at
    into v_email, v_confirmed_at
    from auth.users
    where id = p_user_id
    for update;

  if not found then
    return false;
  end if;

  if p_subscribed then
    if v_confirmed_at is null or v_email is null or v_email is distinct from p_email then
      return false;
    end if;

    insert into public.marketing_email_preferences as current_preference
      (user_id, email, opted_in_at, consent_source, consent_version)
    values (p_user_id, v_email, statement_timestamp(), p_source, p_consent_version)
    on conflict (user_id) do update
      set email = excluded.email,
          opted_in_at = excluded.opted_in_at,
          consent_source = excluded.consent_source,
          consent_version = excluded.consent_version,
          suppressed_at = null
      where current_preference.suppressed_at is not null
         or current_preference.email is distinct from excluded.email
         or current_preference.consent_version is distinct from excluded.consent_version;
  else
    insert into public.marketing_email_preferences as current_preference
      (user_id, email, suppressed_at)
    values (p_user_id, v_email, statement_timestamp())
    on conflict (user_id) do update
      set suppressed_at = excluded.suppressed_at
      where current_preference.suppressed_at is null;
  end if;

  return p_subscribed;
end;
$$;

revoke all on function public.set_marketing_email_preference(uuid, text, boolean, text, text)
  from public, anon, authenticated;
grant execute on function public.set_marketing_email_preference(uuid, text, boolean, text, text)
  to service_role;

create or replace function public.suppress_marketing_email_on_address_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.marketing_email_preferences
    set suppressed_at = statement_timestamp()
    where user_id = new.id and suppressed_at is null;
  return new;
end;
$$;

revoke all on function public.suppress_marketing_email_on_address_change()
  from public, anon, authenticated;
drop trigger if exists suppress_marketing_email_on_address_change on auth.users;
create trigger suppress_marketing_email_on_address_change
  after update of email on auth.users
  for each row
  when (lower(btrim(old.email)) is distinct from lower(btrim(new.email)))
  execute function public.suppress_marketing_email_on_address_change();
