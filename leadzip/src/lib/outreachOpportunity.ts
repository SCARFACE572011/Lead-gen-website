import { getWebsiteCheck, hasFreshWebsiteCheck, websiteOpportunityFindings } from '@/lib/leadOpportunity'
import type { Lead } from '@/types/lead'

export type OutreachPriority = 'verified' | 'research' | 'directory'

export interface OutreachOpportunity {
  priority: OutreachPriority
  label: string
  reason: string
  checkedAt?: string
  checkedPage?: string
}

const priorityOrder: Record<OutreachPriority, number> = { verified: 0, research: 1, directory: 2 }

const socialFields = [
  ['facebookUrl', 'Facebook'],
  ['instagramUrl', 'Instagram'],
  ['linkedinUrl', 'LinkedIn'],
] as const

function listedSocialPlatform(lead: Lead) {
  return socialFields.find(([field]) => Boolean(lead[field]?.trim()))?.[1]
}

function hasUnlistedWebsite(lead: Lead) {
  return !lead.website?.trim() && lead.websiteStatus !== 'listed'
}

function hasDirectContact(lead: Lead) {
  return Boolean(lead.phone?.trim() || (lead.email?.trim() && lead.emailConfidence === 'verified'))
}

function distance(lead: Lead) {
  return lead.distanceMiles != null && Number.isFinite(lead.distanceMiles) && lead.distanceMiles >= 0
    ? lead.distanceMiles
    : Infinity
}

function compareLocationAndName(a: Lead, b: Lead) {
  return distance(a) - distance(b) ||
    a.businessName.localeCompare(b.businessName, 'en') ||
    a.id.localeCompare(b.id, 'en')
}

/**
 * Shared search pages use directory evidence only. Personal website checks
 * can reorder loaded results without changing which listings the API returns.
 */
export function compareDirectoryOutreachPriority(a: Lead, b: Lead): number {
  return Number(hasUnlistedWebsite(b)) - Number(hasUnlistedWebsite(a)) ||
    Number(hasDirectContact(b)) - Number(hasDirectContact(a)) ||
    compareLocationAndName(a, b)
}

function evaluateOutreachOpportunity(lead: Lead, now: number): { opportunity: OutreachOpportunity; issueCount: number } {
  const check = lead.website?.trim() && hasFreshWebsiteCheck(lead, now) ? getWebsiteCheck(lead) : undefined
  if (check) {
    const findings = websiteOpportunityFindings(lead)
    const observation = { checkedAt: check.checkedAt, checkedPage: check.checkedPage }
    if (findings.length) {
      return {
        opportunity: {
          priority: 'verified',
          label: 'Verified opportunity',
          reason: findings.join(' · '),
          ...observation,
        },
        issueCount: findings.length,
      }
    }
    return {
      opportunity: {
        priority: 'directory',
        label: 'Directory match',
        reason: 'No tracked website issues found on the checked page.',
        ...observation,
      },
      issueCount: 0,
    }
  }

  const socialPlatform = listedSocialPlatform(lead)
  if (hasUnlistedWebsite(lead)) {
    return {
      opportunity: {
        priority: 'research',
        label: 'Worth researching',
        reason: socialPlatform
          ? `${socialPlatform} profile listed. Confirm whether the business has a standalone website before outreach.`
          : 'No website listed in the directory. Verify before outreach.',
      },
      issueCount: 0,
    }
  }

  return {
    opportunity: {
      priority: 'directory',
      label: 'Directory match',
      reason: socialPlatform
        ? `Listed in this search area. The directory links to ${socialPlatform}.`
        : 'Listed in this search area.',
    },
    issueCount: 0,
  }
}

export function getOutreachOpportunity(lead: Lead, now = Date.now()): OutreachOpportunity {
  return evaluateOutreachOpportunity(lead, now).opportunity
}

/** Prioritize checked findings, then directory clues, then other matches. */
export function rankOutreachOpportunities(leads: Lead[], now = Date.now()) {
  return leads
    .map((lead) => ({ lead, ...evaluateOutreachOpportunity(lead, now) }))
    .sort((a, b) =>
      priorityOrder[a.opportunity.priority] - priorityOrder[b.opportunity.priority] ||
      Number(hasDirectContact(b.lead)) - Number(hasDirectContact(a.lead)) ||
      b.issueCount - a.issueCount ||
      compareLocationAndName(a.lead, b.lead)
    )
    .map(({ lead, opportunity }) => ({ lead, opportunity }))
}
