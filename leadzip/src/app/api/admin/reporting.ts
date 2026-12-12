import type { SupabaseClient } from '@supabase/supabase-js'
import { getPlanPriceCents } from '@/lib/planPricing'

type ReportPage<T> = { data: T[] | null; count: number | null; error: unknown }

// A successful PostgREST response can still be a partial result. Each query
// must have a stable, unique order and request the exact count.
export async function readReportRows<T>(
  fetchPage: (from: number, to: number) => PromiseLike<ReportPage<T>>,
): Promise<T[]> {
  const rows: T[] = []
  for (;;) {
    const { data, count, error } = await fetchPage(rows.length, rows.length + 999)
    if (error || !data || count == null) throw new Error('Report query failed')
    rows.push(...data)
    if (rows.length === count) return rows
    if (!data.length || rows.length > count) throw new Error('Incomplete report')
  }
}

export async function savedCounts(db: SupabaseClient, ids: string[]) {
  const counts = new Map<string, number>()
  if (!ids.length) return counts
  const leads = await readReportRows((start, end) =>
    db.from('leads').select('user_id', { count: 'exact' })
      .in('user_id', ids).order('user_id').order('id').range(start, end)
  )
  for (const lead of leads) counts.set(lead.user_id, (counts.get(lead.user_id) ?? 0) + 1)
  return counts
}

export async function readSubscriptions(db: SupabaseClient) {
  // Profiles can exist without Stripe. Avoid a foreign-key embed, which also
  // drops subscriptions with a missing profile and fails on older schemas.
  const rows = await readReportRows((start, end) =>
    db.from('subscriptions')
      .select('id, user_id, stripe_customer_id, stripe_subscription_id, plan, status, current_period_start, current_period_end, created_at, updated_at', { count: 'exact' })
      .not('stripe_subscription_id', 'is', null)
      .order('created_at', { ascending: false }).order('id').range(start, end)
  )
  return rows.filter(row => isStripeLinked(row.stripe_subscription_id))
}

export function isStripeLinked(id: string | null) {
  return Boolean(id?.trim().match(/^sub_[a-zA-Z0-9_]+$/))
}

type Subscription = Awaited<ReturnType<typeof readSubscriptions>>[number]

// There is one subscription row per user. This is an estimate at current
// list prices, not a ledger of invoices, discounts, refunds or payments.
export function summarizeSubscriptions(rows: Subscription[], totalUsers: number, now = new Date()) {
  const monthStart = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)
  let proCount = 0, agencyCount = 0, newThisMonth = 0, churnedThisMonth = 0, monthlyCents = 0
  for (const row of rows) {
    if (!isStripeLinked(row.stripe_subscription_id)) continue
    if (row.status === 'canceled' || row.status === 'cancelled') {
      if (Date.parse(row.updated_at) >= monthStart) churnedThisMonth++
      continue
    }
    if (row.status !== 'active' || (row.plan !== 'pro' && row.plan !== 'agency')) continue
    if (row.plan === 'pro') proCount++
    else agencyCount++
    if (Date.parse(row.created_at) >= monthStart) newThisMonth++
    const days = (Date.parse(row.current_period_end) - Date.parse(row.current_period_start)) / 86400000
    monthlyCents += days >= 360 && days <= 370
      ? getPlanPriceCents(row.plan, 'annual') / 12
      : getPlanPriceCents(row.plan, 'monthly')
  }
  const totalSubscribers = proCount + agencyCount
  return {
    mrr: Math.round(monthlyCents) / 100,
    totalSubscribers, proCount, agencyCount, newThisMonth, churnedThisMonth,
    conversionRate: totalUsers ? Math.round(totalSubscribers / totalUsers * 1000) / 10 : 0,
  }
}

// Each account is counted once per action. A deleted lead no longer counts.
// This is a rolling cohort across all traffic sources, not ad attribution.
export function recentActivity(
  profiles: { id: string; created_at: string }[],
  searches: { user_id: string; result_count: number }[],
  leads: { user_id: string }[] | null,
  since: string,
) {
  const cutoff = Date.parse(since)
  const joined = new Set(profiles.filter(row => Date.parse(row.created_at) >= cutoff).map(row => row.id))
  const searched = new Set<string>()
  for (const row of searches) {
    if (joined.has(row.user_id) && row.result_count > 0) searched.add(row.user_id)
  }
  const saved = leads && new Set(leads.filter(row => joined.has(row.user_id)).map(row => row.user_id))
  return { signups: joined.size, searched: searched.size, saved: saved?.size ?? null }
}

const DAY_MS = 86_400_000
const ONBOARDING_TARGET = { since: '2026-12-13T00:00:00.000Z', size: 20, goal: 6 }
type Signup = { id: string; created_at: string }

// Only accounts with a complete 24-hour observation window enter the rate.
// The leads table contains current saves, so a deleted save leaves no trace.
export function retainedFirstDaySaves(
  profiles: Signup[],
  leads: { user_id: string; created_at: string }[] | null,
  since: string,
  now: Date,
) {
  const cutoff = Date.parse(since)
  const lastEligibleSignup = now.getTime() - DAY_MS
  const joined = new Map<string, number>()
  for (const profile of profiles) {
    const start = Date.parse(profile.created_at)
    if (start >= cutoff && start <= lastEligibleSignup) joined.set(profile.id, start)
  }

  const eligible = joined.size
  if (!leads) return { eligible, saved: null, percentage: null }
  const accounts = new Set<string>()
  for (const lead of leads) {
    const start = joined.get(lead.user_id)
    if (start === undefined) continue
    const savedAt = Date.parse(lead.created_at)
    if (!Number.isFinite(savedAt)) return { eligible, saved: null, percentage: null }
    if (savedAt >= start && savedAt < start + DAY_MS) accounts.add(lead.user_id)
  }
  return {
    eligible,
    saved: accounts.size,
    percentage: eligible ? Math.round(accounts.size / eligible * 1000) / 10 : null,
  }
}

// Members are in signup order. Read only the time span covering their first
// days, then apply each individual account's window in retainedFirstDaySaves.
async function readCohortLeads(db: SupabaseClient, members: Signup[], before: number) {
  if (!members.length) return []
  const first = members[0].created_at
  const lastDayEnd = Date.parse(members[members.length - 1].created_at) + DAY_MS
  const until = new Date(Math.min(lastDayEnd, before)).toISOString()
  const ids = members.map(profile => profile.id)
  return readReportRows((start, end) =>
    db.from('leads').select('user_id, created_at', { count: 'exact' })
      .in('user_id', ids).gte('created_at', first).lt('created_at', until)
      .order('user_id').order('id').range(start, end)
  ).catch(() => null)
}

// This reader never loads the admin overview, account details or lead content.
export async function readPilotCounts(
  db: SupabaseClient,
  now: Date,
): Promise<{ joined: number; eligible: number; saved: number | null }> {
  const { since, size } = ONBOARDING_TARGET
  const { data, count, error } = await db.from('users_profile')
    .select('id, created_at', { count: 'exact' })
    .gte('created_at', since).lte('created_at', now.toISOString())
    .order('created_at').order('id').range(0, size - 1)
  // PostgREST's count covers all matches, even when we request only 20.
  if (error || !data || count == null || data.length !== Math.min(count, size)) {
    throw new Error('Incomplete onboarding profiles')
  }
  const ids = new Set<string>()
  const mature = data.filter(profile => {
    const joined = Date.parse(profile.created_at)
    if (!profile.id || ids.has(profile.id) || !(joined >= Date.parse(since) && joined <= now.getTime())) {
      throw new Error('Invalid onboarding profiles')
    }
    ids.add(profile.id)
    return joined <= now.getTime() - DAY_MS
  })
  const leads = await readCohortLeads(db, mature, now.getTime())
  const { eligible, saved } = retainedFirstDaySaves(mature, leads, since, now)
  return { joined: data.length, eligible, saved }
}

// Keep the first 20 current profiles fixed as the rolling seven-day report
// moves on. Deleted accounts leave the sample, just as deleted leads leave it.
export async function readOnboardingCohort(
  db: SupabaseClient,
  profiles: Signup[],
  recentLeads: { user_id: string; created_at: string }[] | null,
  recentSince: string,
  now: Date,
) {
  const target = ONBOARDING_TARGET
  const cutoff = Date.parse(target.since)
  const candidates = profiles.filter(profile => {
    const joined = Date.parse(profile.created_at)
    return joined >= cutoff && joined <= now.getTime()
  }).sort((a, b) => Date.parse(a.created_at) - Date.parse(b.created_at) || a.id.localeCompare(b.id))
  const members = new Map<string, Signup>()
  for (const profile of candidates) {
    if (!members.has(profile.id)) members.set(profile.id, profile)
    if (members.size === target.size) break
  }
  const cohort = [...members.values()]
  const recentStart = Date.parse(recentSince)
  const earlier = cohort.filter(profile => Date.parse(profile.created_at) < recentStart)
  let leads = recentLeads
  if (recentLeads && earlier.length) {
    const olderLeads = await readCohortLeads(db, earlier, recentStart)
    leads = olderLeads && recentLeads.concat(olderLeads)
  }
  const { eligible, saved } = retainedFirstDaySaves(cohort, leads, target.since, now)
  return { ...target, joined: cohort.length, eligible, saved }
}
