import assert from 'node:assert/strict'
import { registerHooks } from 'node:module'
import test from 'node:test'
import { addCalendarDays, classifyFollowUp, isCalendarDate, localCalendarDate } from '../src/lib/leadFollowUp.ts'

const key = 'leadzipp.follow-up-test'
const state = { user: { id: 'account-1' }, db: null }
globalThis[Symbol.for(key)] = state

const mocks = {
  'next/server': 'export const NextResponse = Response',
  '@/lib/ratelimit': 'export const pipelineLimiter = {}; export async function checkRateLimit() { return { success: true } }',
  '@/lib/requireActiveUser': 'export const requireActiveUser = () => ({ ok: true, user: state.user })',
  '@/lib/supabase/server': 'export const createClient = () => state.db',
}
const hooks = registerHooks({
  resolve(specifier, context, next) {
    if (specifier === '@/lib/leadFollowUp') return next(new URL('../src/lib/leadFollowUp.ts', import.meta.url).href, context)
    const mock = mocks[specifier]
    if (!mock) return next(specifier, context)
    const source = `const state = globalThis[Symbol.for('${key}')]; ${mock}`
    return next(`data:text/javascript;base64,${Buffer.from(source).toString('base64')}`, context)
  },
})
const { PATCH } = await import('../src/app/api/leads/follow-up/route.ts')
hooks.deregister()

const LEAD_ID = 'same-provider-id'
const FIRST_ACCOUNT = 'account-1'
const OTHER_ACCOUNT = 'account-2'

function setup({ oldSchema = false } = {}) {
  state.user = { id: FIRST_ACCOUNT }
  const rows = [FIRST_ACCOUNT, OTHER_ACCOUNT].map((userId) => ({
    id: LEAD_ID, user_id: userId, follow_up_due_on: null, follow_up_revision: null,
  }))
  const calls = []
  state.db = {
    from(table) {
      assert.equal(table, 'leads')
      const filters = []
      let patch
      return {
        update(values) { patch = values; return this },
        eq(column, value) { filters.push([column, value]); return this },
        is(column, value) { filters.push([column, value]); return this },
        select() { return this },
        maybeSingle() {
          calls.push({ filters, patch })
          if (oldSchema) return { data: null, error: { code: '42703', message: 'Missing column' } }
          const row = rows.find((item) => filters.every(([column, value]) => item[column] === value))
          if (!row) return { data: null, error: null }
          if (patch) Object.assign(row, patch)
          return { data: { ...row }, error: null }
        },
      }
    },
  }
  return { rows, calls }
}

function request(values = {}) {
  return PATCH(new Request('https://leadzipp.example.test/api/leads/follow-up', {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ leadId: LEAD_ID, accountId: FIRST_ACCOUNT, dueOn: '2026-12-09', revision: null, ...values }),
  }))
}

test('calendar dates reject invalid days and cross month and year boundaries', () => {
  for (const invalid of ['0000-01-01', '2026-02-29', '2026-11-31', '2026-3-07', '2026-12-08T00:00:00Z']) {
    assert.equal(isCalendarDate(invalid), false, invalid)
  }
  assert.equal(isCalendarDate('2028-02-29'), true)
  assert.equal(addCalendarDays('2026-12-31', 1), '2027-01-01')
  assert.equal(addCalendarDays('2026-03-07', 3), '2026-03-10')
  assert.equal(localCalendarDate(new Date(2026, 11, 8, 23, 30)), '2026-12-08')
  assert.equal(classifyFollowUp('2026-12-08', '2026-12-08'), 'today')
  assert.equal(classifyFollowUp('2026-12-08', '2026-12-09'), 'overdue')
})

test('follow-up updates are own-account only and concurrent changes compare revisions', async () => {
  const { rows, calls } = setup()
  const responses = await Promise.all([request(), request({ dueOn: '2026-12-10' })])
  const success = responses.find((response) => response.status === 200)
  const conflict = responses.find((response) => response.status === 409)
  assert.ok(success && conflict)
  const scheduled = await success.json()
  assert.deepEqual((await conflict.json()).followUp, scheduled)
  assert.equal(rows[1].follow_up_due_on, null)
  assert.ok(calls.every((call) => call.filters.some(([column, value]) => column === 'user_id' && value === FIRST_ACCOUNT)))

  const completed = await (await request({ dueOn: null, revision: scheduled.revision })).json()
  assert.equal(completed.dueOn, null)
  assert.notEqual(completed.revision, scheduled.revision)
  const delayedSchedule = await request()
  assert.equal(delayedSchedule.status, 409)
  assert.deepEqual((await delayedSchedule.json()).followUp, completed)
})

test('old schemas, changed account sessions, invalid input, and missing leads fail safely', async () => {
  const { calls } = setup()
  assert.equal((await request({ accountId: OTHER_ACCOUNT })).status, 409)
  assert.equal((await request({ dueOn: '2026-11-31' })).status, 400)
  assert.equal((await request({ revision: 'wrong' })).status, 400)
  assert.equal(calls.length, 0)
  assert.equal((await request({ leadId: 'unknown' })).status, 404)

  const { rows } = setup({ oldSchema: true })
  const legacy = await request()
  assert.equal(legacy.status, 409)
  assert.equal((await legacy.json()).migrationRequired, true)
  assert.ok(rows.every((row) => row.follow_up_due_on === null))
})
