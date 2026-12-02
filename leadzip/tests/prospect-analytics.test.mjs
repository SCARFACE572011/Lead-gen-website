import assert from 'node:assert/strict'
import test from 'node:test'

process.env.NEXT_PUBLIC_GTM_ID = 'GTM-TEST'
const { recordFirstLeadSearch, recordFirstVerifiedLeadSave, setAnalyticsConsent } = await import('../src/lib/analytics.ts')

function storage() {
  const items = new Map()
  return {
    getItem: (key) => items.get(key) ?? null,
    setItem: (key, value) => items.set(key, value),
    removeItem: (key) => items.delete(key),
  }
}

test('first-search and first-evidence-save measurements respect consent and carry no identifying fields', (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-12-01T16:00:00Z') })
  globalThis.window = {
    localStorage: storage(),
    sessionStorage: storage(),
    location: { search: '' },
    dataLayer: [],
    dispatchEvent() {},
  }
  t.after(() => { delete globalThis.window })
  const events = () => window.dataLayer.filter(({ event }) => event === 'first_lead_search' || event === 'first_verified_lead_saved')
  recordFirstLeadSearch(Date.now())
  recordFirstVerifiedLeadSave()
  assert.deepEqual(events(), [])

  setAnalyticsConsent('all')
  recordFirstVerifiedLeadSave()
  recordFirstLeadSearch(Date.now())
  recordFirstLeadSearch(Date.now())
  t.mock.timers.tick(4 * 60_000)
  recordFirstVerifiedLeadSave()
  recordFirstVerifiedLeadSave()
  assert.deepEqual(events(), [
    { event: 'first_lead_search' },
    { event: 'first_verified_lead_saved', within_five_minutes: true },
  ])

  setAnalyticsConsent('necessary')
  setAnalyticsConsent('all')
  recordFirstVerifiedLeadSave()
  assert.equal(events().length, 2)
  recordFirstLeadSearch(Date.now())
  t.mock.timers.tick(6 * 60_000)
  recordFirstVerifiedLeadSave()
  assert.deepEqual(events().slice(2), [
    { event: 'first_lead_search' },
    { event: 'first_verified_lead_saved', within_five_minutes: false },
  ])
})
