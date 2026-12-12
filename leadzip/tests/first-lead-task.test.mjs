import assert from 'node:assert/strict'
import test from 'node:test'
import { loadTypeScriptModule, modulePath } from './helpers/load-typescript-module.mjs'

const { firstLeadTask } = await loadTypeScriptModule(modulePath('src/lib/firstLeadTask.ts'), {
  './leadOpportunity': modulePath('src/lib/leadOpportunity.ts'),
})
const site = { category: 'Roofing', website: 'https://example.org/' }

test('a blank directory field prompts research, even for a trade with a specific task', () => {
  assert.match(firstLeadTask({ website: '', phone: '555' }), /phone number/)
  assert.match(firstLeadTask({ ...site, address: 'Main St' }, 'research'), /name and address/)
  assert.match(firstLeadTask({ website: '', instagramUrl: 'https://example.org' }), /social profiles/)
  assert.match(firstLeadTask({ ...site, website: ' ' }), /name and town/)
})

test('website guidance follows the trade and provides a neutral fallback', () => {
  assert.match(firstLeadTask(site), /request a quote/)
  assert.match(firstLeadTask({ ...site, category: 'Hair & Beauty Salons' }), /booking/)
  assert.match(firstLeadTask({ ...site, category: 'Restaurants' }), /menu/)
  assert.match(firstLeadTask({ ...site, category: 'Custom Keyword' }), /get in touch/)
})

test('only current findings for the linked site produce a technical recheck', () => {
  const check = { website: site.website, checkedPage: site.website, checkedAt: new Date().toISOString(), findings: ['missing_viewport'] }
  const suggest = overrides => firstLeadTask({ ...site, opportunityEvidence: { ...check, ...overrides } }, 'verified')
  assert.match(suggest({}), /zooming/)
  assert.match(suggest({ findings: ['missing_page_title'] }), /tab title/)
  assert.match(suggest({ findings: ['http_connection'], checkedPage: 'http://example.org/' }), /HTTPS/)
  assert.equal(suggest({ checkedAt: '2020-01-01T00:00:00Z' }), firstLeadTask(site))
  assert.equal(suggest({ website: 'https://example.net/' }), firstLeadTask(site))
})
