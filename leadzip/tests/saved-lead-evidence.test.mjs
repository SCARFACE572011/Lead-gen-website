import assert from 'node:assert/strict'
import test from 'node:test'
import { loadTypeScriptModule, modulePath } from './helpers/load-typescript-module.mjs'

const { attachSavedWebsiteEvidence, resolveExportWebsiteEvidence } = await loadTypeScriptModule(
  modulePath('src/lib/savedLeadEvidence.ts'),
  {
    '@/lib/leadOpportunity': modulePath('src/lib/leadOpportunity.ts'),
    '@/lib/websiteCheckCache': modulePath('tests/helpers/stubs/saved-lead-evidence-cache.ts'),
  },
)

const website = 'https://fixture.example/'
const wrongWebsite = 'https://different.example/'
const current = { website, checkedPage: website, checkedAt: '2026-12-01T16:00:00.000Z', findings: ['missing_viewport'] }
const historical = { ...current, checkedAt: '2026-10-10T16:00:00.000Z', findings: ['missing_page_title'] }

function testDatabase(t, { checks = new Map(), rows = [], writeError = null } = {}) {
  const observations = []
  const writes = []
  const reads = []
  t.mock.method(console, 'warn', () => {})
  globalThis.savedLeadEvidenceFixture = (_db, userId, websites) => {
    observations.push({ userId, websites })
    return checks
  }
  const database = {
    from(table) {
      const filters = {}
      let patch
      return {
        update(body) { patch = body; return this },
        select() { return this },
        eq(column, value) { filters[column] = value; return this },
        or(expression) { filters.or = expression; return this },
        in(column, values) { filters[column] = values; return this },
        async abortSignal() {
          if (patch) {
            writes.push({ table, patch, filters })
            return { error: writeError }
          }
          reads.push({ table, filters })
          return { data: rows.filter((row) => filters.id.includes(row.id) && filters.user_id === row.user_id), error: null }
        },
      }
    },
  }
  return { database, observations, writes, reads }
}

test('saving attaches trusted evidence to only the exact owned website with an atomic newer-only guard', async (t) => {
  const { database, observations, writes } = testDatabase(t, {
    checks: new Map([[website, { opportunityEvidence: current }], [wrongWebsite, { opportunityEvidence: current }]]),
  })
  await attachSavedWebsiteEvidence(database, 'owner-1', [
    { id: 'matched', website },
    { id: 'forged', website: wrongWebsite, opportunityEvidence: { ...current, website: wrongWebsite } },
  ])
  assert.deepEqual(observations, [{ userId: 'owner-1', websites: [website, wrongWebsite] }])
  assert.deepEqual(writes, [{
    table: 'leads',
    patch: { opportunity_evidence: current },
    filters: {
      user_id: 'owner-1', id: 'matched', website,
      or: `opportunity_evidence.is.null,opportunity_evidence->>checkedAt.lt.${current.checkedAt}`,
    },
  }])
})

test('an unavailable schema or absent observations keep ordinary saves usable', async (t) => {
  const { database, writes } = testDatabase(t, { writeError: { code: 'PGRST204' } })
  await attachSavedWebsiteEvidence(database, 'owner-1', [{ id: 'unchecked', website }])
  assert.deepEqual(writes, [])
  globalThis.savedLeadEvidenceFixture = () => new Map([[website, { opportunityEvidence: current }]])
  await attachSavedWebsiteEvidence(database, 'owner-1', [{ id: 'legacy', website }])
  assert.equal(writes.length, 1)
})

test('CSV recovers owned historical findings and removes forged, cross-account and changed-site claims', async (t) => {
  const forged = { ...current, checkedAt: '2026-12-02T18:00:00.000Z' }
  const { database, reads } = testDatabase(t, {
    rows: [
      { id: 'history', user_id: 'owner-1', website, opportunity_evidence: historical },
      { id: 'different-owner', user_id: 'owner-2', website, opportunity_evidence: historical },
      { id: 'changed-site', user_id: 'owner-1', website: wrongWebsite, opportunity_evidence: historical },
    ],
  })
  const leads = await resolveExportWebsiteEvidence(database, 'owner-1', [
    { id: 'history', website, opportunityEvidence: forged },
    { id: 'different-owner', website, opportunityEvidence: forged },
    { id: 'changed-site', website, opportunityEvidence: forged },
    { id: 'spoofed', website, opportunityEvidence: forged },
    { id: 'ordinary', website },
  ])
  assert.deepEqual(reads, [{
    table: 'leads',
    filters: { user_id: 'owner-1', id: ['history', 'different-owner', 'changed-site', 'spoofed'] },
  }])
  assert.deepEqual(leads.map((lead) => lead.opportunityEvidence), [historical, undefined, undefined, undefined, undefined])
})
