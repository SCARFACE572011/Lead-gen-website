-- Read-only aggregate for the Dec 11–17 Google Ads pilot (Eastern time).
-- Only signups with the pilot acquisition label enter the cohort.
with cohort as (
  select id, created_at
  from auth.users
  where raw_user_meta_data ->> 'leadzipp_acquisition_campaign' = 'web_design_no_website_us_pilot'
    and created_at >= timestamptz '2026-12-11 00:00:00 America/New_York'
    and created_at < timestamptz '2026-12-18 00:00:00 America/New_York'
), outcomes as (
  select
    c.created_at <= now() - interval '24 hours' as matured,
    (
      exists (
        select 1
        from public.web_design_pilot_activations a
        where a.user_id = c.id
          and a.first_nonempty_at >= c.created_at
          and a.first_nonempty_at < c.created_at + interval '24 hours'
      ) or exists (
        -- Keep counting usable searches recorded by the existing history path.
        select 1
        from public.search_history h
        where h.user_id = c.id and h.result_count > 0
          and h.created_at >= c.created_at
          and h.created_at < c.created_at + interval '24 hours'
      )
    ) as activated,
    exists (
      -- This counts retained saved rows. A lead deleted later is absent.
      select 1
      from public.leads l
      where l.user_id = c.id
        and l.created_at >= c.created_at
        and l.created_at < c.created_at + interval '24 hours'
    ) as saved_lead,
    exists (
      -- Subscription status is a proxy. Verify collected payments in Stripe.
      select 1
      from public.subscriptions s
      where s.user_id = c.id and s.status = 'active'
        and s.plan in ('pro', 'agency')
        and nullif(s.stripe_subscription_id, '') is not null
    ) as active_stripe_linked_plan
  from cohort c
)
select
  count(*) as pilot_signups,
  count(*) filter (where activated) as recorded_activations_within_24h,
  count(*) filter (where saved_lead) as retained_saves_within_24h,
  count(*) filter (where matured) as matured_signups,
  count(*) filter (where matured and activated) as matured_activations_within_24h,
  count(*) filter (where matured and saved_lead) as matured_retained_saves_within_24h,
  count(*) filter (where matured and activated and saved_lead) as matured_searched_and_saved,
  count(*) filter (where active_stripe_linked_plan) as active_stripe_linked_plan_accounts
from outcomes;
