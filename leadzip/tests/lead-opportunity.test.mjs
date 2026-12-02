import assert from 'node:assert/strict'
import test from 'node:test'
import { loadTypeScriptModule, modulePath } from './helpers/load-typescript-module.mjs'

const {
  buildWebsiteCheckEvidence,
  hasCurrentWebsiteCheck,
  hasFreshWebsiteCheck,
  shortlistWebsiteProspects,
  WEBSITE_CHECK_FRESH_MS,
  rankMarketingOpportunities,
  requestWebsiteCheckOutcome,
  websiteOpportunityFindings,
} = await loadTypeScriptModule(modulePath('src/lib/leadOpportunity.ts'))

const { detectAngle, generateProposalTemplates } = await loadTypeScriptModule(modulePath('src/lib/proposalTemplates.ts'))
const opportunityAlias = { '@/lib/leadOpportunity': modulePath('src/lib/leadOpportunity.ts') }
const { normalizeLeadPayloadList } = await loadTypeScriptModule(modulePath('src/lib/leadPayload.ts'), opportunityAlias)
const { buildLeadsCsv } = await loadTypeScriptModule(modulePath('src/lib/export.ts'), {
  ...opportunityAlias,
  '@/lib/white-label': modulePath('src/lib/white-label.ts'),
  '@/lib/providers/overturePilotCoverage': modulePath('src/lib/providers/overturePilotCoverage.ts'),
})

const site = 'http://example.net/'
const checkedAt = '2026-12-01T15:00:00.000Z'

function evidence(body, finalUrl = site, ok = true) {
  return buildWebsiteCheckEvidence(site, { ok, finalUrl, body }, checkedAt)
}

test('website evidence compares the final connection and viewport attribute in the checked page', () => {
  const checked = evidence('<head><title>Example</title><meta content="width=device-width" NAME=viewport></head>', 'https://www.example.net/')
  assert.deepEqual(checked.findings, [])
  assert.equal(checked.checkedAt, checkedAt)
  const insecure = evidence(`<head>
    <title>Example</title>
    <!-- <meta name="viewport"> -->
    <meta name="description" content='Example literal name="viewport" text'>
  </head>`)
  assert.deepEqual(insecure.findings, ['http_connection', 'missing_viewport'])
})

test('a matched HTML page with an empty title reports just the observed title issue', () => {
  const checked = evidence('<head><!-- <title>Example</title> --><title>  </title><meta name="viewport"></head>', 'https://example.net/')
  assert.deepEqual(checked.findings, ['missing_page_title'])
})

test('failed probes, cross-site redirects, challenge pages, and incomplete markup abstain', () => {
  const page = '<head><title>Example</title></head>'
  assert.equal(evidence(page, site, false), undefined)
  assert.equal(evidence(page, 'https://somewhere.net/'), undefined)
  assert.equal(evidence('<head><title>Just a moment...</title></head>'), undefined)
  assert.equal(evidence('<head><title>Incomplete...</title>'), undefined)
})

test('ranked opportunities contain checked observations only and stay bound to the current listing website', () => {
  const checked = evidence('<head><title>Example</title></head>')
  const lead = { businessName: 'Test listing', website: site, opportunityEvidence: checked }
  const otherSite = { ...lead, website: 'https://somewhere.net/' }
  const missingSite = { businessName: 'Another listing', website: '', websiteStatus: 'unknown' }
  const checkedClear = {
    ...lead,
    opportunityEvidence: evidence('<head><title>Example</title><meta name="viewport"></head>', 'https://example.net/'),
  }
  assert.equal(hasCurrentWebsiteCheck(checkedClear), true)
  assert.equal(hasCurrentWebsiteCheck(otherSite), false)
  assert.deepEqual(websiteOpportunityFindings(missingSite), [])
  assert.deepEqual(rankMarketingOpportunities([missingSite, checkedClear, otherSite, lead]), [lead])
})

test('the shortlist only includes recent dated issues and caps distinct website hosts', () => {
  const now = Date.parse(checkedAt) + 60_000
  const issue = (website, time = checkedAt, phone = '') => ({
    businessName: website,
    website,
    phone,
    opportunityEvidence: buildWebsiteCheckEvidence(website, {
      ok: true,
      finalUrl: website,
      body: '<head><title>Example</title></head>',
    }, time),
  })
  const reachable = issue('https://example.net/', checkedAt, '215-555-0101')
  const duplicate = issue('https://www.example.net/contact', checkedAt)
  const stale = issue('https://stale.example/', new Date(now - WEBSITE_CHECK_FRESH_MS).toISOString())
  const future = issue('https://future.example/', new Date(now + 60_000).toISOString())
  const otherSites = Array.from({ length: 8 }, (_, index) => issue(`https://site-${index}.example/`))
  const healthy = { ...reachable, website: 'https://healthy.example/', opportunityEvidence: {
    ...reachable.opportunityEvidence, website: 'https://healthy.example/', checkedPage: 'https://healthy.example/', findings: [],
  } }
  const shortlist = shortlistWebsiteProspects([stale, future, duplicate, ...otherSites, reachable, healthy], now)
  assert.equal(shortlist.length, 5)
  assert.equal(shortlist[0], reachable)
  for (const excluded of [stale, future, duplicate, healthy]) assert.ok(!shortlist.includes(excluded))
  assert.equal(hasFreshWebsiteCheck(healthy, now), true)
  assert.equal(hasFreshWebsiteCheck(stale, now), false)
})

test('proposal copy never presents missing listing data as a marketing gap', () => {
  const lead = { businessName: 'Test listing', category: 'Plumbers', website: '', rating: null, reviewCount: null }
  assert.equal(detectAngle(lead), 'general')
  const copy = Object.values(generateProposalTemplates(lead)).join('\n')
  assert.doesNotMatch(copy, /has no website|no website found|\b0 (?:Google )?reviews?\b|has no reviews|Google rating/i)
  assert.match(copy, /initial review/i)
})

test('proposals cite known metrics as listing observations with no assumed source', () => {
  const lead = { businessName: 'Test listing', category: 'Plumbers', reviewCount: 6, rating: 4.7 }
  assert.equal(detectAngle(lead), 'low_reviews')
  const { proposal } = generateProposalTemplates(lead)
  assert.match(proposal, /listing shows 6 reviews/)
  assert.doesNotMatch(proposal, /Google review|no website/i)
  assert.equal(detectAngle({ ...lead, rating: Number.NaN, reviewCount: -1 }), 'general')
})

test('export preserves checked observations and date while keeping selected field and license behavior', () => {
  const checked = evidence('<head><title>Example</title></head>')
  const lead = { id: 'overture_fixture', businessName: 'Test listing', website: site, opportunityEvidence: checked }
  const { leads, requestLimitedCount } = normalizeLeadPayloadList([lead, { ...lead, id: 'another' }], 1)
  assert.equal(requestLimitedCount, 1)
  const csv = buildLeadsCsv(leads)
  assert.match(csv, /"Website Observations","Website Checked At \(UTC\)"/)
  assert.match(csv, /Page loaded over HTTP \| No mobile viewport tag in page source/)
  assert.match(csv, /2026-12-01T15:00:00\.000Z/)
  assert.match(csv, /"Business Data Source","Data License"/)
  assert.match(buildLeadsCsv(leads, ['businessName']), /^"Business Name","Business Data Source","Data License"\n/)
  assert.match(buildLeadsCsv(leads, ['businessName', 'websiteCheckedAt', 'websiteObservations']), /^"Business Name","Website Observations","Website Checked At \(UTC\)"/)
  const firstPage = buildLeadsCsv([{ ...leads[0], opportunityEvidence: undefined }], undefined, true, true)
  assert.equal(firstPage.split('\n')[0], csv.split('\n')[0])
})

test('export drops malformed findings, invalid dates and checks against a previous website', () => {
  const checked = evidence('<head><title>Example</title></head>')
  const row = { id: 'fixture', businessName: 'Test listing', website: site }
  for (const opportunityEvidence of [
    { ...checked, findings: ['=SOMEFORMULA(1)'] },
    { ...checked, findings: ['http_connection', 'missing_viewport', 'missing_page_title', 'http_connection'] },
    { ...checked, checkedAt: 'not a date' },
    { ...checked, checkedPage: 'https://example.net/' },
    { ...checked, website: 'https://another.net/' },
  ]) {
    const { leads } = normalizeLeadPayloadList([{ ...row, opportunityEvidence }], 1)
    assert.equal(leads[0].opportunityEvidence, undefined)
    assert.doesNotMatch(buildLeadsCsv(leads), /Website Observations/)
  }
})

test('website checks distinguish exhausted allowance from unavailable sites and retryable failures', async (t) => {
  const fetch = t.mock.method(globalThis, 'fetch', async () =>
    Response.json({ code: 'FEATURE_QUOTA_EXCEEDED' }, { status: 429 }))
  assert.deepEqual(await requestWebsiteCheckOutcome(site), { status: 'quota_exhausted' })
  fetch.mock.mockImplementation(async () => Response.json({ error: 'unreachable' }))
  assert.deepEqual(await requestWebsiteCheckOutcome(site), { status: 'site_unavailable' })
  fetch.mock.mockImplementation(async () => new Response('Overloaded', { status: 503 }))
  assert.deepEqual(await requestWebsiteCheckOutcome(site), { status: 'retry_later' })
})
