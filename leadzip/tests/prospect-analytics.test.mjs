import assert from 'node:assert/strict'
import test from 'node:test'

process.env.NEXT_PUBLIC_GTM_ID = 'GTM-TEST'
const {
  captureGclid,
  createWebsiteCheckerTracker,
  readGclid,
  readPilotAcquisitionCampaign,
  recordFirstLeadSearch,
  recordFirstNonemptyLeadSearch,
  recordFirstLeadSave,
  recordFirstVerifiedLeadSave,
  setAnalyticsConsent,
  track,
} = await import('../src/lib/analytics.ts')

function storage() {
  const items = new Map()
  return {
    getItem: (key) => items.get(key) ?? null,
    setItem: (key, value) => items.set(key, value),
    removeItem: (key) => items.delete(key),
  }
}

const pilotCampaign = 'web_design_no_website_us_pilot'
const pilotUrl = `?utm_source=google&utm_medium=cpc&utm_campaign=${pilotCampaign}&gclid=pilot-click`

function browserAttribution(t, search = pilotUrl) {
  const cookies = new Map()
  globalThis.window = {
    localStorage: storage(),
    sessionStorage: storage(),
    location: { search, protocol: 'https:' },
    dataLayer: [],
    dispatchEvent() {},
  }
  globalThis.document = {
    get cookie() { return [...cookies].map(([name, value]) => `${name}=${value}`).join('; ') },
    set cookie(serialized) {
      const [pair, ...attributes] = serialized.split('; ')
      const [name, value] = pair.split('=')
      if (attributes.includes('Max-Age=0')) cookies.delete(name)
      else cookies.set(name, value)
    },
  }
  setAnalyticsConsent('necessary')
  t.after(() => {
    setAnalyticsConsent('necessary')
    delete globalThis.window
    delete globalThis.document
  })
}

test('the signup attribution reader honors consent and retains only the allowlisted campaign label', (t) => {
  browserAttribution(t)
  assert.equal(captureGclid(), null)
  assert.equal(readPilotAcquisitionCampaign(), null)
  assert.equal(document.cookie, '')

  setAnalyticsConsent('all')
  assert.equal(readPilotAcquisitionCampaign(), pilotCampaign)
  assert.equal(readGclid(), 'pilot-click')
  window.location.search = '?redirectTo=%2Fsearch'
  assert.equal(readPilotAcquisitionCampaign(), pilotCampaign)

  setAnalyticsConsent('necessary')
  assert.equal(document.cookie, '')
  assert.equal(readPilotAcquisitionCampaign(), null)
  setAnalyticsConsent('all')
  assert.equal(readPilotAcquisitionCampaign(), null)
})

test('a different Google click captured by an analytics event replaces the pilot attribution', (t) => {
  browserAttribution(t)
  setAnalyticsConsent('all')
  assert.equal(captureGclid(), 'pilot-click')

  window.location.search = '?gclid=pilot-click'
  assert.equal(readPilotAcquisitionCampaign(), pilotCampaign)
  window.location.search = '?gclid=later-click'
  track('checkout_started', { plan: 'pro', billing: 'monthly' })
  window.location.search = ''
  assert.equal(readGclid(), 'later-click')
  assert.equal(readPilotAcquisitionCampaign(), null)
  assert.deepEqual(window.dataLayer, [{ event: 'checkout_started', plan: 'pro', billing: 'monthly' }])
})

test('pilot tags require an exact Google CPC match and a valid click ID', (t) => {
  browserAttribution(t)
  setAnalyticsConsent('all')
  for (const search of [
    pilotUrl.replace('&gclid=pilot-click', ''),
    pilotUrl.replace('pilot-click', 'invalid%20click'),
    pilotUrl.replace('utm_source=google', 'utm_source=bing'),
    pilotUrl.replace('utm_medium=cpc', 'utm_medium=organic'),
    pilotUrl.replace(pilotCampaign, 'another_campaign'),
  ]) {
    window.location.search = search
    assert.equal(readPilotAcquisitionCampaign(), null)
  }
})

test('checker records only the first consented step per mode and never sends list or campaign details', (t) => {
  browserAttribution(t, '?utm_source=linkedin&utm_campaign=checker_demo_01')
  const record = createWebsiteCheckerTracker()
  const events = ['website_checker_compared', 'website_checker_copied', 'website_checker_search_clicked']

  for (const event of events) record(event, true)
  setAnalyticsConsent('all')
  assert.deepEqual(window.dataLayer, []) // No replay when consent is granted.
  for (const event of events) {
    record(event, true)
    record(event, true)
  }
  setAnalyticsConsent('necessary')
  for (const event of events) record(event, false)
  assert.deepEqual(window.dataLayer, events.map(event => ({ event, checker_input: 'example' })))

  setAnalyticsConsent('all')
  for (const event of events) {
    record(event, false)
    record(event, false)
  }
  assert.deepEqual(window.dataLayer, ['example', 'custom'].flatMap(checker_input =>
    events.map(event => ({ event, checker_input })),
  ))
  assert.equal(document.cookie, '')
  assert.equal(readPilotAcquisitionCampaign(), null)

  const nextVisit = createWebsiteCheckerTracker()
  nextVisit('website_checker_compared', false)
  assert.equal(window.dataLayer.length, 7)
})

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

test('activation counts a new save once after a nonempty search and retains no marker after opt-out', (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-12-01T16:00:00Z') })
  globalThis.window = {
    localStorage: storage(),
    sessionStorage: storage(),
    location: { search: '' },
    dataLayer: [],
    dispatchEvent() {},
  }
  t.after(() => { delete globalThis.window })
  const activation = () => window.dataLayer.filter(({ event }) => event === 'first_nonempty_lead_search' || event === 'first_lead_saved')

  setAnalyticsConsent('necessary')
  recordFirstNonemptyLeadSearch(Date.now())
  recordFirstLeadSave()
  assert.deepEqual(activation(), [])

  setAnalyticsConsent('all')
  recordFirstLeadSearch(Date.now())
  recordFirstLeadSave()
  assert.deepEqual(activation(), [])

  recordFirstNonemptyLeadSearch(Date.now())
  t.mock.timers.tick(3_600_000)
  recordFirstLeadSave()
  recordFirstLeadSave()
  assert.deepEqual(activation(), [
    { event: 'first_nonempty_lead_search' },
    { event: 'first_lead_saved', within_24_hours: true },
  ])

  setAnalyticsConsent('necessary')
  setAnalyticsConsent('all')
  recordFirstLeadSave()
  assert.equal(activation().length, 2)
  recordFirstNonemptyLeadSearch(Date.now())
  t.mock.timers.tick(25 * 3_600_000)
  recordFirstLeadSave()
  assert.deepEqual(activation().at(-1), { event: 'first_lead_saved', within_24_hours: false })
})
