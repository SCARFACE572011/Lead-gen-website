import assert from 'node:assert/strict'
import test from 'node:test'
import { createClient } from '@supabase/supabase-js'
import { loadTypeScriptModule, modulePath } from './helpers/load-typescript-module.mjs'

const { persistSavedLeadNote, savedNoteKey } = await loadTypeScriptModule(modulePath('src/lib/savedLeadClient.ts'))
const lead = { id: 'lead/a', userId: 'owner', createdAt: '2026-12-13T12:00:00Z' }
const row = { id: lead.id, user_id: lead.userId }

function setup(reply, user = { id: lead.userId }) {
  const requests = []
  const db = createClient('https://database.example.test', 'test-key', {
    auth: { persistSession: false, autoRefreshToken: false },
    global: {
      fetch: async (input, { method, headers, body }) => {
        requests.push({ url: new URL(input), method, headers, body: JSON.parse(body) })
        return reply()
      },
    },
  })
  db.auth.getUser = async () => ({ data: { user }, error: null })
  return { db, requests }
}

test('note edits and clears require a single owned row and keep note text out of the URL', async () => {
  const { db, requests } = setup(() => Response.json(row))
  for (const notes of ['Check the booking link', '']) {
    await persistSavedLeadNote(db, lead, notes)
    const { method, url, headers, body } = requests.at(-1)
    assert.equal(method, 'PATCH')
    assert.equal(url.pathname, '/rest/v1/leads')
    assert.deepEqual(Object.fromEntries(url.searchParams), {
      id: 'eq.lead/a', user_id: 'eq.owner', created_at: 'eq.' + lead.createdAt, select: 'id,user_id',
    })
    assert.equal(headers.get('accept'), 'application/vnd.pgrst.object+json')
    assert.deepEqual(body, { notes })
  }
  assert.equal(requests.length, 2)
})

test('a lead deleted in another tab leaves the draft available for a successful retry', async () => {
  const draft = 'Check the booking link'
  let deleted = true
  const { db, requests } = setup(() => deleted
    ? Response.json({ code: 'PGRST116', details: 'The result contains 0 rows' }, { status: 406 })
    : Response.json(row))
  await assert.rejects(persistSavedLeadNote(db, lead, draft), /Could not confirm/)
  deleted = false
  await persistSavedLeadNote(db, lead, draft)
  assert.deepEqual(requests.map(({ body }) => body.notes), [draft, draft])
})

test('empty, unconfirmed, mismatched or failed writes never count as a saved note', async () => {
  for (const response of [
    new Response(null, { status: 204 }),
    Response.json([]),
    Response.json({ ...row, id: 'other' }),
    Response.json({ ...row, user_id: 'other' }),
    Response.json({ message: 'Forbidden' }, { status: 403 }),
  ]) {
    const { db } = setup(() => response)
    await assert.rejects(persistSavedLeadNote(db, lead, 'Draft'), /Could not confirm/)
  }
})

test('a changed or missing account cannot send notes to a matching provider ID', async () => {
  for (const user of [null, { id: 'other' }]) {
    const { db, requests } = setup(() => Response.json(row), user)
    await assert.rejects(persistSavedLeadNote(db, lead, 'Draft'), /verify/)
    assert.equal(requests.length, 0)
  }
})

test('drafts stay with the same saved record across unrelated changes and are isolated by owner', () => {
  const key = savedNoteKey(lead)
  assert.equal(key, savedNoteKey({ ...lead, status: 'contacted' }))
  assert.notEqual(key, savedNoteKey({ ...lead, userId: 'other' }))
  assert.notEqual(key, savedNoteKey({ ...lead, id: 'other' }))
  assert.notEqual(key, savedNoteKey({ ...lead, createdAt: '2026-12-14T12:00:00Z' }))
})
