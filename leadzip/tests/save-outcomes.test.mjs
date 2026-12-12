import assert from 'node:assert/strict'
import test from 'node:test'
import { loadTypeScriptModule, modulePath } from './helpers/load-typescript-module.mjs'

process.env.NEXT_PUBLIC_GTM_ID = 'GTM-TEST'
const { saveReturnedLeads } = await loadTypeScriptModule(modulePath('src/lib/leadBulkActions.ts'), {
  '@/lib/analytics': new URL('../src/lib/analytics.ts', import.meta.url),
  '@/lib/leadEntitlements': modulePath('src/lib/leadEntitlements.ts'),
  '@/lib/planPolicy': modulePath('src/lib/planPolicy.ts'),
})

const lead = { id: 'directory-1', businessName: 'Private prospect' }
const saved = { success: true, savedIds: [lead.id], savedCount: 1, insertedIds: [lead.id], insertedCount: 1 }
function browser(t, consent = 'all') {
  const dataLayer = []
  globalThis.window = {
    localStorage: { getItem: key => key === 'leadzip_cookie_consent' ? consent : null },
    location: { search: '' }, dataLayer,
  }
  t.after(() => { delete globalThis.window })
  return dataLayer
}

test('only confirmed inserts record a conversion, with no business details', async t => {
  const events = browser(t)
  t.mock.method(globalThis, 'fetch', async () => Response.json(saved))
  assert.deepEqual((await saveReturnedLeads([lead])).savedIds, [lead.id])
  assert.deepEqual(events, [
    { event: 'lead_save_attempted', bulk: false },
    { event: 'lead_saved' },
    { event: 'lead_save_outcome', bulk: false, outcome: 'saved' },
  ])
})

test('a login page, unrequested ID or service error never records a save', async t => {
  const events = browser(t)
  const replies = [
    new Response('<html>Sign in</html>'),
    Response.json({ ...saved, savedIds: ['wrong-id'] }),
    Response.json({ error: 'Unavailable' }, { status: 503 }),
  ]
  t.mock.method(globalThis, 'fetch', async () => replies.shift())
  for (const expected of ['unconfirmed', 'unconfirmed', 'error']) {
    await assert.rejects(saveReturnedLeads([lead]))
    assert.equal(events.at(-1).outcome, expected)
  }
  assert.ok(!events.some(({ event }) => event === 'lead_saved'))
})

test('existing saves and quota conflicts are distinguished from new saves', async t => {
  const events = browser(t)
  const existing = { ...saved, insertedIds: [], insertedCount: 0, alreadySavedCount: 1 }
  const limit = { ...existing, success: false, savedIds: [], savedCount: 0, alreadySavedCount: 0, limitReached: true }
  const replies = [Response.json(existing), Response.json(limit, { status: 409 })]
  t.mock.method(globalThis, 'fetch', async () => replies.shift())
  assert.equal((await saveReturnedLeads([lead])).alreadySavedCount, 1)
  assert.equal(events.at(-1).outcome, 'existing')
  assert.equal((await saveReturnedLeads([lead])).limitReached, true)
  assert.equal(events.at(-1).outcome, 'limit')
  assert.ok(!events.some(({ event }) => event === 'lead_saved'))
})

test('saves still work without analytics consent', async t => {
  const events = browser(t, 'necessary')
  t.mock.method(globalThis, 'fetch', async () => Response.json(saved))
  assert.equal((await saveReturnedLeads([lead])).insertedCount, 1)
  assert.deepEqual(events, [])
})
