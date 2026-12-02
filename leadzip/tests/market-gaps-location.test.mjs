import assert from 'node:assert/strict'
import test from 'node:test'
import { loadTypeScriptModule, modulePath } from './helpers/load-typescript-module.mjs'

const stub = modulePath('tests/helpers/stubs/search-dependent-routes.ts')
const aliases = Object.fromEntries([
  '@supabase/supabase-js',
  '@/lib/featureUsage',
  '@/lib/geocode',
  '@/lib/providers/leadDataProvider',
  '@/lib/ratelimit',
  '@/lib/requireActiveUser',
  '@/lib/supabase/server',
].map((specifier) => [specifier, stub]))
aliases['next/server'] = modulePath('tests/helpers/stubs/next-server.ts')
aliases['@/lib/leadsCache'] = modulePath('src/lib/leadsCache.ts')
aliases['@/lib/providers/overturePilotCoverage'] = modulePath('src/lib/providers/overturePilotCoverage.ts')

Object.assign(process.env, {
  NEXT_PUBLIC_SUPABASE_URL: 'https://test.example.com',
  SUPABASE_SERVICE_ROLE_KEY: 'test-key',
})

const { POST } = await loadTypeScriptModule(modulePath('src/app/api/leads/market-gaps/route.ts'), aliases)
const resolved = {
  lat: 52.52, lon: 13.4, city: 'Berlin', state: 'Berlin', stateAbbr: '',
  areaCode: '', countryCode: 'DE', displayName: 'Berlin, Germany', isUS: false,
}
const nearBerlin = { location: '10117', countryCode: 'DE' }
const empty = { leads: [], total: 0, source: 'overture_places' }
const outage = { ...empty, degraded: true }
const listing = { id: 'overture_listing', website: 'https://example.com', websiteStatus: 'listed', rating: null, reviewCount: null }
const unknownWebsite = { ...listing, id: 'unknown_site', website: '', websiteStatus: 'unknown' }

function post(body) {
  return POST(new Request('https://leadzipp.com/api/leads/market-gaps', {
    method: 'POST',
    body: JSON.stringify(body),
  }))
}

function fixture(t, options = {}) {
  const previousMode = process.env.LEADZIPP_DATA_MODE
  process.env.LEADZIPP_DATA_MODE = 'overture-pilot'
  t.after(() => {
    if (previousMode === undefined) delete process.env.LEADZIPP_DATA_MODE
    else process.env.LEADZIPP_DATA_MODE = previousMode
  })
  const state = { find: () => empty, resolve: () => resolved, writes: [], ...options }
  globalThis.searchDependentRoutes = state
  return state
}

test('geocodes an international postcode once and preserves the full total and sampled metrics', async (t) => {
  const lookups = []
  const geocodes = []
  const state = fixture(t, {
    resolve(params) {
      geocodes.push({ ...params })
      return resolved
    },
    checkLimit(limiter) {
      assert.equal(limiter, 'catalog-market-gaps')
      return { success: true, retryAfter: 0 }
    },
    find(params) {
      lookups.push(params)
      return params.category === 'Restaurants'
        ? { leads: [listing, unknownWebsite], total: 310, source: 'overture_places_limited', coverage: 'limited' }
        : empty
    },
  })

  const response = await post(nearBerlin)
  assert.equal(response.status, 200)
  assert.equal(geocodes.length, 1)
  assert.equal(geocodes[0].zipCode, '')
  assert.equal(geocodes[0].location, '10117')
  assert.equal(geocodes[0].countryCode, 'DE')
  assert.equal(lookups.length, 6)
  assert.ok(lookups.every((params) => params.resolved === resolved && params.radiusKm === 25))
  const result = await response.json()
  assert.equal(result.locationLabel, 'Berlin, Germany')
  assert.equal(result.countryCode, 'DE')
  assert.equal(result.location, '10117')
  assert.equal(result.radiusKm, 25)
  assert.equal(result.limitedCoverage, true)
  assert.equal(result.rankedByOpportunity, false)
  const restaurant = result.categories.find((entry) => entry.category === 'Restaurants')
  assert.equal(restaurant.total, 310)
  assert.equal(restaurant.sampleSize, 2)
  assert.equal(restaurant.websiteListingsCounted, 2)
  assert.equal(restaurant.websiteListedPct, 50)
  assert.equal(restaurant.noWebsitePct, null)
  assert.equal(restaurant.weakRatingPct, null)
  assert.equal(restaurant.avgRating, null)
  assert.equal(restaurant.avgReviews, null)
  assert.equal(state.featureReservations, 1)
  assert.equal(state.writes[0].row[0].total, 310)
  assert.match(state.writes[0].row[0].cache_key, /intl:de:10117\|Restaurants\|25km$/)
})

test('open-data category outages return no result and consume no monthly analysis', async (t) => {
  const state = fixture(t, { find: () => outage })
  const response = await post(nearBerlin)
  assert.equal(response.status, 503)
  assert.equal((await response.json()).code, 'market_gaps_unavailable')
  assert.equal(state.featureReservations, undefined)
  assert.deepEqual(state.writes, [])
})

test('existing array caches stay usable without geocoding or inventing a coverage note', async (t) => {
  const state = fixture(t, {
    cached: { leads: [listing], total: 310, source: 'overture_places_limited' },
    resolve: () => assert.fail('cached analysis queried the location service'),
    find: () => assert.fail('cached analysis queried the listings provider'),
  })
  const response = await post(nearBerlin)
  assert.equal(response.status, 200)
  const result = await response.json()
  assert.equal(result.locationLabel, '10117')
  assert.equal(result.countryCode, 'DE')
  assert.equal(result.limitedCoverage, true)
  assert.equal(result.coverageNote, undefined)
  assert.equal(result.partialData, false)
  assert.ok(result.categories.every((category) => category.fromCache && category.total === 310))
  assert.ok(result.categories.every((category) => category.websiteListingsCounted === 1 && category.websiteListedPct === 100))
  assert.equal(state.featureReservations, undefined)
  assert.deepEqual(state.writes, [])
})

test('warm catalog hits keep the resolved country, location label, and actual coverage', async (t) => {
  const city = { location: 'Berlin' }
  const coverageNote = 'Listings within 10 km of the resolved location center. The source returned only part of this area.'
  const state = fixture(t, {
    find: () => ({
      leads: [listing], total: 310, websiteListedCount: 155,
      source: 'overture_places_limited', coverage: 'limited', coverageNote,
    }),
  })

  const fresh = await post(city)
  assert.equal(fresh.status, 200)
  const freshResult = await fresh.json()
  assert.equal(freshResult.locationLabel, 'Berlin, Germany')
  assert.equal(freshResult.countryCode, 'DE')
  assert.equal(freshResult.coverageNote, coverageNote)
  assert.equal(freshResult.radiusKm, 25)
  assert.ok(freshResult.categories.every((category) =>
    category.sampleSize === 1 && category.websiteListingsCounted === 310 && category.websiteListedPct === 50))
  assert.equal(state.featureReservations, 1)
  assert.equal(state.writes[0].row.length, 6)
  for (const row of state.writes[0].row) {
    assert.deepEqual(row.leads, {
      version: 1, leads: [listing], countryCode: 'DE', locationLabel: 'Berlin, Germany', coverageNote, websiteListedCount: 155,
    })
  }

  state.cached = JSON.parse(JSON.stringify(state.writes[0].row[0]))
  let warmGeocodes = 0
  let warmProviderCalls = 0
  state.resolve = () => { warmGeocodes++; return resolved }
  state.find = () => { warmProviderCalls++; return empty }
  const warm = await post(city)
  assert.equal(warm.status, 200)
  const warmResult = await warm.json()
  assert.equal(warmResult.locationLabel, freshResult.locationLabel)
  assert.equal(warmResult.countryCode, freshResult.countryCode)
  assert.equal(warmResult.coverageNote, freshResult.coverageNote)
  assert.equal(warmResult.radiusKm, freshResult.radiusKm)
  assert.equal(warmResult.limitedCoverage, true)
  assert.ok(warmResult.categories.every((category) => category.fromCache && category.total === 310))
  assert.ok(warmResult.categories.every((category) => category.websiteListingsCounted === 310 && category.websiteListedPct === 50))
  assert.equal(warmGeocodes, 0)
  assert.equal(warmProviderCalls, 0)
  assert.equal(state.featureReservations, 1)
  assert.equal(state.writes.length, 1)
})

test('an unsupported area and a rate limiter outage stay distinct from empty listings', async (t) => {
  const state = fixture(t, { find: () => ({ ...empty, coverage: 'outside' }) })
  const outside = await post(nearBerlin)
  assert.equal(outside.status, 422)
  assert.equal((await outside.json()).code, 'outside_coverage')
  t.mock.method(console, 'warn', () => {})
  state.checkLimit = () => { throw new Error('fixture rate limit service offline') }
  state.find = () => assert.fail('provider called after rate limiter error')
  const unavailable = await post(nearBerlin)
  assert.equal(unavailable.status, 503)
  assert.equal((await unavailable.json()).code, 'market_gaps_unavailable')
  assert.equal(state.featureReservations, undefined)
})

test('ZIP+4 normalizes to the US cache path and known rows stay visible after a category outage', async (t) => {
  const state = fixture(t, {
    find(params) {
      assert.equal(params.zipCode, '18901')
      assert.equal(params.location, undefined)
      assert.equal(params.countryCode, 'US')
      assert.equal(params.radiusMiles, 25)
      return params.category === 'Dentists'
        ? { leads: [listing], total: 1, source: 'overture_places' }
        : outage
    },
  })
  const response = await post({ zipCode: '18901-1234' })
  assert.equal(response.status, 200)
  const result = await response.json()
  assert.equal(result.partialData, true)
  assert.equal(result.categories[0].category, 'Dentists')
  assert.equal(result.categories[0].total, 1)
  assert.equal(result.categories.filter((category) => category.error).length, 5)
  assert.equal(state.featureReservations, 1)
})
