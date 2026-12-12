import assert from 'node:assert/strict'
import test from 'node:test'
import { loadTypeScriptModule, modulePath } from './helpers/load-typescript-module.mjs'

const { readOnboardingCohort, readReportRows, readSubscriptions, recentActivity, retainedFirstDaySaves, savedCounts, summarizeSubscriptions } =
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

test('first-day saves include both eligibility boundaries and only saves in [signup, signup + 24h)', () => {
  const since = '2026-12-05T12:00:00Z'
  const profiles = [
    { id: 'old', created_at: '2026-12-05T11:59:59.999Z' },
    { id: 'start', created_at: since },
    { id: 'early', created_at: '2026-12-07T12:00:00Z' },
    { id: 'late', created_at: '2026-12-08T12:00:00Z' },
    { id: 'end', created_at: '2026-12-11T07:00:00-05:00' },
    { id: 'new', created_at: '2026-12-11T12:00:00.001Z' },
  ]
  const leads = [
    { user_id: 'old', created_at: since },
    { user_id: 'start', created_at: since },
    { user_id: 'early', created_at: '2026-12-07T11:59:59.999Z' },
    { user_id: 'late', created_at: '2026-12-09T12:00:00Z' },
    { user_id: 'end', created_at: '2026-12-12T11:59:59.999Z' },
    { user_id: 'new', created_at: '2026-12-11T12:01:00Z' },
  ]
  assert.deepEqual(retainedFirstDaySaves(profiles, leads, since, now), {
    eligible: 4, saved: 2, percentage: 50,
  })
})

test('first-day saves count each account once and stop counting a deleted last qualifying lead', () => {
  const since = '2026-12-05T12:00:00Z'
  const profiles = ['A', 'B', 'C', 'C'].map(id => ({ id, created_at: since }))
  const sameDay = { user_id: 'A', created_at: '2026-12-05T13:00:00Z' }
  const later = { user_id: 'A', created_at: '2026-12-09T13:00:00Z' }
  assert.deepEqual(retainedFirstDaySaves(profiles, [later, sameDay, sameDay], since, now), {
    eligible: 3, saved: 1, percentage: 33.3,
  })
  assert.deepEqual(retainedFirstDaySaves(profiles, [later], since, now), {
    eligible: 3, saved: 0, percentage: 0,
  })
})

test('first-day reports distinguish incomplete data, zero saves and no eligible signups', () => {
  const since = '2026-12-05T12:00:00Z'
  const profiles = [{ id: 'A', created_at: since }]
  for (const leads of [null, [{ user_id: 'A', created_at: null }]]) {
    assert.deepEqual(retainedFirstDaySaves(profiles, leads, since, now), {
      eligible: 1, saved: null, percentage: null,
    })
  }
  assert.deepEqual(retainedFirstDaySaves(profiles, [], since, now), {
    eligible: 1, saved: 0, percentage: 0,
  })
  assert.deepEqual(retainedFirstDaySaves([{ id: 'B', created_at: now.toISOString() }], [], since, now), {
    eligible: 0, saved: 0, percentage: null,
  })
})

const onboardingTarget = { since: '2026-12-13T00:00:00.000Z', size: 20, goal: 6 }

test('onboarding takes the first 20 unique accounts from the cutoff, breaking ties by ID', async () => {
  const joined = onboardingTarget.since
  const accounts = Array.from({ length: 21 }, (_, i) => ({
    id: String(i + 1).padStart(2, '0'), created_at: joined,
  }))
  const profiles = [
    { id: 'prior', created_at: '2026-12-12T23:59:59.999Z' },
    ...accounts.reverse(), { id: '01', created_at: joined },
  ]
  const leads = ['prior', '01', '01', '20', '21'].map(user_id => ({ user_id, created_at: joined }))
  const summary = await readOnboardingCohort(null, profiles, leads, '2026-12-07', new Date('2026-12-14'))
  assert.deepEqual(summary, { ...onboardingTarget, joined: 20, eligible: 20, saved: 2 })
})

test('onboarding distinguishes incomplete windows, missing lead data and zero retained saves', async () => {
  const profiles = [
    { id: 'pending', created_at: '2026-12-13T00:00:00.001Z' },
    { id: 'eligible', created_at: onboardingTarget.since },
    { id: 'future', created_at: '2026-12-15' },
  ]
  const read = leads => readOnboardingCohort(null, profiles, leads, '2026-12-07', new Date('2026-12-14'))
  assert.deepEqual(await read([
    { user_id: 'pending', created_at: '2026-12-13T12:00:00Z' },
    { user_id: 'eligible', created_at: '2026-12-14T00:00:00Z' },
  ]), { ...onboardingTarget, joined: 2, eligible: 1, saved: 0 })
  assert.equal((await read(null)).saved, null)
  assert.equal((await read([{ user_id: 'eligible', created_at: null }])).saved, null)
  assert.deepEqual(await readOnboardingCohort(null, profiles, [], '2026-12-05', now),
    { ...onboardingTarget, joined: 0, eligible: 0, saved: 0 })
})

test('onboarding backfills only missing dates and IDs, preserving the rolling report on query failure', async () => {
  const profiles = [
    { id: 'B', created_at: '2026-12-15T00:00:00Z' },
    { id: 'A', created_at: '2026-12-13T20:00:00Z' },
    { id: 'C', created_at: onboardingTarget.since },
  ]
  const recentSince = '2026-12-14T00:00:00.000Z'
  const recent = [{ user_id: 'A', created_at: recentSince }]
  const older = [{ user_id: 'C', created_at: onboardingTarget.since }]
  const calls = []
  let failed = false
  const db = {
    from(table) { calls.push([table]); return this },
    select() { return this },
    in(...args) { calls.push(args); return this },
    gte(...args) { calls.push(args); return this },
    lt(...args) { calls.push(args); return this },
    order() { return this },
    async range() { return failed ? { error: true } : { data: older, count: 1 } },
  }
  const read = () => readOnboardingCohort(db, profiles, recent, recentSince, new Date('2026-12-21'))
  assert.deepEqual(await read(), { ...onboardingTarget, joined: 3, eligible: 3, saved: 2 })
  assert.deepEqual(calls, [
    ['leads'], ['user_id', ['C', 'A']], ['created_at', onboardingTarget.since], ['created_at', recentSince],
  ])
  failed = true
  assert.deepEqual(await read(), { ...onboardingTarget, joined: 3, eligible: 3, saved: null })
  assert.equal(recent.length, 1)
})
