import test from 'node:test'
import assert from 'node:assert/strict'
import { loadTypeScriptModule, modulePath } from './helpers/load-typescript-module.mjs'

const { fetchSavedLeadsPage, fetchSavedLeadsByIds, readDemoSavedLeads } =
  await loadTypeScriptModule(modulePath('src/lib/savedLeadClient.ts'))

function savedPage(accountId, leads, nextOffset = leads.length) {
  return Response.json({
    accountId,
    leads,
    pagination: { total: leads.length, nextOffset, hasMore: false },
  })
}

test('loads the verified account’s page directly even when it has no saved leads', async (t) => {
  t.mock.method(globalThis, 'fetch', (url, options) => {
    assert.equal(url, '/api/leads/saved?offset=200&pageSize=200')
    assert.equal(options.cache, 'no-store')
    return savedPage('account-a', [], 200)
  })
  assert.deepEqual(await fetchSavedLeadsPage(200), {
    accountId: 'account-a', leads: [], pipelineMigrationNeeded: false,
    pagination: { total: 0, nextOffset: 200, hasMore: false },
  })
})

test('fails closed for unavailable storage or a signed-out empty response', async (t) => {
  const fetchStub = t.mock.method(globalThis, 'fetch', () =>
    Response.json({ error: 'Saved leads unavailable' }, { status: 503 }))
  await assert.rejects(() => fetchSavedLeadsPage(), /Saved leads unavailable/)
  fetchStub.mock.mockImplementation(() => savedPage(undefined, []))
  await assert.rejects(() => fetchSavedLeadsPage(), /Could not load your saved leads/)
})

test('rebuilds a history selection using present owned records in the original order', async (t) => {
  t.mock.method(globalThis, 'fetch', (url) => {
    const query = new URL(url, 'https://local.test').searchParams
    assert.deepEqual(query.getAll('id'), ['b', 'c', 'a'])
    return savedPage('account-a', [{ id: 'a' }, { id: 'b' }])
  })
  assert.deepEqual(await fetchSavedLeadsByIds('account-a', ['b', 'c', 'a']), [{ id: 'b' }, { id: 'a' }])
  await assert.rejects(() => fetchSavedLeadsByIds('account-b', ['b', 'c', 'a']), /Your account changed/)
})

test('explicit demo mode tolerates unavailable browser storage', () => {
  assert.deepEqual(readDemoSavedLeads(), [])
})
