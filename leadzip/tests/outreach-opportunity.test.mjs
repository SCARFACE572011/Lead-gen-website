import assert from 'node:assert/strict'
import test from 'node:test'
import { loadTypeScriptModule, modulePath } from './helpers/load-typescript-module.mjs'

const evidenceModule = modulePath('src/lib/leadOpportunity.ts')
const { WEBSITE_CHECK_FRESH_MS } = await loadTypeScriptModule(evidenceModule)
const {
  compareDirectoryOutreachPriority,
  getOutreachOpportunity,
  rankOutreachOpportunities,
} = await loadTypeScriptModule(modulePath('src/lib/outreachOpportunity.ts'), {
  '@/lib/leadOpportunity': evidenceModule,
})

const now = Date.parse('2026-12-02T16:00:00.000Z')
const checkedAt = new Date(now - 1_000).toISOString()

function listing(id, overrides = {}) {
  return {
    id,
    businessName: 'Fixture business',
    website: `https://${id}.example/`,
    websiteStatus: 'listed',
    listingSource: 'overture_places',
    phone: '',
    distanceMiles: 1,
    ...overrides,
  }
}

function checked(id, findings, overrides = {}) {
  const lead = listing(id, overrides)
  return {
    ...lead,
    opportunityEvidence: { website: lead.website, checkedPage: lead.website, checkedAt, findings },
  }
}

test('labels unlisted websites for research and states only social profiles supplied by the listing', () => {
  const missingSite = listing('missing', { website: '', websiteStatus: 'unknown' })
  assert.deepEqual(getOutreachOpportunity(missingSite, now), {
    priority: 'research',
    label: 'Worth researching',
    reason: 'No website listed in the directory. Verify before outreach.',
  })
  const profile = { ...missingSite, facebookUrl: 'https://www.facebook.com/example-business/' }
  assert.equal(getOutreachOpportunity(profile, now).priority, 'research')
  assert.match(getOutreachOpportunity(profile, now).reason, /Facebook profile listed/)
  assert.match(getOutreachOpportunity(profile, now).reason, /Confirm whether/)
  assert.match(getOutreachOpportunity({ ...listing('site'), instagramUrl: 'https://www.instagram.com/example-business/' }, now).reason, /directory links to Instagram/)
  assert.equal(getOutreachOpportunity(listing('unknown-socials'), now).reason, 'Listed in this search area.')
})

test('only a fresh check of the current website can verify a finding, with the source and date attached', () => {
  const lead = checked('verified', ['missing_viewport', 'missing_page_title'])
  assert.deepEqual(getOutreachOpportunity(lead, now), {
    priority: 'verified',
    label: 'Verified opportunity',
    reason: 'No mobile viewport tag in page source · No page title in page source',
    checkedAt,
    checkedPage: lead.website,
  })

  for (const evidence of [
    { checkedAt: new Date(now - WEBSITE_CHECK_FRESH_MS).toISOString() },
    { checkedAt: new Date(now + 1_000).toISOString() },
    { checkedPage: 'https://different-site.example/' },
    { findings: ['http_connection'] }, // The checked page used HTTPS.
    { findings: ['missing_social_accounts'] },
  ]) {
    const assessment = getOutreachOpportunity({ ...lead, opportunityEvidence: { ...lead.opportunityEvidence, ...evidence } }, now)
    assert.equal(assessment.priority, 'directory')
    assert.equal(assessment.checkedAt, undefined)
  }
  assert.equal(getOutreachOpportunity({ ...lead, website: 'https://another-site.example/' }, now).priority, 'directory')
})

test('a clear recent check describes the checked page without inventing wider marketing conclusions', () => {
  const lead = checked('clear', [])
  assert.deepEqual(getOutreachOpportunity(lead, now), {
    priority: 'directory',
    label: 'Directory match',
    reason: 'No tracked website issues found on the checked page.',
    checkedAt,
    checkedPage: lead.website,
  })
})

test('orders verified findings first, then directory research, then matches, without mutating results', () => {
  const matched = listing('matched', { phone: '215-555-0101' })
  const unlisted = listing('unlisted', { website: '', websiteStatus: 'unknown' })
  const twoIssues = checked('two-issues', ['missing_viewport', 'missing_page_title'], { distanceMiles: 5 })
  const contact = checked('phone', ['missing_page_title'], { phone: '215-555-0102', distanceMiles: 2 })
  const email = checked('email', ['missing_page_title'], {
    email: 'team@fixture.example',
    emailConfidence: 'verified',
    distanceMiles: 1,
  })
  const guess = checked('guess', ['missing_page_title'], {
    email: 'team@fixture.example',
    emailConfidence: 'guessed',
    distanceMiles: 0.5,
  })
  const input = [matched, unlisted, twoIssues, contact, email, guess]
  assert.deepEqual(rankOutreachOpportunities(input, now).map(({ lead }) => lead), [email, contact, twoIssues, guess, unlisted, matched])
  assert.deepEqual(input, [matched, unlisted, twoIssues, contact, email, guess])
})

test('full-directory ordering ignores personal website checks and resolves ties deterministically', () => {
  const a = listing('a', { distanceMiles: null })
  const b = checked('b', ['missing_viewport'], { distanceMiles: null })
  const knownDistance = listing('nearby', { distanceMiles: 0.2 })
  const unlisted = listing('unlisted', { website: '', websiteStatus: 'unknown', distanceMiles: 3 })
  assert.deepEqual([b, a, knownDistance, unlisted].sort(compareDirectoryOutreachPriority), [unlisted, knownDistance, a, b])
})

test('handles null contact fields and discards checks when the website is gone', () => {
  const lead = { ...checked('old', ['missing_viewport']), phone: null, website: null, websiteStatus: 'unknown' }
  const ordinary = listing('ordinary', { phone: null })
  assert.equal(getOutreachOpportunity(lead, now).priority, 'research')
  assert.deepEqual(rankOutreachOpportunities([ordinary, lead], now).map((entry) => entry.lead), [lead, ordinary])
  assert.deepEqual([ordinary, lead].sort(compareDirectoryOutreachPriority), [lead, ordinary])
})
