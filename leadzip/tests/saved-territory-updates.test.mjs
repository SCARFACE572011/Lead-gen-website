import assert from 'node:assert/strict'
import test from 'node:test'
import { loadTypeScriptModule, modulePath } from './helpers/load-typescript-module.mjs'

const stub = modulePath('tests/helpers/stubs/search-dependent-routes.ts')
const aliases = {
  'server-only': stub,
  '@/lib/geocode': stub,
  '@/lib/providers/combinedProvider': stub,
  '@/lib/siteUrl': stub,
  '@/lib/websiteCheckCache': modulePath('src/lib/websiteCheckCache.ts'),
  '@/lib/leadOpportunity': modulePath('src/lib/leadOpportunity.ts'),
  '@/lib/providers/overturePilotCoverage': modulePath('src/lib/providers/overturePilotCoverage.ts'),
  '@/lib/savedTerritoryDiff': modulePath('src/lib/savedTerritoryDiff.ts'),
  '@/types/saved-search': modulePath('src/types/saved-search.ts'),
}
const { diffTerritory } = await loadTypeScriptModule(modulePath('src/lib/savedTerritoryDiff.ts'), aliases)
const { refreshSavedTerritory } = await loadTypeScriptModule(modulePath('src/lib/savedTerritories.ts'), aliases)
const { sendTerritoryWeeklyDigest } = await loadTypeScriptModule(modulePath('src/lib/territoryWeeklyDigest.ts'), {
  ...aliases,
  '@/lib/savedTerritories': modulePath('src/lib/savedTerritories.ts'),
})

const older = '2026-12-02T17:30:00.000Z'
const newer = '2026-12-07T08:30:00.000Z'
const website = 'https://plumbers.example/'
const alpha = { id: 'alpha', businessName: 'Alpha Plumbing', website }
const beta = { id: 'beta', businessName: 'Beta Plumbing', website: '' }

function websiteFinding(checkedAt, findings, checkedPage = website) {
  return { website, checkedAt, checkedPage, findings }
}

test('an initial complete comparison seeds matches without generating updates', () => {
  const baseline = diffTerritory(null, [alpha, beta])
  assert.deepEqual(baseline.events, [])
  assert.deepEqual(Object.keys(baseline.listings), ['alpha', 'beta'])
  const added = { id: 'gamma', businessName: 'Gamma Plumbing', website }
  assert.deepEqual(diffTerritory(baseline.listings, [alpha, added]).events, [
    { kind: 'new_match', key: 'match', leadId: 'gamma', businessName: 'Gamma Plumbing' },
  ])
})

test('missing or older evidence preserves the last observation, and a verified recheck surfaces only changed findings', () => {
  const evidence = websiteFinding(older, ['missing_viewport', 'missing_page_title'])
  const baseline = diffTerritory(null, [{ ...alpha, evidence }]).listings
  assert.deepEqual(diffTerritory(baseline, [alpha]).listings.alpha.evidence, evidence)
  assert.deepEqual(diffTerritory(baseline, [{
    ...alpha,
    evidence: websiteFinding('2026-12-01T17:30:00.000Z', []),
  }]).listings.alpha.evidence, evidence)

  const current = websiteFinding(newer, ['missing_page_title'])
  const delta = diffTerritory(baseline, [{ ...alpha, evidence: current }])
  assert.equal(delta.events.length, 1)
  assert.equal(delta.events[0].kind, 'website_change')
  assert.equal(delta.events[0].checkedAt, newer)
  assert.deepEqual(delta.events[0].added, [])
  assert.deepEqual(delta.events[0].cleared, ['No mobile viewport tag in page source'])
  assert.deepEqual(diffTerritory(delta.listings, [{ ...alpha, evidence: current }]).events, [])
})

test('first checks and a different page do not masquerade as new evidence changes', () => {
  const initial = diffTerritory(null, [alpha]).listings
  const checked = { ...alpha, evidence: websiteFinding(older, ['missing_page_title']) }
  const existing = diffTerritory(initial, [checked])
  assert.deepEqual(existing.events, [])
  const differentPage = { ...alpha, evidence: websiteFinding(newer, [], website + 'about') }
  assert.deepEqual(diffTerritory(existing.listings, [differentPage]).events, [])
})

test('limited, truncated or degraded directory results cannot overwrite the last complete snapshot', async (t) => {
  const oldMode = process.env.LEADZIPP_DATA_MODE
  process.env.LEADZIPP_DATA_MODE = 'overture-pilot'
  t.after(() => {
    if (oldMode === undefined) delete process.env.LEADZIPP_DATA_MODE
    else process.env.LEADZIPP_DATA_MODE = oldMode
    delete globalThis.searchDependentRoutes
  })
  const row = { id: 'territory-1', user_id: 'user-1', zip: '18901', radius: 5, category: 'Plumbers' }
  const full = { leads: [alpha], total: 1, source: 'overture_places', coverage: 'covered' }
  const db = { from: () => assert.fail('partial snapshot touched database') }
  for (const [result, expected] of [
    [{ ...full, degraded: true }, 'unavailable'],
    [{ ...full, coverage: 'limited' }, 'partial'],
    [{ ...full, total: 700 }, 'too_broad'],
  ]) {
    globalThis.searchDependentRoutes = { find: () => result }
    assert.equal(await refreshSavedTerritory(db, row), expected)
  }
})

function digestFixture({ enabledAt = older, priorCursor = null, optedOut = false, empty = false, failOnce = false } = {}) {
  let claim = null
  let sentAt = null
  const emails = []
  const cutoff = []
  function from(table) {
    return {
      select() { return this },
      eq() { return this },
      async maybeSingle() {
        const data = table === 'saved_searches'
          ? { id: 'territory-1', name: 'Plumbers', weekly_enabled_at: enabledAt }
          : table === 'notification_preferences'
            ? { email_leads_found: !optedOut }
            : { weekly_cursor_at: priorCursor }
        return { data, error: null }
      },
      update(row) {
        return {
          eq() { return this },
          async then(resolve) {
            assert.notEqual(claim, null)
            claim = null
            priorCursor = row.weekly_cursor_at ?? priorCursor
            sentAt = row.weekly_last_sent_at ?? sentAt
            return resolve({ error: null })
          },
        }
      },
    }
  }
  async function rpc(name, payload) {
    if (name === 'claim_saved_territory_weekly_email') {
      if (claim || (sentAt && sentAt >= payload.p_week_start)) return { data: false }
      claim = payload.p_claim
      return { data: true }
    }
    assert.equal(name, 'read_saved_territory_updates')
    cutoff.push(payload.p_after)
    const updates = empty || payload.p_after >= newer ? [] : [{
      kind: 'new_match', businessName: beta.businessName, observedAt: newer,
    }]
    return { data: { count: updates.length, updates } }
  }
  const mailer = { from: 'fixture@example.test', transporter: { async sendMail(message) {
    if (failOnce) {
      failOnce = false
      throw new Error('SMTP unavailable')
    }
    emails.push(message)
  } } }
  const run = () => sendTerritoryWeeklyDigest({ from, rpc }, mailer,
    'territory-1', 'user-1', 'customer@example.test', new Date('2026-12-07T09:00:00.000Z'))
  return { run, emails, cutoff, state: () => ({ claim, priorCursor }) }
}

test('weekly mail requires explicit opt-in, meaningful recent changes and current email eligibility', async () => {
  for (const options of [{ enabledAt: null }, { empty: true }, { optedOut: true }, { enabledAt: newer }]) {
    const fixture = digestFixture(options)
    assert.equal(await fixture.run(), false)
    assert.deepEqual(fixture.emails, [])
    assert.equal(fixture.state().claim, null)
  }
})

test('a digest failure leaves the changes pending, and simultaneous claims send only one digest', async () => {
  const fixture = digestFixture({ failOnce: true })
  await assert.rejects(fixture.run(), /SMTP unavailable/)
  assert.equal(fixture.state().priorCursor, null)
  assert.equal(fixture.state().claim, null)
  const outcomes = await Promise.all([fixture.run(), fixture.run()])
  assert.equal(outcomes.filter(Boolean).length, 1)
  assert.equal(fixture.emails.length, 1)
  assert.match(fixture.emails[0].messageId, /territory-1-2026-12-07/)
  assert.match(fixture.emails[0].text, /Beta Plumbing now matches your saved search/)
  assert.equal(fixture.state().priorCursor, newer)
  assert.equal(await fixture.run(), false)
})
