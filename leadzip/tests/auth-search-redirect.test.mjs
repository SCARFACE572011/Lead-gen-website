import assert from 'node:assert/strict'
import test from 'node:test'
import matter from 'gray-matter'
import { loadTypeScriptModule, modulePath } from './helpers/load-typescript-module.mjs'

const { safeAuthRedirect, safeSearchAuthRedirect, searchLoginHref } = await loadTypeScriptModule(modulePath('src/lib/authRedirect.ts'))

test('dental audit signup returns to dentists with listed websites in the example ZIP', () => {
  const { data } = matter.read(modulePath('src/content/blog/dental-seo-audit-new-patients.md'))
  const redirectTo = safeSearchAuthRedirect(data.exampleSearch)
  assert.ok(redirectTo)
  const signup = new URL('/signup?' + new URLSearchParams({ redirectTo }), 'https://leadzipp.com')
  const destination = safeSearchAuthRedirect(signup.searchParams.get('redirectTo'))
  assert.equal(destination, redirectTo)
  const query = new URL(destination, signup).searchParams
  assert.equal(query.get('zip'), '18901')
  assert.equal(query.get('category'), 'Dentists')
  assert.equal(query.get('exactZip'), 'true')
  assert.equal(query.get('hasWebsite'), 'true')
})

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

test('session expiry restores only safe search fields for review without automatically searching', () => {
  for (const params of [
    { zipCode: '18901', exactZip: true, category: 'Roofing', websiteUnlisted: true, radiusMiles: 25 },
    { location: 'London, UK', countryCode: 'GB', radiusKm: 2, category: 'Hair & Beauty Salons', hasPhone: true },
  ]) {
    const login = new URL(searchLoginHref({ ...params, searchToken: 'private-value' }), 'https://leadzipp.com')
    const destination = safeSearchAuthRedirect(login.searchParams.get('redirectTo'))
    assert.ok(destination)
    const query = new URL(destination, 'https://leadzipp.com').searchParams
    assert.equal(query.get('setup'), '1')
    assert.equal(query.get('category'), params.category)
    assert.equal(query.get('zip') ?? query.get('location'), params.zipCode ?? params.location)
    assert.equal(query.get(params.zipCode ? 'websiteUnlisted' : 'hasPhone'), 'true')
    assert.equal(query.get(params.zipCode ? 'exactZip' : 'radiusKm'), params.zipCode ? 'true' : '2')
    assert.ok(!login.href.includes('private-value'))
  }
})
