import assert from 'node:assert/strict'
import test from 'node:test'
import { loadTypeScriptModule, modulePath } from './helpers/load-typescript-module.mjs'

/**
 * WHY THIS FILE EXISTS
 * --------------------
 * Production evidence, 2026-09-25: 86% of September searches returned zero
 * results, up from 3% in May, with no deploy in between. The cause was an
 * upstream provider failing while every layer below it reported the outcome as
 * an ordinary empty result. A user searching "Roofing, 75701" and an
 * infrastructure outage produced byte-identical responses, so the product
 * showed "no businesses found" for weeks while nothing was actually working.
 *
 * These tests pin the distinction: a provider that THREW must mark the result
 * degraded, and a provider that legitimately found nothing must not.
 */

const PROVIDER_STUB = modulePath('tests/helpers/stubs/search-providers.ts')

const { searchLeadsCombined } = await loadTypeScriptModule(
  modulePath('src/lib/providers/combinedProvider.ts'),
  {
    './googlePlacesProvider': PROVIDER_STUB,
    './yelpProvider': PROVIDER_STUB,
    './hereProvider': PROVIDER_STUB,
    './tomtomProvider': PROVIDER_STUB,
    './osmProvider': PROVIDER_STUB,
    './overturePlacesProvider': PROVIDER_STUB,
    '@/lib/providers/overturePilotCoverage': modulePath('src/lib/providers/overturePilotCoverage.ts'),
  }
)

const stub = await loadTypeScriptModule(PROVIDER_STUB)
const { buildCacheKey } = await loadTypeScriptModule(modulePath('src/lib/leadsCache.ts'), {
  '@/lib/providers/overturePilotCoverage': modulePath('src/lib/providers/overturePilotCoverage.ts'),
})

const PROVIDER_KEYS = [
  'GOOGLE_PLACES_API_KEY',
  'YELP_API_KEY',
  'HERE_API_KEY',
  'TOMTOM_API_KEY',
]

/** Run a search with an explicit set of configured provider keys. */
async function searchWith(keys, behaviours = {}) {
  const saved = {}
  for (const k of PROVIDER_KEYS) {
    saved[k] = process.env[k]
    if (keys.includes(k)) process.env[k] = 'test-key'
    else delete process.env[k]
  }
  stub.resetProviderStub()
  for (const [name, behaviour] of Object.entries(behaviours)) {
    stub.setProviderBehaviour(name, behaviour)
  }
  try {
    const result = await searchLeadsCombined({ zipCode: '75701', category: 'Roofing', radius: 25 })
    return { result, calls: stub.providerCalls() }
  } finally {
    for (const k of PROVIDER_KEYS) {
      if (saved[k] === undefined) delete process.env[k]
      else process.env[k] = saved[k]
    }
  }
}

test('a genuinely empty area is NOT reported as degraded', async () => {
  const { result } = await searchWith(['GOOGLE_PLACES_API_KEY'], {
    google_places: { kind: 'empty' },
    osm: { kind: 'empty' },
  })
  assert.equal(result.leads.length, 0)
  assert.notEqual(
    result.degraded,
    true,
    'nobody errored, so this is an honest "no businesses here" and must not claim an outage'
  )
})

test('the compiled open-data mode selects Overture with no runtime override', async (t) => {
  const before = process.env.NEXT_PUBLIC_LEADZIPP_PILOT
  const runtime = process.env.LEADZIPP_DATA_MODE
  process.env.NEXT_PUBLIC_LEADZIPP_PILOT = '1'
  delete process.env.LEADZIPP_DATA_MODE
  t.after(() => {
    if (before === undefined) delete process.env.NEXT_PUBLIC_LEADZIPP_PILOT
    else process.env.NEXT_PUBLIC_LEADZIPP_PILOT = before
    if (runtime === undefined) delete process.env.LEADZIPP_DATA_MODE
    else process.env.LEADZIPP_DATA_MODE = runtime
  })
  const { result, calls } = await searchWith(['GOOGLE_PLACES_API_KEY'], {
    overture_places: { kind: 'results', count: 1 },
  })
  assert.equal(result.total, 1)
  assert.deepEqual(calls, ['overture_places'])
  assert.match(buildCacheKey({ zipCode: '75701', category: 'Roofing', radiusMiles: 25 }), /^overture-pilot-v1:/)
})

test('a provider that throws marks the result degraded even when the fallback answers empty', async () => {
  const { result } = await searchWith(['GOOGLE_PLACES_API_KEY'], {
    google_places: { kind: 'throws', message: 'Places HTTP 403 REQUEST_DENIED' },
    osm: { kind: 'empty' },
  })
  assert.equal(result.leads.length, 0)
  assert.equal(
    result.degraded,
    true,
    'Google failed, so an empty list is an outage and must be labelled one'
  )
  assert.ok(
    result.providerErrors?.includes('google_places'),
    'the failing provider must be named so the outage is diagnosable from the response'
  )
})

test('the last-resort provider failing is also degradation, not emptiness', async () => {
  const { result } = await searchWith([], { osm: { kind: 'throws', message: 'Overpass timeout' } })
  assert.equal(result.leads.length, 0)
  assert.equal(result.degraded, true, 'OSM was the only hope and it threw')
  assert.ok(result.providerErrors?.includes('osm'))
})

test('results from a later provider still succeed, and stay undegraded when nothing threw', async () => {
  const { result, calls } = await searchWith(['GOOGLE_PLACES_API_KEY', 'YELP_API_KEY'], {
    google_places: { kind: 'empty' },
    yelp: { kind: 'results', count: 3 },
  })
  assert.equal(result.leads.length, 3)
  assert.equal(result.source, 'yelp')
  assert.notEqual(result.degraded, true)
  assert.deepEqual(calls, ['google_places', 'yelp'], 'must stop at the first provider with results')
})

test('a failed provider is disclosed even when a later provider returns leads', async () => {
  const { result } = await searchWith(['GOOGLE_PLACES_API_KEY', 'YELP_API_KEY'], {
    google_places: { kind: 'throws' },
    yelp: { kind: 'results', count: 2 },
  })
  assert.equal(result.leads.length, 2)
  assert.ok(
    result.providerErrors?.includes('google_places'),
    'the richest source silently dropping out is exactly the failure that hid for three weeks'
  )
})

test('a provider reporting its own outage without throwing still degrades the search', async () => {
  // The real production path: osmProvider catches its own Overpass failure and
  // returns degraded rather than throwing, so combinedProvider must honour the
  // flag instead of treating the empty list as an answer about the world.
  const { result } = await searchWith([], { osm: { kind: 'degraded' } })
  assert.equal(result.leads.length, 0)
  assert.equal(result.degraded, true)
  assert.ok(result.providerErrors?.includes('osm'))
})

test('providers without a configured key are skipped, not called', async () => {
  const { calls } = await searchWith([], { osm: { kind: 'empty' } })
  assert.deepEqual(calls, ['osm'], 'keyless providers must not be attempted')
})
