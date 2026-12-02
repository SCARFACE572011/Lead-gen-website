import 'server-only'
import { createHash } from 'node:crypto'
import type { SupabaseClient } from '@supabase/supabase-js'
import {
  normalizeWebsiteCheckEvidence,
  websiteUrl,
  WEBSITE_CHECK_FRESH_MS,
  type WebsiteCheckResult,
} from '@/lib/leadOpportunity'

const CHECK_TABLE = 'website_check_observations'
const LOOKUP_BATCH_SIZE = 50

interface CheckRow {
  website_hash: string
  website: string
  checked_at: string
  result: unknown
}

function websiteHash(website: string) {
  return createHash('sha256').update(website).digest('hex')
}

function readResult(row: CheckRow, now: number): WebsiteCheckResult | undefined {
  if (!row.result || typeof row.result !== 'object' || Array.isArray(row.result)) return
  const { score, details, opportunityEvidence } = row.result as Partial<WebsiteCheckResult>
  const evidence = normalizeWebsiteCheckEvidence(opportunityEvidence, row.website)
  if (!evidence || typeof score !== 'number' || !Number.isInteger(score) || score < 0 || score > 100 || !details) return
  const checked = Date.parse(evidence.checkedAt)
  if (checked !== Date.parse(row.checked_at) || checked <= now - WEBSITE_CHECK_FRESH_MS || checked > now) return
  const safeDetails = {
    hasWebsite: details.hasWebsite,
    hasHttps: details.hasHttps,
    mobileResponsive: details.mobileResponsive,
    hasAnalytics: details.hasAnalytics,
    hasGoogleAds: details.hasGoogleAds,
    hasFacebookAds: details.hasFacebookAds,
    hasGBP: details.hasGBP,
    hasContactForm: details.hasContactForm,
    fastLoad: details.fastLoad,
  }
  if (!Object.values(safeDetails).every((value) => typeof value === 'boolean')) return
  return { score, details: safeDetails, opportunityEvidence: evidence }
}

/** Read only the signed-in user's recent, server-recorded results. */
export async function readFreshWebsiteChecks(
  db: Pick<SupabaseClient, 'from'>,
  userId: string,
  websites: readonly string[],
): Promise<Map<string, WebsiteCheckResult>> {
  const targets = new Map<string, { website: string; inputs: string[] }>()
  for (const input of new Set(websites.map((website) => website.trim()))) {
    const website = websiteUrl(input)?.href
    if (!website) continue
    const key = websiteHash(website)
    const existing = targets.get(key)
    if (existing?.website === website) existing.inputs.push(input)
    else if (!existing) targets.set(key, { website, inputs: [input] })
  }

  const checks = new Map<string, WebsiteCheckResult>()
  const hashes = [...targets.keys()]
  const now = Date.now()
  const cutoff = new Date(now - WEBSITE_CHECK_FRESH_MS).toISOString()
  for (let start = 0; start < hashes.length; start += LOOKUP_BATCH_SIZE) {
    try {
      const { data, error } = await db.from(CHECK_TABLE).select('website_hash,website,checked_at,result')
        .eq('user_id', userId).in('website_hash', hashes.slice(start, start + LOOKUP_BATCH_SIZE)).gte('checked_at', cutoff)
      if (error) break
      for (const row of (data ?? []) as CheckRow[]) {
        const target = targets.get(row.website_hash)
        if (!target || target.website !== row.website) continue
        const result = readResult(row, now)
        if (result) for (const input of target.inputs) checks.set(input, result)
      }
    } catch {
      break
    }
  }
  return checks
}

/** Persist observations from the website probe using the service client. */
export async function recordWebsiteCheck(
  db: Pick<SupabaseClient, 'rpc'>,
  userId: string,
  website: string,
  result: WebsiteCheckResult,
) {
  const normalized = websiteUrl(website)?.href
  const checkedAt = result.opportunityEvidence?.checkedAt
  if (!normalized || !checkedAt) return
  const hash = websiteHash(normalized)
  const observation = readResult({ website_hash: hash, website: normalized, checked_at: checkedAt, result }, Date.now())
  if (!observation) return

  try {
    await db.rpc('record_website_check_observation', {
      p_user_id: userId,
      p_website_hash: hash,
      p_website: normalized,
      p_checked_at: checkedAt,
      p_result: observation,
    })
  } catch {
    // Cache availability does not decide whether the live observation is usable.
  }
}
