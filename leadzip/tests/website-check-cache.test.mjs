import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { registerHooks } from 'node:module'
import test from 'node:test'

const dependencies = Symbol.for('leadzipp.website-check-test')
const mockModules = {
  'server-only': 'export {}',
  'next/server': 'export const NextResponse = Response',
  '@/lib/supabase/server': 'export const createClient = async () => deps.readClient',
  '@supabase/supabase-js': 'export const createClient = () => deps.writeClient',
  '@/lib/requireActiveUser': 'export const requireActiveUser = async () => deps.auth',
  '@/lib/ratelimit': `export const enrichHealthLimiter = null; export const checkRateLimit = async () => {
    deps.calls.rate++; return { success: true };
  }`,
  '@/lib/safeFetch': `export const safeProbe = async (url, options) => {
    await options.beforeRequest(); deps.calls.probe++; return { ...deps.probed, finalUrl: url };
  }`,
  '@/lib/featureUsage': `export const reserveFeatureUsage = async () => {
    deps.calls.quota++; return { ok: true, usage: { allowed: true } };
  };
  export const featureQuotaExceededResponse = () => Response.json({}, { status: 429 });
  export const featureUsageUnavailableResponse = () => Response.json({}, { status: 503 });`,
}
const hooks = registerHooks({
  resolve(specifier, context, next) {
    const replacement = mockModules[specifier]
    if (replacement !== undefined) {
      const code = `const deps = globalThis[Symbol.for('leadzipp.website-check-test')]; ${replacement}`
      return next(`data:text/javascript;base64,${Buffer.from(code).toString('base64')}`, context)
    }
    const url = specifier.startsWith('@/') ? new URL(`../src/${specifier.slice(2)}.ts`, import.meta.url).href : specifier
    return next(url, context)
  },
})

const website = 'https://example.test/office'
const checkedAtMs = Date.now()
const checkedAt = new Date(checkedAtMs).toISOString()
const hash = (value) => createHash('sha256').update(value).digest('hex')
const details = {
  hasWebsite: true, hasHttps: true, mobileResponsive: false, hasAnalytics: false, hasGoogleAds: false,
  hasFacebookAds: false, hasGBP: false, hasContactForm: false, fastLoad: true,
}

function row(site, timestamp = checkedAt, userId = 'member') {
  return {
    user_id: userId, website: site, website_hash: hash(site), checked_at: timestamp,
    result: { score: 25, details, opportunityEvidence: {
      website: site, checkedPage: site, checkedAt: timestamp, findings: ['missing_viewport'],
    } },
  }
}

const state = {
  auth: { ok: true, user: { id: 'member' } },
  calls: { reads: 0, rate: 0, probe: 0, quota: 0, writes: 0 },
  rows: [row(website), row('https://other.test/', checkedAt, 'different-member'),
    row('https://stale.test/', new Date(checkedAtMs - 7 * 24 * 60 * 60_000).toISOString()),
    row('https://future.test/', new Date(checkedAtMs + 60_000).toISOString())],
  cacheUnavailable: false,
  probed: { ok: true, elapsedMs: 10, body: '<html><head><title>Example</title></head><body>private-body</body></html>' },
  readClient: { from(table) {
    assert.equal(table, 'website_check_observations')
    return { select: () => ({ eq(column, memberId) {
      assert.equal(column, 'user_id')
      return { in(hashColumn, hashes) {
        assert.equal(hashColumn, 'website_hash')
        return { async gte(timestampColumn) {
          assert.equal(timestampColumn, 'checked_at')
          state.calls.reads++
          if (state.cacheUnavailable) return { error: { code: 'PGRST205' } }
          return { data: state.rows.filter((entry) => entry.user_id === memberId && hashes.includes(entry.website_hash)) }
        } }
      } }
    } }) }
  } },
  writeClient: { async rpc(name, inputs) {
    assert.equal(name, 'record_website_check_observation')
    assert.equal(inputs.p_user_id, 'member')
    assert.equal(inputs.p_website_hash, hash(inputs.p_website))
    assert.ok(!JSON.stringify(inputs).includes('private-body'))
    state.calls.writes++
  } },
}
globalThis[dependencies] = state
const { POST: cachedChecks } = await import('../src/app/api/leads/enrich/health/cache/route.ts')
const { POST: healthCheck } = await import('../src/app/api/leads/enrich/health/route.ts').finally(() => hooks.deregister())
const request = (body) => new Request('https://leadzipp.test/checks', { method: 'POST', body: JSON.stringify(body) })

test('website checks reuse only the user’s fresh exact observations before performing live work', async (t) => {
  t.mock.method(Date, 'now', () => checkedAtMs)
  const malformed = row('https://malformed.test/')
  malformed.result = { ...malformed.result, details: { ...details, hasWebsite: 'true' } }
  state.rows.push(malformed)
  const response = await cachedChecks(request({ websites: [
    ' example.test/office#top ', 'https://example.test/other-office', 'other.test', 'stale.test', 'future.test', 'malformed.test',
  ] }))
  t.mock.restoreAll()
  assert.equal(response.headers.get('Cache-Control'), 'private, no-store')
  assert.deepEqual(await response.json(), { checks: [{ website: 'example.test/office#top', result: state.rows[0].result }] })
  assert.equal((await cachedChecks(request({ websites: Array(101).fill(website) }))).status, 400)
  assert.deepEqual(await (await cachedChecks(request({ websites: [] }))).json(), { checks: [] })
  assert.deepEqual(await (await healthCheck(request({ website }))).json(), state.rows[0].result)
  assert.deepEqual(state.calls, { reads: 2, rate: 0, probe: 0, quota: 0, writes: 0 })

  const live = await healthCheck(request({ website: 'https://example.test/other-office' }))
  assert.deepEqual((await live.json()).opportunityEvidence.findings, ['missing_viewport'])
  assert.deepEqual(state.calls, { reads: 3, rate: 1, probe: 1, quota: 1, writes: 1 })

  state.probed = { ...state.probed, body: '<head><title>Access denied</title></head>' }
  const challenge = await healthCheck(request({ website: 'https://example.test/challenge' }))
  assert.equal((await challenge.json()).opportunityEvidence, undefined)
  assert.equal(state.calls.writes, 1)

  state.cacheUnavailable = true
  assert.deepEqual(await (await cachedChecks(request({ websites: [website] }))).json(), { checks: [] })
  assert.deepEqual(state.calls, { reads: 5, rate: 2, probe: 2, quota: 2, writes: 1 })

  state.auth = { ok: false, response: Response.json({}, { status: 401 }) }
  assert.equal((await cachedChecks(request({ websites: [website] }))).status, 401)
  assert.equal((await healthCheck(request({ website }))).status, 401)
  assert.equal(state.calls.reads, 5)
})
