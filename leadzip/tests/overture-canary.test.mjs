import assert from 'node:assert/strict'
import test from 'node:test'
import { loadTypeScriptModule, modulePath } from './helpers/load-typescript-module.mjs'

const stub = modulePath('tests/helpers/stubs/search-dependent-routes.ts')
const route = await loadTypeScriptModule(modulePath('src/app/api/cron/prefetch-leads/route.ts'), {
  'next/server': modulePath('tests/helpers/stubs/next-server.ts'),
  '@supabase/supabase-js': stub,
  '@/lib/providers/combinedProvider': stub,
  '@/lib/geocode': stub,
  '@/lib/leadsCache': modulePath('src/lib/leadsCache.ts'),
  '@/lib/providers/overturePilotCoverage': modulePath('src/lib/providers/overturePilotCoverage.ts'),
})

test('the pilot canary checks both markets and reports 503 on a broken catalog', async (t) => {
  const oldMode = process.env.LEADZIPP_DATA_MODE
  const oldSecret = process.env.CRON_SECRET
  process.env.LEADZIPP_DATA_MODE = 'overture-pilot'
  process.env.CRON_SECRET = 'fixture-secret'
  t.after(() => {
    if (oldMode === undefined) delete process.env.LEADZIPP_DATA_MODE
    else process.env.LEADZIPP_DATA_MODE = oldMode
    if (oldSecret === undefined) delete process.env.CRON_SECRET
    else process.env.CRON_SECRET = oldSecret
    delete globalThis.searchDependentRoutes
  })
  t.mock.method(console, 'error', () => {})

  const calls = []
  let outage = false
  const state = {
    writes: [],
    find(params) {
      calls.push(params)
      if (outage && params.zipCode === '90012') return { leads: [], total: 0, degraded: true }
      return { leads: [{ id: 'fixture' }], total: 248, coverage: 'limited' }
    },
  }
  globalThis.searchDependentRoutes = state
  const url = 'https://leadzipp.com/api/cron/prefetch-leads'
  assert.equal((await route.GET(new Request(url))).status, 401)
  assert.deepEqual(calls, [])

  const cronRequest = new Request(url, { headers: { authorization: 'Bearer fixture-secret' } })
  const healthy = await route.GET(cronRequest)
  assert.equal(healthy.status, 200)
  assert.equal((await healthy.json()).healthy, true)
  assert.deepEqual(calls.map(({ zipCode, category, pageSize }) => [zipCode, category, pageSize]), [
    ['18901', 'Restaurants', 1], ['90012', 'Restaurants', 1],
  ])

  outage = true
  const failed = await route.GET(cronRequest)
  assert.equal(failed.status, 503)
  assert.equal((await failed.json()).checks.find(({ zipCode }) => zipCode === '90012').healthy, false)
  assert.deepEqual(state.writes, [])
})
