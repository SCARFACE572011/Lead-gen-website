import assert from 'node:assert/strict'
import test from 'node:test'
import { loadTypeScriptModule, modulePath } from './helpers/load-typescript-module.mjs'

const { reserveRefundableLiveSearch, releaseLiveSearch, reserveLiveSearchLegacy } = await loadTypeScriptModule(
  modulePath('src/lib/searchUsage.ts'),
  { '@/lib/planPolicy': modulePath('src/lib/planPolicy.ts') }
)

test('an interactive reservation gets its private receipt from the service-role RPC', async () => {
  const admin = {
    async rpc(name, { uid, p_receipt_id }) {
      assert.equal(name, 'reserve_refundable_live_search')
      assert.equal(uid, 'requesting-account')
      assert.match(p_receipt_id, /^[0-9a-f-]{36}$/)
      return { data: { allowed: true, monthlyLimit: 5, receiptId: p_receipt_id }, error: null }
    },
  }
  const result = await reserveRefundableLiveSearch({}, admin, 'requesting-account')
  assert.equal(result.status, 'reserved')
  assert.ok(result.reservation.receiptId)
})

test('a pre-receipt database keeps its existing bounded reservation path', async () => {
  const session = {
    async rpc(name, params) {
      assert.equal(name, 'reserve_live_search')
      assert.deepEqual(params, { uid: 'requesting-account' })
      return { data: { allowed: true, monthlyLimit: 5 }, error: null }
    },
  }
  const admin = { async rpc() { return { error: { code: 'PGRST202', message: 'Function not found' } } } }
  const result = await reserveRefundableLiveSearch(session, admin, 'requesting-account')
  assert.equal(result.status, 'reserved')
  assert.equal(result.reservation.allowed, true)
  assert.equal(result.reservation.receiptId, undefined)
})

test('a real receipt RPC failure does not fall back or permit an unverified charge', async () => {
  const admin = { async rpc() { return { error: { code: '08006', message: 'Database unavailable' } } } }
  assert.deepEqual(await reserveRefundableLiveSearch({}, admin, 'requesting-account'), {
    status: 'error',
    message: 'Database unavailable',
  })
})

test('the legacy Free allowance permits the fifth live search and rejects the sixth', async () => {
  let monthlyUsed = 4
  const admin = {
    from(table) {
      assert.equal(table, 'usage_limits')
      return {
        async upsert() { return { error: null } },
        select() { return this },
        eq() { return this },
        async maybeSingle() {
          return { data: { searches_this_month: monthlyUsed }, error: null }
        },
      }
    },
    async rpc(name) {
      assert.equal(name, 'increment_daily_searches')
      monthlyUsed += 1
      return { error: null }
    },
  }

  assert.equal((await reserveLiveSearchLegacy(admin, 'free-account', 'free', 'user')).allowed, true)
  assert.deepEqual(await reserveLiveSearchLegacy(admin, 'free-account', 'free', 'user'), {
    allowed: false, reason: 'monthly', limit: 5,
  })
  assert.equal(monthlyUsed, 5)
})

test('a timed-out restoration retries with the same receipt', async () => {
  const attempts = []
  const admin = {
    rpc(name, params) {
      attempts.push({ name, params })
      return {
        async abortSignal(signal) {
          assert.ok(signal instanceof AbortSignal)
          return attempts.length === 1
            ? { error: { message: 'Connection interrupted' } }
            : { error: null, data: true }
        },
      }
    },
  }

  await releaseLiveSearch(admin, 'original-receipt')

  assert.deepEqual(attempts, Array.from({ length: 2 }, () => ({
    name: 'release_live_search',
    params: { p_receipt_id: 'original-receipt' },
  })))
})
