import assert from 'node:assert/strict'
import test from 'node:test'
import { loadTypeScriptModule, modulePath } from './helpers/load-typescript-module.mjs'

const { savedLeadHref, savedLeadIdFromHash, savedPageOffset, restoreSavedLeadHash } = await loadTypeScriptModule(
  modulePath('src/lib/savedLeadLink.ts'),
)
const { safeAuthRedirect } = await loadTypeScriptModule(modulePath('src/lib/authRedirect.ts'))

test('signing back in restores the bookmarked lead without adding it to the page request', () => {
  const id = 'legacy/+?#&=%21:café'
  const bookmark = new URL(savedLeadHref(id), 'https://leadzipp.com')
  for (const target of ['/saved', '/saved?view=list']) {
    const login = new URL('/login', bookmark)
    login.searchParams.set('redirectTo', target)
    login.hash = bookmark.hash
    const destination = safeAuthRedirect(login.searchParams.get('redirectTo')) ?? '/dashboard'
    const restored = new URL(restoreSavedLeadHash(destination, login.hash), login)
    assert.equal(restored.pathname + restored.search, target)
    assert.equal(savedLeadIdFromHash(restored.hash), id)
  }
})

test('login ignores malformed fragments, unrelated paths and invalid redirects', () => {
  for (const hash of ['#main', '#lead=', '#lead=%FF', '#lead=%00', '#lead=%20', '#lead=' + 'a'.repeat(513)]) {
    assert.equal(restoreSavedLeadHash('/saved', hash), '/saved')
  }
  for (const target of ['/saved#lead=other', '/saved?view=list#other', '/saved-extra', '/search', '/dashboard']) {
    assert.equal(restoreSavedLeadHash(target, '#lead=test'), target)
  }
  for (const unsafe of ['//example.test/saved', 'https://example.test/saved', null]) {
    assert.equal(restoreSavedLeadHash(safeAuthRedirect(unsafe) ?? '/dashboard', '#lead=test'), '/dashboard')
  }
})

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
