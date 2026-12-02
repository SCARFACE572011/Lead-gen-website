import type { SupabaseClient } from '@supabase/supabase-js'
import type { Lead } from '@/types/lead'
import { normalizeWebsiteCheckEvidence, type WebsiteCheckEvidence } from '@/lib/leadOpportunity'
import { readFreshWebsiteChecks } from '@/lib/websiteCheckCache'

type Database = Pick<SupabaseClient, 'from'>
type LeadWebsite = Pick<Lead, 'id' | 'website'>

export async function attachSavedWebsiteEvidence(db: Database, userId: string, targets: LeadWebsite[]): Promise<void> {
  if (targets.length === 0) return
  try {
    const checks = await readFreshWebsiteChecks(db, userId, targets.map(({ website }) => website))
    const checked = targets.flatMap(({ id, website }) => {
      const evidence = normalizeWebsiteCheckEvidence(checks.get(website.trim())?.opportunityEvidence, website)
      return evidence ? [{ id, website, evidence }] : []
    })
    for (let offset = 0; offset < checked.length; offset += 10) {
      const updates = await Promise.all(checked.slice(offset, offset + 10).map(({ id, website, evidence }) => db
        .from('leads')
        .update({ opportunity_evidence: evidence })
        .eq('user_id', userId)
        .eq('id', id)
        .eq('website', website)
        // Canonical UTC ISO times are lexically ordered. Check age atomically
        // so a late retry cannot replace an observation from a newer check.
        .or(`opportunity_evidence.is.null,opportunity_evidence->>checkedAt.lt.${evidence.checkedAt}`)
        .abortSignal(AbortSignal.timeout(3000))))
      const failed = updates.find(({ error }) => error)?.error
      if (!failed) continue
      if (failed.code === 'PGRST204' || failed.code === '42703') return
      console.warn('[leads/save] could not preserve website evidence:', failed.code)
    }
  } catch {
    // Lead storage still succeeds while the optional evidence store is down.
    console.warn('[leads/save] could not preserve website evidence')
  }
}

/** A submitted observation signals export intent. Its content is resolved
 * from a trusted current check or a matching observation on the owned lead. */
export async function resolveExportWebsiteEvidence(db: Database, userId: string, leads: Lead[]): Promise<Lead[]> {
  const requested = leads.filter((lead) => lead.opportunityEvidence)
  if (requested.length === 0) return leads
  const evidenceById = new Map<string, WebsiteCheckEvidence>()
  try {
    const checks = await readFreshWebsiteChecks(db, userId, requested.map(({ website }) => website))
    const needsSavedEvidence = requested.filter(({ id, website }) => {
      const evidence = normalizeWebsiteCheckEvidence(checks.get(website.trim())?.opportunityEvidence, website)
      if (evidence) evidenceById.set(id, evidence)
      return !evidence
    })
    // Skip lookup for generated/unchecked rows. Keep ID batches small because
    // PostgREST puts in-filters in the URL.
    for (let offset = 0; offset < needsSavedEvidence.length; offset += 20) {
      const batch = needsSavedEvidence.slice(offset, offset + 20)
      const requestedWebsites = new Map(batch.map(({ id, website }) => [id, website]))
      const { data, error } = await db.from('leads')
        .select('id, website, opportunity_evidence')
        .eq('user_id', userId)
        .in('id', [...requestedWebsites.keys()])
        .abortSignal(AbortSignal.timeout(3000))
      if (error) break
      for (const row of data ?? []) {
        const persisted = normalizeWebsiteCheckEvidence(row.opportunity_evidence, row.website ?? '')
        const evidence = normalizeWebsiteCheckEvidence(persisted, requestedWebsites.get(row.id) ?? '')
        if (evidence) evidenceById.set(row.id, evidence)
      }
    }
  } catch {
    // Missing evidence should not block an ordinary CSV export.
  }
  return leads.map((lead) => lead.opportunityEvidence
    ? { ...lead, opportunityEvidence: evidenceById.get(lead.id) }
    : lead)
}
