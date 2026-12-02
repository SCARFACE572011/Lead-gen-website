import test from 'node:test'
import assert from 'node:assert/strict'
import { loadTypeScriptModule, modulePath } from './helpers/load-typescript-module.mjs'

const { mergeLeadEmail } = await loadTypeScriptModule(modulePath('src/lib/leadEmail.ts'))
const found = { email: 'verified@example.com', emailConfidence: 'verified' }

test('merging Email Finder data keeps the whole result row for saves and exports', () => {
  const lead = { id: 'business-1', businessName: 'Fixture', notes: 'customer notes' }
  assert.deepEqual(mergeLeadEmail(lead, found), { ...lead, ...found })
})

test('a slower guess cannot replace a verified or customer-entered address', () => {
  const guess = { email: 'info@example.com', emailConfidence: 'guessed' }
  const manual = { email: 'owner@example.com' }
  assert.equal(mergeLeadEmail(found, guess), found)
  assert.equal(mergeLeadEmail(manual, guess), manual)
  assert.deepEqual(mergeLeadEmail(guess, found), found)
})
