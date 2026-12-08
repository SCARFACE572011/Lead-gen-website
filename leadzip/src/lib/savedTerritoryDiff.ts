import { websiteOpportunityFindings, websiteUrl, type WebsiteCheckEvidence } from '@/lib/leadOpportunity'

export interface TerritoryListing {
  website: string
  evidence?: WebsiteCheckEvidence
}

type MatchedListing = TerritoryListing & { id: string; businessName: string }

export type TerritoryUpdateDetail =
  | { kind: 'new_match'; businessName: string }
  | {
    kind: 'website_change'
    businessName: string
    previouslyCheckedAt: string
    checkedAt: string
    checkedPage: string
    added: string[]
    cleared: string[]
  }

export type TerritoryUpdate = TerritoryUpdateDetail & {
  id: string
  searchId: string
  territoryName: string
  observedAt: string
}

type TerritoryEvent = TerritoryUpdateDetail & { key: string; leadId: string }

/** Compare the same page even if its latest check followed an HTTPS or www redirect. */
function pageIdentity(value: string) {
  const page = websiteUrl(value)
  return page && `${page.host.replace(/^www\./, '')}${page.pathname}${page.search}`
}

export function diffTerritory(
  previous: Record<string, TerritoryListing> | null,
  matching: readonly MatchedListing[],
) {
  const entries: [string, TerritoryListing][] = []
  const events: TerritoryEvent[] = []

  for (const lead of matching) {
    const prior = previous && Object.hasOwn(previous, lead.id) ? previous[lead.id] : undefined
    const sameWebsite = prior?.website === lead.website
    const pastCheck = sameWebsite ? prior?.evidence : undefined
    const newCheck = lead.evidence
    const latest = !pastCheck || (newCheck && newCheck.checkedAt > pastCheck.checkedAt) ? newCheck : pastCheck
    entries.push([lead.id, { website: lead.website, evidence: latest }])

    if (!previous) continue
    if (!prior) {
      events.push({ key: 'match', leadId: lead.id, kind: 'new_match', businessName: lead.businessName })
      continue
    }
    if (!pastCheck || !latest || latest === pastCheck ||
      pageIdentity(pastCheck.checkedPage) !== pageIdentity(latest.checkedPage)) continue

    const was = websiteOpportunityFindings({ website: lead.website, opportunityEvidence: pastCheck })
    const now = websiteOpportunityFindings({ website: lead.website, opportunityEvidence: latest })
    const added = now.filter((finding) => !was.includes(finding))
    const cleared = was.filter((finding) => !now.includes(finding))
    if (!added.length && !cleared.length) continue

    events.push({
      leadId: lead.id,
      key: `check:${latest.checkedAt}`,
      kind: 'website_change',
      businessName: lead.businessName,
      previouslyCheckedAt: pastCheck.checkedAt,
      checkedAt: latest.checkedAt,
      checkedPage: latest.checkedPage,
      added,
      cleared,
    })
  }

  return { listings: Object.fromEntries(entries), events }
}
