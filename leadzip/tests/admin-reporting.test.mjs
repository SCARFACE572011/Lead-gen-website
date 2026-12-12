import assert from 'node:assert/strict'
import test from 'node:test'
import { loadTypeScriptModule, modulePath } from './helpers/load-typescript-module.mjs'

const { readReportRows, readSubscriptions, recentActivity, savedCounts, summarizeSubscriptions } =
  await loadTypeScriptModule(modulePath('src/app/api/admin/reporting.ts'), {
    '@/lib/planPricing': modulePath('src/lib/planPricing.ts'),
  })

const now = new Date('2026-12-12T12:00:00Z')
const activePro = {
  stripe_subscription_id: 'sub_123',
  plan: 'pro',
  status: 'active',
  created_at: '2026-12-02T12:00:00Z',
  current_period_start: '2026-12-02T12:00:00Z',
  current_period_end: '2027-01-02T12:00:00Z',
}

test('manual Agency grants, trials and failed payments contribute no subscribers or MRR', () => {
  const rows = [
    ...[null, '', '   ', 'cus_123'].map(stripe_subscription_id => ({ ...activePro, plan: 'agency', stripe_subscription_id })),
    { ...activePro, status: 'trialing' },
    { ...activePro, status: 'past_due' },
    { ...activePro, plan: 'free' },
  ]
  assert.deepEqual(summarizeSubscriptions(rows, 71, now), {
    mrr: 0, totalSubscribers: 0, proCount: 0, agencyCount: 0,
    newThisMonth: 0, churnedThisMonth: 0, conversionRate: 0,
  })
})

test('the billing estimate uses current list prices and normalizes annual plans', () => {
  const summary = summarizeSubscriptions([
    activePro,
    { ...activePro, stripe_subscription_id: 'sub_2', plan: 'agency', created_at: '2026-11-01', current_period_end: '2027-12-02T12:00:00Z' },
    { ...activePro, stripe_subscription_id: 'sub_3', plan: 'agency' },
    { ...activePro, stripe_subscription_id: 'sub_4', status: 'canceled', updated_at: '2026-12-06' },
    { ...activePro, stripe_subscription_id: 'sub_5', status: 'cancelled', updated_at: '2026-12-08' },
  ], 71, now)
  assert.deepEqual(summary, {
    mrr: 12.5 + 20 + 25, totalSubscribers: 3, proCount: 1, agencyCount: 2,
    newThisMonth: 2, churnedThisMonth: 2, conversionRate: 4.2,
  })
})

test('server page limits never truncate report totals, errors never masquerade as zero', async () => {
  const rows = [1, 2, 3, 4, 5]
  const data = await readReportRows(async from => ({ data: rows.slice(from, from + 2), count: 5 }))
  assert.deepEqual(data, rows)
  await assert.rejects(readReportRows(async () => ({ data: [], error: { code: 'PGRST200' }, count: 0 })))
  await assert.rejects(readReportRows(async () => ({ data: [], count: null })))
  await assert.rejects(readReportRows(async () => ({ data: [], count: 2 })))
})

test('authoritative retained leads and Stripe links are read directly, without a profile embed', async () => {
  const db = {
    from(table) {
      const rows = table === 'leads'
        ? [{ user_id: 'A' }, { user_id: 'A' }, { user_id: 'B' }]
        : [activePro, { ...activePro, stripe_subscription_id: '' }]
      return {
        select(fields) { assert.doesNotMatch(fields, /users_profile|saved_leads_count/); return this },
        order() { return this },
        not() { return this },
        in(key, ids) { assert.equal(key, 'user_id'); assert.deepEqual(ids, ['A', 'B']); return this },
        async range(start) { return { data: rows.slice(start, start + 1), count: rows.length } },
      }
    },
  }
  assert.deepEqual(await savedCounts(db, ['A', 'B']), new Map([['A', 2], ['B', 1]]))
  assert.deepEqual(await readSubscriptions(db), [activePro])
})

test('seven-day cohort counts unique accounts with results and retained saves independently', () => {
  const since = '2026-12-05T12:00:00Z'
  const profiles = [
    { id: 'A', created_at: since }, { id: 'B', created_at: '2026-12-06' },
    { id: 'C', created_at: '2026-12-05T11:59:59Z' },
  ]
  const history = [
    { user_id: 'A', result_count: 2 }, { user_id: 'A', result_count: 5 },
    { user_id: 'B', result_count: 0 }, { user_id: 'C', result_count: 1 },
  ]
  const leads = [{ user_id: 'B' }, { user_id: 'B' }, { user_id: 'C' }]
  assert.deepEqual(recentActivity(profiles, history, leads, since), { signups: 2, searched: 1, saved: 1 })
  assert.equal(recentActivity(profiles, history, null, since).saved, null)
  assert.equal(recentActivity(profiles, history, [], since).saved, 0)
})
