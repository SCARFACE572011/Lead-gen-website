import type { SupabaseClient } from '@supabase/supabase-js'
import { getPlanPolicy } from '@/lib/planPolicy'
import type { ProductAccess } from '@/lib/productAccess'

type SearchAccess = Pick<ProductAccess, 'plan' | 'role' | 'quotaSubjectUserId'>
type UsageRow = { searches_this_month?: number | null; last_reset_at?: string | null }
type QuotaSubscription = { status?: string | null; current_period_start?: string | null }

export function describeLiveSearchUsage(
  access: SearchAccess,
  row: UsageRow | null,
  subscription: QuotaSubscription | null,
  now: Date,
) {
  const policy = getPlanPolicy(access.plan, access.role)
  const trial = subscription?.status === 'trialing'
  const limit = access.role === 'admin' ? null : trial ? policy.trialLiveSearches : policy.liveSearchesPerMonth
  const start = trial
    ? new Date(subscription?.current_period_start ?? '')
    : new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1))
  const reset = row?.last_reset_at ? new Date(row.last_reset_at) : null
  if (Number.isNaN(start.getTime())) {
    return { used: null, limit, known: false, periodKey: null }
  }
  const used = reset && reset >= start && reset <= now ? row?.searches_this_month ?? 0 : 0
  const periodKey = trial ? 'trial:' + start.toISOString() : start.toISOString().slice(0, 7)
  return { used, limit, known: true, periodKey }
}

export async function readLiveSearchUsage(db: SupabaseClient, access: SearchAccess, now = new Date()) {
  const [counter, subscription] = await Promise.all([
    db.from('usage_limits')
      .select('searches_this_month, last_reset_at')
      .eq('user_id', access.quotaSubjectUserId)
      .maybeSingle(),
    db.from('subscriptions')
      .select('status, current_period_start')
      .eq('user_id', access.quotaSubjectUserId)
      .in('status', ['active', 'trialing'])
      .order('updated_at', { ascending: false })
      .limit(1)
      .maybeSingle(),
  ])
  const usage = describeLiveSearchUsage(access, counter.data, subscription.data, now)
  if (!counter.error && !subscription.error) return usage
  console.error('[usage] search allowance lookup failed', counter.error?.code ?? subscription.error?.code)
  return { ...usage, used: null, known: false, periodKey: null }
}
