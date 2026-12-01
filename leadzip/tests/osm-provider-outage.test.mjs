import assert from 'node:assert/strict'
import test from 'node:test'
import { loadTypeScriptModule, modulePath } from './helpers/load-typescript-module.mjs'

/**
 * OSM is the LAST resort in combinedProvider, so when Overpass is unreachable
 * every search in the product returns an empty list. On 2026-09-25 both public
 * Overpass endpoints were unreachable for >30s from two networks while every
 * other host the app calls answered in under a second — and the provider
 * reported that outage as `leads: []`, i.e. as "this area has no such
 * businesses".
 *
 * These tests pin the two behaviours that fixes it: try a mirror before giving
 * up, and when all endpoints fail say so instead of returning a bare empty.
 */

const { searchLeadsOSM } = await loadTypeScriptModule(
  modulePath('src/lib/providers/osmProvider.ts'),
  {
    '@/lib/geocode': modulePath('tests/helpers/stubs/osm-geocode.ts'),
    '@/lib/scoring': modulePath('src/lib/scoring.ts'),
    '@/lib/phoneFormatter': modulePath('src/lib/phoneFormatter.ts'),
  }
)

// `radiusMiles` is the field providers read (SearchParams); passing `radius`
// here makes the distance filter NaN and silently drops every lead.
const PARAMS = { zipCode: '75701', category: 'Restaurants', radiusMiles: 25 }

/** Run a search with a scripted fetch, returning the result and the URLs hit. */
async function searchWithFetch(handler) {
  const previousFetch = globalThis.fetch
  const urls = []
  globalThis.fetch = async (url, init) => {
    urls.push(String(url))
    return handler(String(url), init, urls.length)
  }
  try {
    return { result: await searchLeadsOSM({ ...PARAMS }), urls }
  } finally {
    globalThis.fetch = previousFetch
  }
}

function overpassOk(elements) {
  return {
    ok: true,
    status: 200,
    async json() {
      return { elements }
    },
  }
}

const CAFE = {
  type: 'node',
  id: 1,
  lat: 32.3515,
  lon: -95.3015,
  tags: { name: 'Tyler Coffee House', amenity: 'cafe', 'addr:city': 'Tyler' },
}

test('every Overpass endpoint failing is reported as degraded, not as an empty area', async () => {
  const { result, urls } = await searchWithFetch(async () => {
    throw new Error('connect ETIMEDOUT')
  })
  assert.equal(result.leads.length, 0)
  assert.equal(
    result.degraded,
    true,
    'an unreachable Overpass is an outage; calling it "no leads found" is what hid the September failure'
  )
  assert.ok(result.providerErrors?.includes('osm'))
  assert.ok(urls.length >= 2, `expected a mirror to be tried, only saw: ${urls.join(', ')}`)
})

test('a mirror rescues the search when the primary endpoint times out', async () => {
  const { result, urls } = await searchWithFetch(async (url) => {
    if (url.includes('overpass-api.de')) throw new Error('connect ETIMEDOUT')
    return overpassOk([CAFE])
  })
  assert.equal(result.degraded, undefined, 'a mirror succeeded, so this search is not degraded')
  assert.equal(result.leads.length, 1)
  assert.equal(result.leads[0].businessName, 'Tyler Coffee House')
  assert.equal(urls.length, 2, 'should stop as soon as a mirror answers')
})

test('an HTTP refusal (rate limit) also falls through to the mirror', async () => {
  const { result, urls } = await searchWithFetch(async (url) => {
    if (url.includes('overpass-api.de')) return { ok: false, status: 429, async json() { return {} } }
    return overpassOk([CAFE])
  })
  assert.equal(result.leads.length, 1, 'a 429 on the primary must not end the search')
  assert.equal(urls.length, 2)
})

test('a genuinely empty Overpass answer is NOT degraded', async () => {
  const { result } = await searchWithFetch(async () => overpassOk([]))
  assert.equal(result.leads.length, 0)
  assert.equal(
    result.degraded,
    undefined,
    'Overpass answered and the area really has none — this is an honest empty result'
  )
  assert.equal(result.locationLabel, 'Tyler, TX', 'empty answers still say where we looked')
})

test('the first endpoint answering means no mirror is contacted', async () => {
  const { urls } = await searchWithFetch(async () => overpassOk([CAFE]))
  assert.equal(urls.length, 1, 'must not spend a second request when the first succeeds')
  assert.match(urls[0], /overpass-api\.de/)
})
