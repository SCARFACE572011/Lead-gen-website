import assert from 'node:assert/strict'
import test from 'node:test'
import { loadTypeScriptModule, modulePath } from './helpers/load-typescript-module.mjs'

const stub = modulePath('tests/helpers/stubs/overture-world-parquet.ts')
const { loadOvertureArea, resolveLatestOvertureRelease } = await loadTypeScriptModule(modulePath('src/lib/providers/overtureWorldSource.ts'), {
  hyparquet: stub,
  'hyparquet-compressors': stub,
})

const bounds = [-0.2, 51.4, -0.1, 51.6]
const allowed = { dataset: 'Meta', license: 'CDLA-Permissive-2.0' }
const restaurant = {
  id: 'london-restaurant', names: { primary: 'A London Restaurant' },
  taxonomy: { primary: 'restaurant', hierarchy: ['food_and_drink'], alternates: ['british_restaurant'] },
  bbox: { xmin: -0.15, ymin: 51.5 }, confidence: 0.9, operating_status: 'open',
  sources: [allowed], websites: ['https://restaurant.example.com'], phones: ['+44 20 7946 0000'],
  addresses: [{ freeform: '1 Test Street', locality: 'London', region: 'England', postcode: 'SW1A 1AA', country: 'gb' }],
}

function group([west, south, east, north], rows) {
  return {
    num_rows: rows, total_byte_size: 512,
    columns: [
      { meta_data: { path_in_schema: ['bbox', 'xmin'], statistics: { min: west, max: east } } },
      { meta_data: { path_in_schema: ['bbox', 'ymin'], statistics: { min: south, max: north } } },
    ],
  }
}

function fixture(t, release, options = {}) {
  const requests = []
  const callState = {
    groups: options.groups ?? [group([1, 51, 2, 52], 20), group(bounds, 10)],
    rows: options.rows ?? [restaurant],
    groupReads: [],
  }
  globalThis.overtureWorldFixture = callState
  t.after(() => { delete globalThis.overtureWorldFixture })
  const folder = `/${release}/places/place/`
  const path = `/release/${release}/theme=places/type=place/part-0.zstd.parquet`
  const source = (host) => ({ href: `https://${host}${path}`, 'file:size': 64 })
  t.mock.method(global, 'fetch', async (raw, init) => {
    const url = new URL(raw)
    requests.push(url)
    if (url.hostname === 'stac.overturemaps.org') {
      if (url.pathname === `${folder}collection.json`) {
        return Response.json({ links: [{ rel: 'item', href: options.href ?? `${folder}0/0.json` }] })
      }
      return Response.json({ bbox: options.partitionBounds ?? bounds, assets: {
        azure: source('overturemapswestus2.blob.core.windows.net'),
        aws: source('overturemaps-us-west-2.s3.us-west-2.amazonaws.com'),
      } })
    }
    if (options.rejectRanges || (options.azureUnavailable && url.hostname.endsWith('blob.core.windows.net')) ||
        (options.transientGroupFailure && callState.groupReads.length === 2)) {
      return new Response('temporarily unavailable', { status: 503 })
    }
    const [start, end] = init.headers.Range.slice(6).split('-').map(Number)
    const size = end - start + 1
    return new Response(new Uint8Array(size), { status: 206, headers: {
      'Content-Range': `bytes ${start}-${end}/64`, 'Content-Length': String(size),
    } })
  })
  return { ...callState, requests }
}

test('the worldwide source prunes row groups, preserves contact/license fields, and shares in-flight areas', async (t) => {
  const release = '2090-01-01.0'
  const state = fixture(t, release, { rows: [
    restaurant,
    restaurant,
    { ...restaurant, id: 'outside', bbox: { xmin: 2, ymin: 51.5 } },
    { ...restaurant, id: 'closed', operating_status: 'permanently_closed' },
    { ...restaurant, id: 'licensed-out', sources: [allowed, { dataset: 'Other', license: 'Apache-2.0' }] },
    { ...restaurant, id: 'no-provenance', sources: [] },
    { ...restaurant, id: 'low-confidence', confidence: 0.3 },
  ] })
  const first = loadOvertureArea(bounds, release)
  assert.equal(first, loadOvertureArea(bounds, release))
  const result = await first
  assert.equal(result.partial, false)
  assert.deepEqual(state.groupReads, [20])
  assert.equal(result.records.length, 1)
  assert.deepEqual(result.records[0], {
    id: 'london-restaurant', name: 'A London Restaurant', basicCategory: 'restaurant',
    categories: ['restaurant', 'food_and_drink', 'british_restaurant'],
    address: '1 Test Street', city: 'London', state: 'England', zipCode: 'SW1A 1AA',
    phone: '+44 20 7946 0000', websites: ['https://restaurant.example.com'],
    lat: 51.5, lon: -0.15, confidence: 0.9, countryCode: 'GB', sources: [allowed],
  })
  assert.equal(await loadOvertureArea(bounds, release), result)
  assert.deepEqual(state.groupReads, [20])
})

test('the worldwide source can fall back to the other official mirror', async (t) => {
  const release = '2090-02-01.0'
  const state = fixture(t, release, { azureUnavailable: true })
  const result = await loadOvertureArea(bounds, release)
  assert.equal(result.partial, false)
  assert.equal(result.records.length, 1)
  assert.ok(state.requests.some((url) => url.hostname.endsWith('blob.core.windows.net')))
  assert.ok(state.requests.some((url) => url.hostname.endsWith('amazonaws.com')))
})

test('the worldwide source throws on a failed download with no usable rows', async (t) => {
  const release = '2090-03-01.0'
  fixture(t, release, { rejectRanges: true })
  await assert.rejects(loadOvertureArea(bounds, release), /could not complete/)
})

test('the worldwide source marks a bounded scan partial and preserves usable rows', async (t) => {
  const release = '2090-04-01.0'
  const state = fixture(t, release, { groups: [group(bounds, 10), group(bounds, 180_001)] })
  const result = await loadOvertureArea(bounds, release)
  assert.equal(result.partial, true)
  assert.equal(result.records.length, 1)
  assert.equal(await loadOvertureArea(bounds, release), result)
  assert.deepEqual(state.groupReads, [0])
})

test('transient partial responses do not pin an incomplete area', async (t) => {
  const release = '2090-07-01.0'
  const state = fixture(t, release, { groups: [group(bounds, 10), group(bounds, 10)], transientGroupFailure: true })
  assert.equal((await loadOvertureArea(bounds, release)).partial, true)
  assert.equal((await loadOvertureArea(bounds, release)).partial, false)
  assert.deepEqual(state.groupReads, [0, 10, 0, 10])
})

test('no parquet data is downloaded for a location outside the indexed partitions', async (t) => {
  const release = '2090-05-01.0'
  const state = fixture(t, release, { partitionBounds: [1, 51, 2, 52] })
  assert.deepEqual(await loadOvertureArea(bounds, release), { records: [], partial: false })
  assert.ok(state.requests.every((url) => url.hostname === 'stac.overturemaps.org'))
})

test('off-origin partition links are rejected without fetching them', async (t) => {
  const release = '2090-06-01.0'
  const state = fixture(t, release, { href: 'https://example.invalid/place/0/0.json' })
  await assert.rejects(loadOvertureArea(bounds, release), /invalid partition URL/)
  assert.equal(state.requests.length, 1)
})

test('the latest release must come from a valid official catalog and is shared across requests', async (t) => {
  let calls = 0
  t.mock.method(global, 'fetch', async (url) => {
    assert.equal(url, 'https://stac.overturemaps.org/catalog.json')
    calls++
    return Response.json({ latest: calls === 1 ? '../invalid-path' : '2090-01-01.0' })
  })
  await assert.rejects(resolveLatestOvertureRelease(), /invalid latest release/)
  assert.equal(await resolveLatestOvertureRelease(), '2090-01-01.0')
  assert.equal(await resolveLatestOvertureRelease(), '2090-01-01.0')
  assert.equal(calls, 2)
})
