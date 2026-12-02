import assert from 'node:assert/strict'
import { registerHooks } from 'node:module'
import test from 'node:test'
import { strToU8, zipSync } from 'fflate'

const hooks = registerHooks({
  resolve(specifier, context, next) {
    const url = specifier.startsWith('@/') ? new URL(`../src/${specifier.slice(2)}.ts`, import.meta.url).href : specifier
    return next(url, context)
  },
})
const { resolveOpenLocation } = await import('../src/lib/openGeocode.ts').finally(() => hooks.deregister())

test('the city search uses Census towns after checking the world catalog and declines ambiguous towns', async (t) => {
  const rows = [
    'USPS|GEOID|GEOIDFQ|ANSICODE|NAME|LSAD|FUNCSTAT|ALAND|AWATER|ALAND_SQMI|AWATER_SQMI|INTPTLAT|INTPTLONG',
    'MT|3079525|1600000US3079525|02413469|West Yellowstone town|43|A|2350777|0|0.908|0.|44.662183|-111.107022',
    'CA|0673638|1600000US0673638|02374192|Spring Valley CDP|57|S|1|0|1|0|32.726|-117.007',
    'CA|0673652|1600000US0673652|02408765|Spring Valley CDP|57|S|1|0|1|0|39.074|-122.594',
  ]
  const zip = zipSync({ '2026_Gaz_place_national.txt': strToU8(rows.join('\n')) })
  let censusCalls = 0
  t.mock.method(globalThis, 'fetch', async (input) => {
    const url = new URL(input)
    if (url.hostname === 'raw.githubusercontent.com') {
      return Response.json({ features: [{ properties: {
        name: 'Valletta', latitude: 35.9, longitude: 14.5, iso_a2: 'MT',
      } }] })
    }
    if (url.hostname === 'www2.census.gov') {
      censusCalls++
      return new Response(zip)
    }
    assert.equal(url.href, 'https://api.zippopotam.us/us/59758')
    return Response.json({
      'post code': '59758', 'country abbreviation': 'US', places: [{
        'place name': 'West Yellowstone', state: 'Montana', 'state abbreviation': 'MT', latitude: '44.9125', longitude: '-111.186',
      }],
    })
  })

  assert.equal((await resolveOpenLocation('Valletta, MT')).countryCode, 'MT')
  assert.equal(censusCalls, 0)
  const town = await resolveOpenLocation('West Yellowstone, MT')
  assert.equal(town.displayName, 'West Yellowstone, MT, United States')
  assert.equal(town.lat, 44.662183)
  assert.equal((await resolveOpenLocation('West Yellowstone, montana', 'US')).stateAbbr, 'MT')
  assert.equal(await resolveOpenLocation('Spring Valley, CA', 'US'), null)
  assert.equal(await resolveOpenLocation('West Yellowstone', 'CA'), null)
  assert.equal((await resolveOpenLocation('59758', 'US')).lat, 44.9125)
  assert.equal(censusCalls, 1)
})
