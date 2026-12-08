import assert from 'node:assert/strict'
import test from 'node:test'
import { loadTypeScriptModule, modulePath } from './helpers/load-typescript-module.mjs'

const { describeLiveSearchUsage } = await loadTypeScriptModule(modulePath('src/lib/liveSearchUsage.ts'), {
  '@/lib/planPolicy': modulePath('src/lib/planPolicy.ts'),
})
const now = new Date('2026-11-30T23:00:00Z')
const account = { plan: 'pro', role: 'user', quotaSubjectUserId: 'workspace-owner' }

test('uses the current UTC month for the regular search allowance', () => {
  const row = { searches_this_month: 80, last_reset_at: '2026-11-02T15:00:00Z' }
  assert.deepEqual(describeLiveSearchUsage(account, row, null, now), {
    used: 80, limit: 100, known: true, periodKey: '2026-11',
  })
  assert.equal(describeLiveSearchUsage(account, { ...row, last_reset_at: '2026-10-31T23:00:00Z' }, null, now).used, 0)
})

test('counts existing Free usage against the five-search cap without resetting the current month', () => {
  const freeAccount = { ...account, plan: 'free' }
  const current = { searches_this_month: 8, last_reset_at: '2026-11-02T15:00:00Z' }
  assert.deepEqual(describeLiveSearchUsage(freeAccount, current, null, now), {
    used: 8, limit: 5, known: true, periodKey: '2026-11',
  })
  assert.equal(describeLiveSearchUsage(freeAccount, current, null, new Date('2026-12-01T00:00:00Z')).used, 0)
})

test('trial notifications use the same period and allowance as the usage page', () => {
  const subscription = { status: 'trialing', current_period_start: '2026-11-25T15:00:00Z' }
  const stale = { searches_this_month: 20, last_reset_at: '2026-11-22T00:00:00Z' }
  const current = { searches_this_month: 20, last_reset_at: subscription.current_period_start }
  assert.equal(describeLiveSearchUsage(account, stale, subscription, now).used, 0)
  assert.deepEqual(describeLiveSearchUsage(account, current, subscription, now), {
    used: 20, limit: 5, known: true, periodKey: 'trial:2026-11-25T15:00:00.000Z',
  })
  assert.equal(describeLiveSearchUsage(account, current, { ...subscription, current_period_start: null }, now).known, false)
})
