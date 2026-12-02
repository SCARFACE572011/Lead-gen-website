import assert from 'node:assert/strict'
import test from 'node:test'
import { loadTypeScriptModule, modulePath } from './helpers/load-typescript-module.mjs'

const { reserveRefundableLiveSearch, releaseLiveSearch } = await loadTypeScriptModule(
  modulePath('src/lib/searchUsage.ts')
)

test('an interactive reservation gets its private receipt from the service-role RPC', async () => {
  const admin = {
    async rpc(name, { uid, p_receipt_id }) {
      assert.equal(name, 'reserve_refundable_live_search')
      assert.equal(uid, 'requesting-account')
      assert.match(p_receipt_id, /^[0-9a-f-]{36}$/)
      return { data: { allowed: true, monthlyLimit: 25, receiptId: p_receipt_id }, error: null }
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
      return { data: { allowed: true, monthlyLimit: 25 }, error: null }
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
