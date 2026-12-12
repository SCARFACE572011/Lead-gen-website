import assert from 'node:assert/strict'
import test from 'node:test'
import { loadTypeScriptModule, modulePath } from './helpers/load-typescript-module.mjs'

const { savedLeadHref, savedLeadIdFromHash, savedPageOffset } = await loadTypeScriptModule(
  modulePath('src/lib/savedLeadLink.ts'),
)

test('saved lead links round-trip a single provider ID without a query parameter', () => {
  for (const id of ['overture_28ff', 'legacy/+?#&=%21:place', 'café La Plata', 'a'.repeat(512)]) {
    const url = new URL(savedLeadHref(id), 'https://leadzipp.com')
    assert.equal(url.pathname, '/saved')
    assert.equal(url.search, '')
    assert.equal(savedLeadIdFromHash(url.hash), id)
  }
})

test('ordinary navigation and malformed saved-lead links cannot request a row', () => {
  for (const hash of ['', '#main-content', '#other=x']) assert.equal(savedLeadIdFromHash(hash), null)
  for (const hash of ['#lead=', '#lead=%', '#lead=%FF', '#lead=%00', '#lead=%20', '#lead=' + 'a'.repeat(513)]) {
    assert.equal(savedLeadIdFromHash(hash), '')
  }
})

test('an older saved lead cannot cause pages to skip a record or count a removed row', () => {
  const loaded = [{ id: 'a' }, { id: 'b' }]
  const extra = new Set(['d'])
  assert.equal(savedPageOffset(loaded, extra), 2)
  assert.equal(savedPageOffset([...loaded, { id: 'd' }], extra), 2)
  extra.delete('d')
  assert.equal(savedPageOffset([...loaded, { id: 'd' }, { id: 'c' }], extra), 4)
})
