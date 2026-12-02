import type { Lead } from '@/types/lead'

export type LeadEmail = { email: string; emailConfidence: NonNullable<Lead['emailConfidence']> }
export type LeadEmailFound = (lead: Pick<Lead, 'id' | 'website'>, result: LeadEmail) => void

const confidenceRank: Record<LeadEmail['emailConfidence'], number> = { guessed: 1, likely: 2, verified: 3 }

export function mergeLeadEmail<T extends Pick<Lead, 'email' | 'emailConfidence'>>(lead: T, found: LeadEmail): T {
  if (lead.email) {
    // An existing address without lookup metadata may have been entered by the user.
    if (!lead.emailConfidence && lead.email !== found.email) return lead
    if (lead.emailConfidence && confidenceRank[lead.emailConfidence] > confidenceRank[found.emailConfidence]) return lead
  }
  return { ...lead, ...found }
}
