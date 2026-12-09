import assert from 'node:assert/strict'
import test from 'node:test'
import { loadTypeScriptModule, modulePath } from './helpers/load-typescript-module.mjs'

const { safeAuthRedirect, safeSearchAuthRedirect } = await loadTypeScriptModule(modulePath('src/lib/authRedirect.ts'))

test('signed-in signup continuation preserves the exact search and its parameters', () => {
  const zip = '/search?zip=90026&category=Roofing&websiteUnlisted=true'
  const city = '/search?location=London%2C+UK&category=Hair+%26+Beauty+Salons&websiteUnlisted=true'
  assert.equal(safeSearchAuthRedirect(zip), zip)
  assert.equal(safeSearchAuthRedirect(city), city)
})

test('signed-in signup continuation accepts only the same-origin search page', () => {
  for (const unsafe of [
    null,
    'https://example.com/search',
    'https://leadzipp.com/search',
    '//example.com/search',
    '/\\example.com/search',
    '/search/../signup',
    '/search-tools',
    '/search/nested',
    '/signup?redirectTo=/search',
  ]) {
    assert.equal(safeSearchAuthRedirect(unsafe), null)
  }

  // General sign-in flows can still continue to their original internal page.
  assert.equal(safeAuthRedirect('/invite/example-token'), '/invite/example-token')
})
