import assert from 'node:assert/strict'
import test from 'node:test'
import { loadTypeScriptModule, modulePath } from './helpers/load-typescript-module.mjs'
import { ACQUISITION_CAMPAIGN_METADATA_KEY, WEB_DESIGN_PILOT_CAMPAIGN } from '../src/lib/pilotAcquisition.mjs'

const stub = modulePath('tests/helpers/stubs/search-dependent-routes.ts')
const aliases = Object.fromEntries([
  '@supabase/supabase-js',
  'nodemailer',
  '@/lib/api-key',
  '@/lib/featureUsage',
  '@/lib/geocode',
  '@/lib/leadZippMail',
  '@/lib/planPolicy',
  '@/lib/productAccess',
  '@/lib/providers/combinedProvider',
  '@/lib/providers/leadDataProvider',
  '@/lib/ratelimit',
  '@/lib/requireActiveUser',
  '@/lib/searchUsage',
  '@/lib/siteUrl',
  '@/lib/supabase/server',
].map((specifier) => [specifier, stub]))
aliases['next/server'] = modulePath('tests/helpers/stubs/next-server.ts')
aliases['@/lib/leadsCache'] = modulePath('src/lib/leadsCache.ts')
aliases['@/lib/pilotAcquisition.mjs'] = modulePath('src/lib/pilotAcquisition.mjs')
aliases['@/lib/searchContinuation'] = modulePath('src/lib/searchContinuation.ts')
aliases['@/lib/providers/overturePlacesProvider'] = stub
aliases['@/lib/clientIp'] = modulePath('src/lib/clientIp.ts')
aliases['@/types/saved-search'] = modulePath('src/types/saved-search.ts')
aliases['@/lib/providers/overturePilotCoverage'] = modulePath('src/lib/providers/overturePilotCoverage.ts')
aliases['@/lib/auditReport'] = modulePath('src/lib/auditReport.ts')
aliases['@/lib/healthScore'] = modulePath('src/lib/healthScore.ts')
aliases['server-only'] = stub
aliases['@/lib/savedTerritories'] = modulePath('src/lib/savedTerritories.ts')
aliases['@/lib/savedTerritoryDiff'] = modulePath('src/lib/savedTerritoryDiff.ts')
aliases['@/lib/territoryWeeklyDigest'] = modulePath('src/lib/territoryWeeklyDigest.ts')
aliases['@/lib/websiteCheckCache'] = modulePath('src/lib/websiteCheckCache.ts')
aliases['@/lib/leadOpportunity'] = modulePath('src/lib/leadOpportunity.ts')

// Each import and request uses the test doubles above, including the mail transport.
Object.assign(process.env, {
  NEXT_PUBLIC_SUPABASE_URL: 'https://test.example.com',
  SUPABASE_SERVICE_ROLE_KEY: 'test-key',
  CRON_SECRET: 'test-key',
  GMAIL_USER: 'test@example.com',
  GMAIL_APP_PASSWORD: 'test-key',
})

const [interactive, marketGaps, api, digest, prefetch, audit] = await Promise.all([
  'leads/search', 'leads/market-gaps', 'v1/search', 'cron/alert-digest', 'cron/prefetch-leads', 'leads/audit',
].map((route) => loadTypeScriptModule(modulePath(`src/app/api/${route}/route.ts`), aliases)))
const guestPreview = await loadTypeScriptModule(modulePath('src/app/api/leads/search/preview/route.ts'), {
  'next/server': aliases['next/server'],
  '@/lib/clientIp': aliases['@/lib/clientIp'],
  '@/lib/openGeocode': stub,
  '@/lib/providers/overturePlacesProvider': stub,
  '@/lib/ratelimit': stub,
  '@/lib/requireActiveUser': stub,
  '@/lib/supabase/server': stub,
  '@/types/lead': modulePath('src/types/lead.ts'),
})

const empty = { leads: [], total: 0, source: 'osm' }
const outage = { ...empty, degraded: true, providerErrors: ['osm'] }
const fallback = { ...outage, leads: [{ id: 'known', businessName: 'Test restaurant' }], total: 1 }

function installProvider(result = outage) {
  const state = { find: typeof result === 'function' ? result : () => result, writes: [], activationAttempts: [], emails: [], released: [] }
  globalThis.searchDependentRoutes = state
  return state
}

function post(route, body) {
  return new Request(`https://leadzipp.com/api/${route}`, {
    method: 'POST',
    body: JSON.stringify(body),
    headers: { authorization: 'Bearer test-key' },
  })
}

function cron(route) {
  return new Request(`https://leadzipp.com/api/cron/${route}`, {
    headers: { authorization: 'Bearer test-key' },
  })
}

function previewPost(body, cookies = new Map()) {
  return Object.assign(post('leads/search/preview', body), { cookies })
}

test('signed-out callers only get the limited preview and must sign up for another search', async () => {
  const lead = { businessName: 'Example Plumbing', category: 'Plumbing', website: 'https://example.org', phone: '555-5555' }
  let providerCalls = 0
  const state = installProvider((params) => {
    assert.equal(params.websiteUnlisted, undefined)
    providerCalls++
    return { leads: [lead, lead, lead, lead], total: 4, coverage: 'covered' }
  })
  state.signedOut = true
  const first = await guestPreview.POST(previewPost({ location: '90026' }))
  assert.equal(first.status, 200)
  const previewLead = { businessName: lead.businessName, category: lead.category, websiteListed: true }
  assert.deepEqual(await first.json(), { locationLabel: '90026', leads: [previewLead, previewLead, previewLead] })
  assert.deepEqual(state.writes, [])
  assert.equal(state.reservations, undefined)

  const second = await guestPreview.POST(previewPost({ location: '18901' }, first.cookies))
  assert.equal(second.status, 401)
  assert.equal((await second.json()).code, 'signup_required')
  // Refreshing without the cookie or calling the dashboard API directly still gates the search.
  assert.equal((await guestPreview.POST(previewPost({ location: '18901' }))).status, 401)
  assert.equal((await interactive.POST(post('leads/search', { zipCode: '18901' }))).status, 401)
  assert.equal(providerCalls, 1)
})

test('the guest website-unlisted preview filters the requested ZIP and trade before slicing', async () => {
  const state = installProvider((params) => {
    assert.equal(params.zipCode, '90026')
    assert.equal(params.category, 'Plumbers')
    assert.equal(params.exactZip, true)
    assert.equal(params.websiteUnlisted, true)
    assert.equal(params.pageSize, 3)
    return {
      leads: [{ businessName: 'Example Plumbing', category: 'Plumbers', website: '', websiteStatus: 'unknown' }],
      total: 1,
      coverage: 'covered',
    }
  })
  state.signedOut = true

  const response = await guestPreview.POST(previewPost({ location: '90026', category: 'Plumbers', websiteUnlisted: true }))

  assert.equal(response.status, 200)
  assert.deepEqual(await response.json(), {
    locationLabel: '90026',
    leads: [{ businessName: 'Example Plumbing', category: 'Plumbers', websiteListed: false }],
  })
})

test('an empty filtered preview leaves the guest allowance available for another search', async () => {
  const state = installProvider(empty)
  state.signedOut = true
  const response = await guestPreview.POST(previewPost({ location: '90026', category: 'Plumbers', websiteUnlisted: true }))
  assert.equal(response.status, 200)
  assert.deepEqual(await response.json(), { locationLabel: '90026', leads: [], canRetry: true })
  assert.equal(response.cookies.has('leadzipp_preview_used'), false)
  assert.equal(state.previewReservation, undefined)

  state.find = () => ({
    leads: [{ businessName: 'Example Bistro', category: 'Restaurants', websiteStatus: 'unknown' }],
    total: 1,
    coverage: 'covered',
  })
  const retry = await guestPreview.POST(previewPost({ location: '90026', category: 'Restaurants', websiteUnlisted: true }))
  assert.equal(retry.status, 200)
  assert.equal(retry.cookies.has('leadzipp_preview_used'), true)
  assert.equal((await retry.json()).leads[0].businessName, 'Example Bistro')
})

test('invalid, interrupted and empty guest searches leave the preview available until a match', async () => {
  const state = installProvider(outage)
  state.signedOut = true
  assert.equal((await guestPreview.POST(previewPost({ location: '00000' }))).status, 422)
  assert.equal(state.previewReservation, undefined)
  assert.equal((await guestPreview.POST(previewPost({ location: '90026' }))).status, 503)
  assert.equal(state.previewReservation, undefined)
  state.find = () => empty
  const noMatches = await guestPreview.POST(previewPost({ location: '90026' }))
  assert.equal(noMatches.status, 200)
  assert.deepEqual(await noMatches.json(), { locationLabel: '90026', leads: [], canRetry: true })
  assert.equal(noMatches.cookies.has('leadzipp_preview_used'), false)
  assert.equal(state.previewReservation, undefined)

  state.find = () => ({ leads: [{ businessName: 'Sample Coffee' }], total: 1, coverage: 'covered' })
  const done = await guestPreview.POST(previewPost({ location: '18901' }, noMatches.cookies))
  assert.equal(done.status, 200)
  assert.equal(done.cookies.has('leadzipp_preview_used'), true)
  assert.equal(state.previewReservation, 'complete')
  assert.equal((await guestPreview.POST(previewPost({ location: '18901' }))).status, 401)
})

test('retrying an empty category preview still checks the guest burst limit before searching', async () => {
  let calls = 0
  const state = installProvider(() => { calls++; return empty })
  state.signedOut = true
  const request = { location: '90026', category: 'Plumbers' }
  const first = await guestPreview.POST(previewPost(request))
  assert.equal((await first.json()).canRetry, true)
  state.checkLimit = (limiter) => {
    assert.equal(limiter, 'search-anon-burst')
    return { success: false, retryAfter: 45 }
  }
  const retry = await guestPreview.POST(previewPost({ location: '90026' }, first.cookies))
  assert.equal(retry.status, 429)
  assert.equal(retry.headers['Retry-After'], '45')
  assert.equal(retry.cookies.has('leadzipp_preview_used'), false)
  assert.equal(state.previewReservation, undefined)
  assert.equal(calls, 1)
})

test('signed-in visitors bypass the guest search allowance', async () => {
  const state = installProvider(() => { assert.fail('Signed-in visitor is routed to dashboard search') })
  const response = await guestPreview.POST(previewPost({ location: '90026' }))
  assert.equal(response.status, 409)
  assert.equal((await response.json()).code, 'authenticated')
  assert.equal(state.previewReservation, undefined)
})

test('pilot blocks new shareable audits while legacy mode still validates requests', async (t) => {
  const originalMode = process.env.LEADZIPP_DATA_MODE
  t.after(() => {
    if (originalMode === undefined) delete process.env.LEADZIPP_DATA_MODE
    else process.env.LEADZIPP_DATA_MODE = originalMode
  })
  const state = installProvider()
  process.env.LEADZIPP_DATA_MODE = 'overture-pilot'
  const disabled = await audit.POST(post('leads/audit', { lead: { businessName: 'Pilot listing' } }))
  assert.equal(disabled.status, 403)
  assert.match((await disabled.json()).error, /unavailable during the pilot/)
  assert.deepEqual(state.writes, [])

  delete process.env.LEADZIPP_DATA_MODE
  assert.equal((await audit.POST(post('leads/audit', {}))).status, 400)
})

test('pilot coverage errors stop before calling a provider or recording usage', async (t) => {
  const originalMode = process.env.LEADZIPP_DATA_MODE
  process.env.LEADZIPP_DATA_MODE = 'overture-pilot'
  t.after(() => {
    if (originalMode === undefined) delete process.env.LEADZIPP_DATA_MODE
    else process.env.LEADZIPP_DATA_MODE = originalMode
  })
  const state = installProvider(() => { assert.fail('Out-of-area search reached its provider') })
  state.resolve = () => {
    const failure = new Error('Postal code could not be resolved')
    failure.name = 'LocationNotFoundError'
    throw failure
  }
  const response = await interactive.POST(post('leads/search', { zipCode: '00000' }))
  assert.equal(response.status, 422)
  assert.equal((await response.json()).code, 'invalid_location')
  assert.deepEqual(state.writes, [])
  assert.deepEqual(state.released, [])
})

test('a limited worldwide scan can offer other listings without logging a false zero or charging for it', async (t) => {
  process.env.LEADZIPP_DATA_MODE = 'overture-pilot'
  t.after(() => { delete process.env.LEADZIPP_DATA_MODE })
  const state = installProvider((params) => params.category
    ? { leads: [], total: 0, coverage: 'limited', degraded: true }
    : { leads: [{ id: 'nearby' }], total: 500, coverage: 'limited' })
  const response = await interactive.POST(post('leads/search', {
    location: '10115', countryCode: 'DE', radiusKm: 2, category: 'Roofing',
  }))
  assert.equal(response.status, 200)
  const result = await response.json()
  assert.equal(result.degraded, true)
  assert.equal(result.alternatives.total, 500)
  assert.deepEqual(state.released, ['test-receipt'])
  assert.deepEqual(state.writes, [])
})

test('a completed search with no matches leaves broader searches to the user', async (t) => {
  process.env.LEADZIPP_DATA_MODE = 'overture-pilot'
  t.after(() => { delete process.env.LEADZIPP_DATA_MODE })
  installProvider((params) => {
    assert.equal(params.category, 'Roofing')
    assert.equal(params.exactZip, true)
    return { leads: [], total: 0, coverage: 'covered' }
  })
  const response = await interactive.POST(post('leads/search', { zipCode: '18901', exactZip: true, category: 'Roofing', includeAlternatives: false }))
  assert.equal(response.status, 200)
  const result = await response.json()
  assert.equal(result.total, 0)
  assert.equal(result.alternatives, undefined)
})

test('interactive search reports an outage without saving a zero-result history entry', async () => {
  const state = installProvider()
  const response = await interactive.POST(post('leads/search', { zipCode: '18901', category: 'Restaurants' }))
  assert.equal(response.status, 503)
  const unavailable = await response.json()
  assert.match(unavailable.error, /temporarily unavailable/i)
  assert.equal(unavailable.code, 'search_unavailable')
  assert.deepEqual(state.writes, [])
  assert.deepEqual(state.released, ['test-receipt'])
})

test('pilot pagination and same-scope filters share one allowance reservation', async (t) => {
  process.env.LEADZIPP_DATA_MODE = 'overture-pilot'
  t.after(() => { delete process.env.LEADZIPP_DATA_MODE })
  const state = installProvider((params) => ({
    leads: [{ id: `page-${params.offset ?? 0}` }], total: 3, nextOffset: 1, source: 'overture_places',
  }))
  const query = { zipCode: '90026', pageSize: 1 }
  const first = await interactive.POST(post('leads/search', query))
  assert.equal(first.status, 200)
  const page = await first.json()
  assert.equal(page.total, 3)
  assert.equal(page.nextOffset, 1)
  assert.equal(state.reservations, 1)

  const next = await interactive.POST(post('leads/search', { ...query, offset: 1, searchToken: page.searchToken }))
  assert.equal(next.status, 200)
  assert.equal((await next.json()).leads[0].id, 'page-1')
  const refine = await interactive.POST(post('leads/search', { ...query, keyword: 'specific', searchToken: page.searchToken }))
  assert.equal(refine.status, 200)
  assert.equal(state.reservations, 1)
  assert.deepEqual(state.writes.map(({ table }) => table), ['search_history'])

  const changedScope = await interactive.POST(post('leads/search', { zipCode: '18902', offset: 1, searchToken: page.searchToken }))
  assert.equal(changedScope.status, 409)
  assert.equal((await changedScope.json()).code, 'search_session_expired')
  const changedOrder = await interactive.POST(post('leads/search', { ...query, outreachOrder: true, offset: 1, searchToken: page.searchToken }))
  assert.equal(changedOrder.status, 409)
  assert.equal(state.reservations, 1)

  const rankedQuery = { ...query, outreachOrder: true }
  const ranked = await interactive.POST(post('leads/search', rankedQuery))
  assert.equal(ranked.status, 200)
  const rankedPage = await ranked.json()
  assert.equal(state.reservations, 2)
  const rankedNext = await interactive.POST(post('leads/search', { ...rankedQuery, offset: 1, searchToken: rankedPage.searchToken }))
  assert.equal(rankedNext.status, 200)
  assert.equal((await rankedNext.json()).leads[0].id, 'page-1')
  assert.equal(state.reservations, 2)
})

test('the paid pilot records its first nonempty primary result on a same-scope continuation', async (t) => {
  process.env.LEADZIPP_DATA_MODE = 'overture-pilot'
  t.after(() => { delete process.env.LEADZIPP_DATA_MODE })
  const state = installProvider((params) => params.websiteUnlisted && !params.offset
    ? { leads: [], total: 0 }
    : { leads: [{ id: 'prospect' }], total: 1 })
  state.userMetadata = { [ACQUISITION_CAMPAIGN_METADATA_KEY]: WEB_DESIGN_PILOT_CAMPAIGN }
  const query = { zipCode: '90026', websiteUnlisted: true, includeAlternatives: false }
  const first = await interactive.POST(post('leads/search', query))
  assert.equal(first.status, 200)
  const emptyPage = await first.json()
  assert.deepEqual(emptyPage.leads, [])
  assert.ok(emptyPage.searchToken)
  assert.deepEqual(state.activationAttempts, [])

  const continuation = { ...query, searchToken: emptyPage.searchToken }
  const pagination = await interactive.POST(post('leads/search', { ...continuation, offset: 1 }))
  assert.equal(pagination.status, 200)
  assert.equal((await pagination.json()).leads.length, 1)
  assert.deepEqual(state.activationAttempts, [])

  for (let attempt = 0; attempt < 2; attempt++) {
    const refined = await interactive.POST(post('leads/search', { ...continuation, websiteUnlisted: false }))
    assert.equal(refined.status, 200)
    assert.equal((await refined.json()).leads.length, 1)
  }

  const expectedUpsert = { row: { user_id: 'test-user' }, options: { onConflict: 'user_id', ignoreDuplicates: true } }
  assert.deepEqual(state.activationAttempts, [expectedUpsert, expectedUpsert])
  assert.deepEqual(state.writes.map(({ table }) => table), ['search_history', 'web_design_pilot_activations'])
  assert.equal(state.writes[0].row.result_count, 0)
  assert.equal(state.reservations, 1)
  assert.deepEqual(state.released, [])
})

test('paid pilot activation excludes unrelated accounts, degraded and stale results, and alternatives', async (t) => {
  process.env.LEADZIPP_DATA_MODE = 'overture-pilot'
  t.after(() => { delete process.env.LEADZIPP_DATA_MODE })
  const cohort = { [ACQUISITION_CAMPAIGN_METADATA_KEY]: WEB_DESIGN_PILOT_CAMPAIGN }
  const complete = { leads: [{ id: 'prospect' }], total: 1 }
  const unrelated = installProvider(complete)
  unrelated.userMetadata = { [ACQUISITION_CAMPAIGN_METADATA_KEY]: `${WEB_DESIGN_PILOT_CAMPAIGN}_other` }
  assert.equal((await interactive.POST(post('leads/search', { zipCode: '90026', ...cohort }))).status, 200)
  assert.deepEqual(unrelated.activationAttempts, [])

  for (const quality of [{ degraded: true }, { stale: true }]) {
    const incomplete = installProvider({ ...complete, ...quality })
    incomplete.userMetadata = cohort
    const response = await interactive.POST(post('leads/search', { zipCode: '90026' }))
    assert.equal(response.status, 200)
    assert.equal((await response.json()).leads.length, 1)
    assert.deepEqual(incomplete.activationAttempts, [])
  }

  const alternatives = installProvider((params) => params.category ? { leads: [], total: 0 } : complete)
  alternatives.userMetadata = cohort
  const result = await (await interactive.POST(post('leads/search', { zipCode: '90026', category: 'Roofing' }))).json()
  assert.deepEqual(result.leads, [])
  assert.deepEqual(result.alternatives?.leads, complete.leads)
  assert.deepEqual(alternatives.activationAttempts, [])
})

test('an activation storage error leaves a successful paid pilot search intact', async (t) => {
  process.env.LEADZIPP_DATA_MODE = 'overture-pilot'
  t.after(() => { delete process.env.LEADZIPP_DATA_MODE })
  const warn = t.mock.method(console, 'warn', () => {})
  const state = installProvider({ leads: [{ id: 'prospect' }], total: 1 })
  state.userMetadata = { [ACQUISITION_CAMPAIGN_METADATA_KEY]: WEB_DESIGN_PILOT_CAMPAIGN }
  state.activationError = { code: 'PGRST205' }
  const response = await interactive.POST(post('leads/search', { zipCode: '90026' }))
  assert.equal(response.status, 200)
  assert.equal((await response.json()).leads.length, 1)
  assert.equal(state.activationAttempts.length, 1)
  assert.deepEqual(state.writes.map(({ table }) => table), ['search_history'])
  assert.equal(state.reservations, 1)
  assert.deepEqual(state.released, [])
  assert.deepEqual(warn.mock.calls[0].arguments, ['[search] web design pilot activation write failed', 'PGRST205'])
})

test('a fresh cached match qualifies for paid pilot activation without search history or allowance', async () => {
  const state = installProvider(() => assert.fail('Fresh cache hit reached provider'))
  state.userMetadata = { [ACQUISITION_CAMPAIGN_METADATA_KEY]: WEB_DESIGN_PILOT_CAMPAIGN }
  state.cached = {
    leads: [{ id: 'cached-prospect' }], expires_at: new Date(Date.now() + 60_000).toISOString(), source: 'osm',
  }
  const response = await interactive.POST(post('leads/search', { zipCode: '90026' }))
  assert.equal(response.status, 200)
  assert.equal((await response.json()).fromCache, true)
  assert.deepEqual(state.writes.map(({ table }) => table), ['web_design_pilot_activations'])
  assert.equal(state.reservations, undefined)
})

test('pilot keeps no-match count accurate while offering nearby listings', async (t) => {
  process.env.LEADZIPP_DATA_MODE = 'overture-pilot'
  t.after(() => { delete process.env.LEADZIPP_DATA_MODE })
  const state = installProvider((params) => params.category
    ? { leads: [], total: 0 }
    : { leads: [{ id: 'nearby' }], total: 240 })
  const response = await interactive.POST(post('leads/search', { zipCode: '90026', category: 'Unmatched', hasPhone: true }))
  assert.equal(response.status, 200)
  const result = await response.json()
  assert.deepEqual(result.leads, [])
  assert.equal(result.total, 0)
  assert.deepEqual(result.alternatives, { leads: [{ id: 'nearby' }], total: 240 })
  assert.equal(state.reservations, 1)
})

test('unsupported pilot review filters are rejected before charging a search', async (t) => {
  process.env.LEADZIPP_DATA_MODE = 'overture-pilot'
  t.after(() => { delete process.env.LEADZIPP_DATA_MODE })
  const state = installProvider(() => assert.fail('unsupported search reached provider'))
  const response = await interactive.POST(post('leads/search', { zipCode: '18901', minReviews: 10 }))
  assert.equal(response.status, 422)
  assert.equal((await response.json()).code, 'unsupported_filters')
  assert.equal(state.reservations, undefined)
})

test('a legacy outage can return dated last-known OpenStreetMap listings and refunds the search', async () => {
  const state = installProvider()
  state.cached = {
    leads: [{ id: 'last-known' }], expires_at: new Date(Date.now() - 60_000).toISOString(), source: 'osm',
  }
  const response = await interactive.POST(post('leads/search', { zipCode: '18901' }))
  assert.equal(response.status, 200)
  const result = await response.json()
  assert.equal(result.stale, true)
  assert.equal(result.degraded, true)
  assert.equal(result.leads[0].id, 'last-known')
  assert.deepEqual(state.released, ['test-receipt'])
  assert.deepEqual(state.writes, [])
})

test('interactive search also restores allowance if its provider throws', async (t) => {
  t.mock.method(console, 'error', () => {})
  const state = installProvider(() => { throw new Error('provider stopped responding') })
  const response = await interactive.POST(post('leads/search', { zipCode: '18901', category: 'Restaurants' }))
  assert.equal(response.status, 503)
  assert.deepEqual(state.writes, [])
  assert.deepEqual(state.released, ['test-receipt'])
})

test('interactive search keeps the charge when a healthy provider returns an empty pool', async () => {
  const state = installProvider(empty)
  const response = await interactive.POST(post('leads/search', { zipCode: '18901', category: 'Restaurants' }))
  assert.equal(response.status, 200)
  assert.deepEqual(state.released, [])
})

test('interactive search serves useful fallback rows without masking degradation in the shared cache', async () => {
  const state = installProvider(fallback)
  const response = await interactive.POST(post('leads/search', { zipCode: '18901', category: 'Restaurants' }))
  assert.equal(response.status, 200)
  const result = await response.json()
  assert.equal(result.total, 1)
  assert.equal(result.degraded, true)
  assert.deepEqual(state.writes.map(({ table }) => table), ['search_history'])
  assert.deepEqual(state.released, [])
})

test('Market Gaps reports a complete outage as unavailable', async () => {
  const state = installProvider()
  const response = await marketGaps.POST(post('leads/market-gaps', { zipCode: '18901' }))
  assert.equal(response.status, 503)
  assert.match((await response.json()).error, /temporarily unavailable/i)
  assert.deepEqual(state.writes, [])
})

test('Market Gaps distinguishes a failed category from an empty one', async () => {
  installProvider(({ category }) => category === 'Restaurants' ? outage : empty)
  const response = await marketGaps.POST(post('leads/market-gaps', { zipCode: '18901' }))
  assert.equal(response.status, 200)
  const { categories } = await response.json()
  assert.match(categories.find(({ category }) => category === 'Restaurants').error, /temporarily unavailable/i)
  assert.equal(categories.find(({ category }) => category === 'Dentists').error, undefined)
})

test('Agency search returns 503 on outage and preserves the legacy access header', async () => {
  const state = installProvider()
  const response = await api.POST(post('v1/search', { zipCode: '18901', category: 'Restaurants' }))
  assert.equal(response.status, 503)
  assert.equal(response.headers.Deprecation, 'true')
  assert.equal(response.headers['Retry-After'], '30')
  assert.deepEqual(state.writes, [])
})

test('Agency search still returns healthy empties and identifies usable fallback data', async () => {
  const query = { zipCode: '18901', category: 'Restaurants' }
  installProvider(empty)
  const healthy = await api.POST(post('v1/search', query))
  assert.equal(healthy.status, 200)
  assert.equal((await healthy.json()).total, 0)

  const state = installProvider(fallback)
  const usable = await api.POST(post('v1/search', query))
  assert.equal(usable.status, 200)
  const body = await usable.json()
  assert.equal(body.total, 1)
  assert.equal(body.meta.degraded, true)
  assert.deepEqual(state.writes, [])
})

test('alert digest preserves the last good snapshot on empty and partial outages', async () => {
  for (const result of [outage, fallback]) {
    const state = installProvider(result)
    const response = await digest.GET(cron('alert-digest'))
    assert.equal((await response.json()).providerSkipped, 1)
    assert.deepEqual(state.writes, [])
    assert.deepEqual(state.emails, [])
  }
})

test('alert digest records a healthy empty snapshot', async () => {
  const state = installProvider(empty)
  const response = await digest.GET(cron('alert-digest'))
  assert.equal((await response.json()).processed, 1)
  assert.equal(state.writes.length, 1)
  assert.equal(state.writes[0].table, 'saved_searches')
  assert.deepEqual(state.writes[0].row.last_place_ids, [])
  assert.deepEqual(state.emails, [])
})

test('pilot alerts seed the new source and leave a complete snapshot intact on a truncated run', async (t) => {
  const originalMode = process.env.LEADZIPP_DATA_MODE
  process.env.LEADZIPP_DATA_MODE = 'overture-pilot'
  t.after(() => {
    if (originalMode === undefined) delete process.env.LEADZIPP_DATA_MODE
    else process.env.LEADZIPP_DATA_MODE = originalMode
  })

  const observed = { id: 'overture_one', businessName: 'Snapshot fixture' }
  const state = installProvider({ leads: [observed], total: 1, source: 'overture_places' })
  state.savedSearches = [{
    id: 'saved-1', user_id: 'test-user', zip: '18901', category: '',
    last_run_at: '2026-11-30T00:00:00.000Z', last_place_ids: [], last_result_source: 'google_places',
  }]

  assert.equal((await (await digest.GET(cron('alert-digest'))).json()).processed, 1)
  assert.deepEqual(state.emails, [])
  const snapshot = state.writes[0].row
  assert.equal(snapshot.last_result_source, 'overture_places')
  assert.deepEqual(snapshot.last_place_ids, ['overture_one'])

  state.savedSearches[0] = { ...state.savedSearches[0], ...snapshot }
  state.writes.length = 0
  const added = { id: 'overture_two', businessName: 'New to snapshot fixture' }
  state.find = () => ({ leads: [added], total: 2, source: 'overture_places' })
  assert.equal((await (await digest.GET(cron('alert-digest'))).json()).coverageSkipped, 1)
  assert.deepEqual(state.writes, [])
  assert.deepEqual(state.emails, [])

  state.find = () => ({ leads: [observed, added], total: 2, source: 'overture_places' })
  assert.equal((await (await digest.GET(cron('alert-digest'))).json()).emailed, 1)
  assert.deepEqual(state.writes[0].row.last_place_ids, ['overture_one', 'overture_two'])
})

test('cache prefetch counts an outage as failure and skips the cache write', async () => {
  const state = installProvider(outage)
  const response = await prefetch.GET(cron('prefetch-leads'))
  assert.equal((await response.json()).errors, 1)
  assert.deepEqual(state.writes, [])
})
