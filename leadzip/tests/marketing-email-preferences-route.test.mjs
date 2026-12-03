import assert from 'node:assert/strict'
import { registerHooks } from 'node:module'
import test from 'node:test'

const key = 'leadzipp.marketing-email-preferences-test'
const state = { auth: null, read: null, write: null, calls: [] }
globalThis[Symbol.for(key)] = state

const mocks = {
  '@supabase/supabase-js': 'export const createClient = () => state.db',
  '@/lib/requireActiveUser': 'export const requireActiveUser = () => state.auth',
  '@/lib/supabase/server': 'export const createClient = () => null',
}
const hooks = registerHooks({
  resolve(specifier, context, next) {
    const mock = mocks[specifier]
    if (!mock) return next(specifier, context)
    const source = `const state = globalThis[Symbol.for('${key}')]; ${mock}`
    return next(`data:text/javascript;base64,${Buffer.from(source).toString('base64')}`, context)
  },
})
const { GET, PUT } = await import('../src/app/api/marketing-email-preferences/route.ts')
hooks.deregister()

process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://supabase.example.test'
process.env.SUPABASE_SERVICE_ROLE_KEY = 'fixture-only'

const origin = 'https://leadzipp.example.test'
const user = { id: 'signed-in-user', email: 'Test@leadzipp.invalid', email_confirmed_at: '2026-12-02T00:00:00Z' }

function setup(authUser = user) {
  state.auth = authUser
    ? { ok: true, user: authUser }
    : { ok: false, response: Response.json({ error: 'Unauthorized' }, { status: 401 }) }
  state.calls = []
  state.read = { data: null, error: null }
  state.write = { data: true, error: null }
  state.db = {
    from(table) {
      state.calls.push(['from', table])
      return {
        select(column) { state.calls.push(['select', column]); return this },
        eq(column, value) { state.calls.push(['eq', column, value]); return this },
        not(...args) { state.calls.push(['not', ...args]); return this },
        is(...args) { state.calls.push(['is', ...args]); return this },
        maybeSingle() { return state.read },
      }
    },
    rpc(name, params) {
      state.calls.push([name, params])
      return state.write
    },
  }
}

function put(body, headers = { origin, 'content-type': 'application/json' }) {
  return PUT(new Request(`${origin}/api/marketing-email-preferences`, {
    method: 'PUT', headers, body: JSON.stringify(body),
  }))
}

test('email preference reads use the authenticated account and its current confirmed address', async () => {
  setup()
  const initial = await GET()
  assert.equal(initial.headers.get('cache-control'), 'private, no-store')
  assert.deepEqual(await initial.json(), { subscribed: false })
  assert.deepEqual(state.calls, [
    ['from', 'marketing_email_preferences'],
    ['select', 'user_id'],
    ['eq', 'user_id', user.id],
    ['eq', 'email', 'test@leadzipp.invalid'],
    ['not', 'opted_in_at', 'is', null],
    ['is', 'suppressed_at', null],
  ])
  state.read = { data: { user_id: user.id }, error: null }
  assert.deepEqual(await (await GET()).json(), { subscribed: true })
})

test('unauthenticated, cross-origin and malformed writes never reach storage', async () => {
  const request = { subscribed: true, source: 'signup' }
  setup(null)
  assert.equal((await GET()).status, 401)
  assert.equal((await put(request)).status, 401)

  setup()
  assert.equal((await put(request, { origin: 'https://different.example.test' })).status, 403)
  assert.equal((await put(request, {})).status, 403)
  assert.equal((await put(request, { origin, 'content-type': 'text/plain' })).status, 400)
  for (const invalid of [
    { ...request, user_id: 'another-user' },
    { ...request, email: 'unverified@leadzipp.invalid' },
    { ...request, source: 'import' },
    { ...request, subscribed: 'true' },
  ]) {
    assert.equal((await put(invalid)).status, 400)
  }
  assert.deepEqual(state.calls, [])
})

test('only a confirmed address can opt in, and an unconfirmed account can still opt out', async () => {
  setup({ ...user, email_confirmed_at: undefined })
  assert.deepEqual(await (await GET()).json(), { subscribed: false })
  assert.equal((await put({ subscribed: true, source: 'settings' })).status, 409)
  assert.deepEqual(state.calls, [])
  state.write.data = false
  assert.deepEqual(await (await put({ subscribed: false, source: 'settings' })).json(), { subscribed: false })
  assert.deepEqual(state.calls, [['set_marketing_email_preference', {
    p_user_id: user.id,
    p_email: 'test@leadzipp.invalid',
    p_subscribed: false,
    p_source: 'settings',
    p_consent_version: 'product-updates-v1',
  }]])
})

test('the success response reports only consent and handles an in-flight address change', async () => {
  setup()
  const request = { subscribed: true, source: 'signup' }
  const response = await put(request)
  assert.deepEqual(await response.json(), { subscribed: true })
  assert.deepEqual(state.calls, [['set_marketing_email_preference', {
    p_user_id: user.id,
    p_email: 'test@leadzipp.invalid',
    p_subscribed: true,
    p_source: 'signup',
    p_consent_version: 'product-updates-v1',
  }]])
  state.write.data = false
  assert.equal((await put(request)).status, 409)
})

test('same-origin writes use the browser host over Next’s internal hostname', async () => {
  setup()
  const write = (host, origin) => PUT(new Request('http://localhost:3196/api/marketing-email-preferences', {
    method: 'PUT',
    headers: { origin, host, 'content-type': 'application/json' },
    body: JSON.stringify({ subscribed: true, source: 'signup' }),
  }))
  assert.equal((await write('127.0.0.1:3196', 'http://127.0.0.1:3196')).status, 200)
  assert.equal((await write('leadzipp.example.test', origin)).status, 200)
  assert.equal((await write('leadzipp.example.test', 'http://leadzipp.example.test')).status, 403)
  assert.equal((await write('127.0.0.1:3196', 'http://127.0.0.1:3197')).status, 403)
})
