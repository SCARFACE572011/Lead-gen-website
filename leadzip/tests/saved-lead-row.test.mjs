import assert from 'node:assert/strict'
import test from 'node:test'
import { loadTypeScriptModule, modulePath } from './helpers/load-typescript-module.mjs'

const { mapSavedLeadRow } = await loadTypeScriptModule(
  modulePath('src/lib/savedLeadRows.ts'),
  {
    '@/lib/providers/overturePilotCoverage': modulePath('src/lib/providers/overturePilotCoverage.ts'),
    '@/lib/leadOpportunity': modulePath('src/lib/leadOpportunity.ts'),
    '@/lib/leadFollowUp': modulePath('src/lib/leadFollowUp.ts'),
  }
)

test('saved database rows retain enrichment and pipeline fields across pagination/export', () => {
  const lead = mapSavedLeadRow({
    id: 'provider-1',
    user_id: 'user-1',
    business_name: 'Example Dental',
    category: 'Dentists',
    rating: '4.8',
    review_count: 123,
    lead_score: 87,
    status: 'contacted',
    email: 'owner@example.com',
    email_confidence: 'verified',
    digital_health_score: 64,
    pipeline_stage: 'meeting',
    created_at: '2026-08-13T12:00:00.000Z',
  })

  assert.equal(lead.businessName, 'Example Dental')
  assert.equal(lead.rating, 4.8)
  assert.equal(lead.reviewCount, 123)
  assert.equal(lead.email, 'owner@example.com')
  assert.equal(lead.emailConfidence, 'verified')
  assert.equal(lead.digitalHealthScore, 64)
  assert.equal(lead.pipelineStage, 'meeting')
  assert.equal(lead.savedAt, '2026-08-13T12:00:00.000Z')
})

test('invalid legacy status values fail closed to stable defaults', () => {
  const lead = mapSavedLeadRow({ id: 'provider-2', business_name: 'Legacy Lead' })
  assert.equal(lead.status, 'new')
  assert.equal(lead.pipelineStage, 'new')
  assert.equal(lead.rating, null)
  assert.equal(lead.opportunityEvidence, undefined)
  assert.equal(lead.followUpDueOn, undefined)
  assert.equal(lead.followUpRevision, undefined)
})

test('saved follow-up fields preserve both scheduled dates and explicit clears', () => {
  const row = {
    follow_up_due_on: '2026-12-09',
    follow_up_revision: '8b9eca4a-5436-4aa4-8980-bc15822b15a5',
  }
  assert.equal(mapSavedLeadRow(row).followUpDueOn, row.follow_up_due_on)
  assert.equal(mapSavedLeadRow(row).followUpRevision, row.follow_up_revision)
  assert.equal(mapSavedLeadRow({ ...row, follow_up_due_on: null }).followUpDueOn, null)
  assert.equal(mapSavedLeadRow({ ...row, follow_up_due_on: '2026-11-31' }).followUpDueOn, null)
})

test('saved observations retain their original date and are bound to the persisted website', () => {
  const checked = {
    website: 'https://example.net/',
    checkedPage: 'https://example.net/',
    checkedAt: '2026-10-11T09:30:00.000Z',
    findings: ['missing_viewport'],
  }
  const row = { id: 'provider-3', website: 'https://example.net', opportunity_evidence: checked }
  assert.deepEqual(mapSavedLeadRow(row).opportunityEvidence, checked)
  assert.equal(mapSavedLeadRow({ ...row, website: 'https://changed.example/' }).opportunityEvidence, undefined)
})
