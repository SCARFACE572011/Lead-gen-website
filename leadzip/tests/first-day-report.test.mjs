import assert from 'node:assert/strict'
import { generateKeyPairSync, sign } from 'node:crypto'
import test from 'node:test'
import { loadTypeScriptModule, modulePath } from './helpers/load-typescript-module.mjs'

const { pilotReport } = await loadTypeScriptModule(modulePath('src/app/api/reports/first-day-saves/pilot.ts'))
const url = 'https://leadzipp.com/api/reports/first-day-saves'
const { privateKey, publicKey } = generateKeyPairSync('ed25519')
const verifier = publicKey.export({ type: 'spki', format: 'der' })
const clock = new Date('2026-12-18T08:00:00Z')

function signed(at, { key = privateKey, target = url, method = 'GET', signatureUrl = url } = {}) {
  const seconds = Math.floor(at.getTime() / 1000)
  const payload = Buffer.from(['GET', signatureUrl, seconds].join('\n'))
  const sig = sign(null, payload, key).toString('base64url')
  return new Request(target, { method, headers: { authorization: 'LeadZippPilot ' + seconds + '.' + sig } })
}

test('only the current pilot signature for the exact GET can read counts', async () => {
  let reads = 0
  for (const request of [
    new Request(url), new Request(url, { headers: { authorization: 'Bearer invalid' } }),
    signed(clock, { key: generateKeyPairSync('ed25519').privateKey }),
    signed(clock, { method: 'POST' }), signed(clock, { signatureUrl: url + '/another' }),
    signed(clock, { target: url + '?filter=all' }),
    signed(clock, { target: url.replace('leadzipp.com', 'example.invalid') }),
    signed(new Date(clock.getTime() - 31000)), signed(new Date(clock.getTime() + 31000)),
  ]) {
    const response = await pilotReport(request, clock, verifier, async () => { reads++ })
    assert.equal(response.status, 401)
    assert.match(response.headers.get('cache-control'), /no-store/)
    assert.equal(await response.text(), '')
  }
  assert.equal(reads, 0)
})

test('the setup check reads no data, and expiry closes access even with a fresh signature', async () => {
  let reads = 0
  const read = async () => { reads++; return { joined: 0, eligible: 0, saved: 0 } }
  for (const [date, status] of [
    ['2026-12-11T23:59:59Z', 401], ['2026-12-12T23:59:59Z', 204],
    ['2026-12-20T00:00:00Z', 401], ['2026-12-21T08:00:00Z', 401],
  ]) {
    const now = new Date(date)
    const response = await pilotReport(signed(now), now, verifier, read)
    assert.equal(response.status, status)
    assert.equal(await response.text(), '')
  }
  assert.equal(reads, 0)
  for (const date of ['2026-12-13T00:00:00Z', '2026-12-19T23:59:59.999Z']) {
    const now = new Date(date)
    assert.equal((await pilotReport(signed(now), now, verifier, read)).status, 200)
  }
  assert.equal(reads, 2)
})

test('the response contains exactly three counters even on partial data', async () => {
  for (const saved of [null, 0, 6]) {
    const response = await pilotReport(signed(clock), clock, verifier, async asOf => {
      assert.equal(asOf, clock)
      return { joined: 20, eligible: 20, saved, extra: 'private', raw: [{ id: 'fixture' }] }
    })
    assert.equal(response.status, 200)
    assert.equal(response.headers.get('cache-control'), 'private, no-store')
    assert.deepEqual(await response.json(), { joined: 20, eligible: 20, saved })
  }
})

test('fail closed on invalid counts and never include database errors', async () => {
  for (const read of [
    async () => { throw new Error('private failure') },
    async () => ({ joined: 21, eligible: 20, saved: 1 }),
    async () => ({ joined: 4, eligible: 5, saved: 1 }),
    async () => ({ joined: 5, eligible: 4, saved: 5 }),
    async () => ({ joined: 5, eligible: 4 }),
    async () => ({ joined: 5, eligible: 4, saved: 0.5 }),
  ]) {
    const response = await pilotReport(signed(clock), clock, verifier, read)
    assert.equal(response.status, 503)
    assert.equal(await response.text(), '')
  }
})
