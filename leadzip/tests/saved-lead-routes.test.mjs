import test from 'node:test'
import assert from 'node:assert/strict'
import { createClient } from '@supabase/supabase-js'
import { loadTypeScriptModule, modulePath } from './helpers/load-typescript-module.mjs'

const stub = modulePath('tests/helpers/stubs/saved-lead-routes.ts')
const aliases = {
  'next/server': modulePath('tests/helpers/stubs/next-server.ts'),
  '@/lib/requireActiveUser': modulePath('tests/helpers/stubs/require-active-user.ts'),
  '@supabase/supabase-js': stub,
  '@/lib/supabase/server': stub,
  '@/lib/ratelimit': stub,
  '@/lib/productAccess': stub,
  '@/lib/savedLeadEvidence': stub,
}
for (const file of ['leadEntitlements', 'planPolicy', 'leadPayload', 'leadOpportunity',
  'savedLeadRows', 'leadFollowUp', 'providers/overturePilotCoverage']) {
  aliases['@/lib/' + file] = modulePath('src/lib/' + file + '.ts')
}

process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://database.example.test'
const save = await loadTypeScriptModule(modulePath('src/app/api/leads/save/route.ts'), aliases)
const saved = await loadTypeScriptModule(modulePath('src/app/api/leads/saved/route.ts'), aliases)
const lead = { id: 'overture_491ea023-b706-4f61-8977-7f33cb41c72f', businessName: 'Sample Studio' }

function setup({ plan = 'free', count = 0, onLookup, onInsert } = {}) {
  const state = { rows: [], gets: [], writes: [], plan }
  globalThis.__leadzipAuthStub = { ok: true, user: { id: 'me' } }
  state.db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, 'test-key', {
    auth: { persistSession: false, autoRefreshToken: false },
    global: {
      fetch: async (input, { method, body, headers }) => {
        const url = new URL(input)
        const query = url.searchParams
        assert.equal(url.pathname, '/rest/v1/leads')
        if (method === 'POST') {
          assert.match(headers.get('prefer'), /return=representation/)
          assert.equal(query.get('select'), 'id')
          const rows = JSON.parse(body)
          assert.ok(rows.every((row) => row.user_id === 'me'))
          state.writes.push(rows)
          const override = onInsert?.(rows, state)
          if (override) return override
          state.rows.push(...rows)
          return Response.json(rows.map(({ id }) => ({ id })), { status: 201 })
        }
        assert.equal(query.get('user_id'), 'eq.me')
        const range = { 'content-range': '0-0/' + (count + state.rows.length) }
        if (method === 'HEAD') return new Response(null, { headers: count === null ? {} : range })
        assert.equal(method, 'GET')
        state.gets.push(url)
        const override = onLookup?.()
        if (override) return override
        const ids = query.get('id')?.slice(4, -1).split(',')
        const data = state.rows.filter(({ id }) => !ids || ids.includes(id))
        return Response.json(data, { headers: range })
      },
    },
  })
  globalThis.savedLeadRoute = state
  return state
}

function post(leads) {
  return save.POST(new Request('https://example.test/api/leads/save', {
    method: 'POST', body: JSON.stringify({ leads }),
  }))
}

test('individual Free saves use the authenticated owner, survive reload and are idempotent', async () => {
  const state = setup()
  const result = await post([{ ...lead, userId: 'other-account' }])
  assert.equal(result.status, 200)
  assert.deepEqual((await result.json()).insertedIds, [lead.id])
  const duplicate = await (await post([lead])).json()
  assert.deepEqual(duplicate.alreadySavedIds, [lead.id])
  assert.equal(duplicate.insertedCount, 0)
  assert.equal(state.writes.length, 1)
  const reload = await saved.GET({ nextUrl: new URL('https://example.test/api/leads/saved?idsOnly=true&pageSize=1000') })
  assert.equal(state.gets.at(-1).searchParams.get('select'), 'id')
  assert.equal(reload.headers['Cache-Control'], 'private, no-store')
  const page = await reload.json()
  assert.deepEqual(page.ids, [lead.id])
  assert.equal(page.accountId, 'me')
  assert.equal(page.leads, undefined)
  const detail = await saved.GET({ nextUrl: new URL('https://example.test/api/leads/saved') })
  assert.equal((await detail.json()).leads[0].businessName, lead.businessName)
})

test('missing quota counts and exhausted Free accounts never permit a new save', async () => {
  const missing = setup({ count: null })
  assert.equal((await post([lead])).status, 503)
  assert.equal(missing.writes.length, 0)
  const full = setup({ count: 25 })
  assert.equal((await post([lead])).status, 409)
  assert.equal((await post([lead, { ...lead, id: 'second' }])).status, 403)
  assert.equal(full.writes.length, 0)
})

test('overlapping saves preserve existing lead details and retry only the missing IDs', async () => {
  const state = setup({ plan: 'pro', onInsert(rows, db) {
    if (db.writes.length !== 1) return
    db.rows.push({ ...rows[0], notes: 'Keep these notes' })
    return Response.json({ code: '23505', message: 'Duplicate key' }, { status: 409 })
  } })
  const result = await (await post([lead, { ...lead, id: 'second' }])).json()
  assert.deepEqual(result.alreadySavedIds, [lead.id])
  assert.deepEqual(result.insertedIds, ['second'])
  assert.equal(result.savedLeadCount, 2)
  assert.equal(state.rows[0].notes, 'Keep these notes')
  assert.equal(state.writes[1].length, 1)
})

test('an unconfirmed insert or legacy UUID table cannot silently count as a save', async () => {
  setup({ onInsert: () => Response.json([], { status: 201 }) })
  const unconfirmed = await (await post([lead])).json()
  assert.equal(unconfirmed.success, false)
  assert.deepEqual(unconfirmed.failedIds, [lead.id])
  const legacy = setup({ onLookup: () => Response.json({
    code: '22P02', message: 'invalid input syntax for type uuid',
  }, { status: 400 }) })
  const result = await post([lead])
  assert.equal(result.status, 503)
  assert.equal((await result.json()).migrationRequired, true)
  assert.equal(legacy.writes.length, 0)
})

test('a full Overture batch uses short lookup URLs and confirms each inserted ID', async () => {
  const state = setup({ plan: 'pro' })
  const leads = Array.from({ length: 200 }, (_, index) => ({ ...lead, id: lead.id + index }))
  const result = await (await post(leads)).json()
  assert.deepEqual(result.insertedIds, leads.map(({ id }) => id))
  assert.ok(state.gets.length > 1)
  assert.ok(state.gets.every((url) => url.href.length < 6000))
})

test('the schema fallback persists core fields and verifies the returned ID', async () => {
  const state = setup({ onInsert(rows) {
    if ('email' in rows[0]) return Response.json({ code: 'PGRST204', message: 'Missing column' }, { status: 400 })
  } })
  const result = await (await post([lead])).json()
  assert.deepEqual(result.insertedIds, [lead.id])
  assert.equal(state.writes.length, 2)
  assert.equal(state.rows[0].business_name, lead.businessName)
})

test('a conflict without an owned row cannot be mistaken for a successful duplicate', async () => {
  setup({ onInsert: () => Response.json({
    code: '23505', message: 'Duplicate key on leads_pkey',
  }, { status: 409 }) })
  const result = await (await post([lead])).json()
  assert.equal(result.migrationRequired, true)
  assert.deepEqual(result.savedIds, [])
})

test('signed-out requests cannot read badges or write leads', async () => {
  const state = setup()
  globalThis.__leadzipAuthStub = { ok: false, reason: 'unauthenticated', response: { status: 401 } }
  assert.equal((await post([lead])).status, 401)
  const response = await saved.GET({ nextUrl: new URL('https://example.test/api/leads/saved?idsOnly=true') })
  assert.equal(response.status, 401)
  assert.equal(state.gets.length + state.writes.length, 0)
})
