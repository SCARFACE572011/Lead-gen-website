import type { DigitalHealthDetails, Lead } from '@/types/lead'

const FINDINGS = {
  http_connection: 'Page loaded over HTTP',
  missing_viewport: 'No mobile viewport tag in page source',
  missing_page_title: 'No page title in page source',
} as const

export interface WebsiteCheckEvidence {
  website: string
  checkedPage: string
  checkedAt: string
  findings: (keyof typeof FINDINGS)[]
}

export interface WebsiteCheckResult {
  score: number
  details: DigitalHealthDetails
  opportunityEvidence?: WebsiteCheckEvidence
}

const MAX_WEBSITE_URL_LENGTH = 2_048
export const WEBSITE_CHECK_FRESH_MS = 7 * 24 * 60 * 60_000
export const WEBSITE_PROSPECT_LIMIT = 5

export function websiteUrl(value: string): URL | null {
  const trimmed = value.trim()
  if (!trimmed || trimmed.length > MAX_WEBSITE_URL_LENGTH) return null
  if (/^[a-z][a-z0-9+.-]*:\/\//i.test(trimmed) && !/^https?:\/\//i.test(trimmed)) return null
  try {
    const url = new URL(/^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`)
    if (!url.hostname || url.username || url.password) return null
    url.hash = ''
    return url
  } catch {
    return null
  }
}

function rootHostname(url: URL) {
  return url.hostname.replace(/^www\./, '')
}

function sameWebsiteHost(a: URL, b: URL): boolean {
  return rootHostname(a) === rootHostname(b)
}

export function websiteCheckHostname(website: string): string | undefined {
  const url = websiteUrl(website)
  return url ? rootHostname(url) : undefined
}

function isWebsiteFinding(value: unknown): value is keyof typeof FINDINGS {
  return typeof value === 'string' && Object.hasOwn(FINDINGS, value)
}

function readPageHead(html: string): string {
  return html
    .replace(/<!--[\s\S]*?-->|<(script|style|template)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, '')
    .match(/<head(?:\s[^>]*)?>[\s\S]*?<\/head\s*>/i)?.[0] ?? ''
}

export function hasMobileViewportTag(html: string): boolean {
  const tags = readPageHead(html).match(/<meta\b(?:[^"'<>]|"[^"]*"|'[^']*')*>/gi) ?? []
  return tags.some((tag) =>
    Array.from(tag.matchAll(/\s+([\w:-]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>]+)))?/g))
      .some(([, name, doubleQuoted, singleQuoted, unquoted]) =>
        name.toLowerCase() === 'name' &&
        (doubleQuoted ?? singleQuoted ?? unquoted ?? '').toLowerCase() === 'viewport'
      )
  )
}

interface ProbedPage {
  ok: boolean
  finalUrl: string
  body: string
}

export function buildWebsiteCheckEvidence(
  website: string,
  page: ProbedPage,
  checkedAt: string,
): WebsiteCheckEvidence | undefined {
  const requested = websiteUrl(website)
  const final = websiteUrl(page.finalUrl)
  const head = readPageHead(page.body)
  if (!page.ok || !requested || !final || !head) return undefined

  // Tolerate a www redirect but do not attribute another site's page to this listing.
  if (!sameWebsiteHost(requested, final)) return undefined

  const title = head.match(/<title\b[^>]*>([\s\S]*?)<\/title\s*>/i)?.[1] ?? ''
  if (/^\s*(?:just a moment|attention required|access denied|robot check|verify (?:that )?you are human)/i.test(title)) {
    return undefined
  }

  const findings: WebsiteCheckEvidence['findings'] = []
  if (final.protocol === 'http:') findings.push('http_connection')
  if (!hasMobileViewportTag(head)) findings.push('missing_viewport')
  if (!title.trim()) findings.push('missing_page_title')

  return { website: requested.href, checkedPage: final.href, checkedAt, findings }
}

/** Normalize a carried-forward observation. Private exports accept these as
 * supplied row data and do not attest to who performed the checks. */
export function normalizeWebsiteCheckEvidence(value: unknown, website: string): WebsiteCheckEvidence | undefined {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return undefined
  const evidence = value as Record<string, unknown>
  const requested = websiteUrl(website)
  const checkedPage = typeof evidence.checkedPage === 'string' ? websiteUrl(evidence.checkedPage) : null
  if (!requested || evidence.website !== requested.href || !checkedPage || !sameWebsiteHost(requested, checkedPage)) {
    return undefined
  }
  if (typeof evidence.checkedAt !== 'string' || evidence.checkedAt.length !== 24) return undefined
  const timestamp = Date.parse(evidence.checkedAt)
  if (!Number.isFinite(timestamp) || new Date(timestamp).toISOString() !== evidence.checkedAt) return undefined

  if (!Array.isArray(evidence.findings) || evidence.findings.length > Object.keys(FINDINGS).length) return undefined
  const findings: WebsiteCheckEvidence['findings'] = []
  for (const finding of evidence.findings) {
    if (!isWebsiteFinding(finding)) return undefined
    if (finding === 'http_connection' && checkedPage.protocol !== 'http:') return undefined
    if (!findings.includes(finding)) findings.push(finding)
  }
  return {
    website: requested.href,
    checkedPage: checkedPage.href,
    checkedAt: evidence.checkedAt,
    findings,
  }
}

export function getWebsiteCheck(lead: Pick<Lead, 'website' | 'opportunityEvidence'>) {
  return normalizeWebsiteCheckEvidence(lead.opportunityEvidence, lead.website)
}

export function hasCurrentWebsiteCheck(lead: Pick<Lead, 'website' | 'opportunityEvidence'>): boolean {
  return getWebsiteCheck(lead) !== undefined
}

export function hasFreshWebsiteCheck(lead: Pick<Lead, 'website' | 'opportunityEvidence'>, now = Date.now()): boolean {
  const checkedAt = getWebsiteCheck(lead)?.checkedAt
  if (!checkedAt) return false
  const age = now - Date.parse(checkedAt)
  return age >= 0 && age < WEBSITE_CHECK_FRESH_MS
}

export function websiteOpportunityFindings(lead: Pick<Lead, 'website' | 'opportunityEvidence'>): string[] {
  return getWebsiteCheck(lead)?.findings.map((finding) => FINDINGS[finding]).filter(Boolean) ?? []
}

function hasReachableContact(lead: Lead) {
  return Boolean(lead.phone || (lead.email && lead.emailConfidence === 'verified'))
}

export function rankMarketingOpportunities(leads: Lead[]): Lead[] {
  return leads
    .map((lead) => ({ lead, findings: websiteOpportunityFindings(lead).length }))
    .filter(({ findings }) => findings > 0)
    .sort((a, b) =>
      Number(hasReachableContact(b.lead)) - Number(hasReachableContact(a.lead)) ||
      b.findings - a.findings ||
      (a.lead.distanceMiles ?? Infinity) - (b.lead.distanceMiles ?? Infinity) ||
      a.lead.businessName.localeCompare(b.lead.businessName)
    )
    .map(({ lead }) => lead)
}

export function shortlistWebsiteProspects(leads: Lead[], now = Date.now()): Lead[] {
  const seen = new Set<string>()
  const ranked = rankMarketingOpportunities(leads.filter((lead) => hasFreshWebsiteCheck(lead, now)))
  const shortlist: Lead[] = []
  for (const lead of ranked) {
    const hostname = websiteCheckHostname(lead.website)
    if (!hostname || seen.has(hostname)) continue
    seen.add(hostname)
    shortlist.push(lead)
    if (shortlist.length === WEBSITE_PROSPECT_LIMIT) break
  }
  return shortlist
}

export type WebsiteCheckOutcome =
  | { status: 'checked'; result: WebsiteCheckResult }
  | { status: 'site_unavailable' | 'quota_exhausted' | 'retry_later' }

export async function requestWebsiteCheckOutcome(website: string): Promise<WebsiteCheckOutcome> {
  try {
    const response = await fetch('/api/leads/enrich/health', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ website }),
    })
    const result: (Partial<WebsiteCheckResult> & { code?: string; error?: string }) | null = await response.json()
    if (response.status === 429 && result?.code === 'FEATURE_QUOTA_EXCEEDED') {
      return { status: 'quota_exhausted' }
    }
    if (!response.ok) return { status: 'retry_later' }
    if (result?.error === 'unreachable') return { status: 'site_unavailable' }
    if (typeof result?.score !== 'number' || !result.details) return { status: 'retry_later' }
    return {
      status: 'checked',
      result: { score: result.score, details: result.details, opportunityEvidence: result.opportunityEvidence },
    }
  } catch {
    return { status: 'retry_later' }
  }
}

export async function requestWebsiteCheck(website: string): Promise<WebsiteCheckResult | null> {
  const outcome = await requestWebsiteCheckOutcome(website)
  return outcome.status === 'checked' ? outcome.result : null
}
