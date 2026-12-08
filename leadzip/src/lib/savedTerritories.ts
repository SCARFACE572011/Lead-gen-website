import 'server-only'
import type { SupabaseClient } from '@supabase/supabase-js'
import { isUsZip } from '@/lib/geocode'
import { searchLeadsCombined } from '@/lib/providers/combinedProvider'
import { isOverturePilot, OVERTURE_SOURCE } from '@/lib/providers/overturePilotCoverage'
import { readFreshWebsiteChecks } from '@/lib/websiteCheckCache'
import { readSavedSearchOptions } from '@/types/saved-search'
import { diffTerritory, type TerritoryListing, type TerritoryUpdate } from '@/lib/savedTerritoryDiff'
import { websiteUrl } from '@/lib/leadOpportunity'
import type { Lead, SearchParams, SearchResult } from '@/types/lead'

/**
 * Rebuild the SearchParams an interactive search would have used for a saved row,
 * so this cron lands on the SAME cache key.
 *
 * saved_searches stores the location in one text `zip` column: a US ZIP for the ZIP
 * fast path, or free text ("Berlin, Germany") for a worldwide search. Treating that
 * free text as a ZIP built the key "Berlin, Germany|Plumbers|6", which no
 * interactive search can ever produce, so every nightly run re-billed the provider
 * and shared nothing back. Mirroring the search route's own mode detection puts
 * international rows on the "intl:" key instead.
 *
 * country_code and radius_km are FEATURE-DETECTED: saved_searches may or may not
 * have those columns yet (20260812_saved_search_country.sql is applied by hand),
 * and the row comes from a `select('*')`, so a missing column is simply absent.
 * When they are absent this behaves exactly as it did before they existed.
 */
export function paramsForSavedSearch(row: Record<string, unknown>): SearchParams {
  const locationText = ((row.zip as string | null) ?? '').trim()
  const countryCode = ((row.country_code as string | null | undefined) ?? '').trim().toUpperCase()
  const usIntent = countryCode === '' || countryCode === 'US'
  const radiusMiles = (row.radius as number | null) ?? 25
  // radius_km is the canonical radius for a worldwide row, because the legacy
  // `radius` column is integer MILES and km -> miles -> km is LOSSY for two of the
  // five radius options the UI offers: 1 km saves as 1 mi and re-keys as 2km,
  // 25 km saves as 16 mi and re-keys as 26km (5/10/50 km land back on themselves).
  // Those two therefore keyed off the interactive cache pool entirely and re-billed
  // the provider every night. Rows saved before the migration have no radius_km, so
  // they keep the old converted-miles behavior rather than changing key mid-life.
  const rawKm = row.radius_km as number | null | undefined
  const radiusKm = typeof rawKm === 'number' && rawKm > 0 ? Math.round(rawKm) : undefined
  const keyword = (row.keyword as string | null) ?? undefined
  const category = (row.category as string | null) ?? ''
  const options = readSavedSearchOptions(row.search_options)

  // US ZIP fast path — byte-for-byte the legacy params (no radiusKm, no country),
  // so the legacy cache key `{zip}|{category}|{miles}` is reproduced exactly.
  if (usIntent && isUsZip(locationText)) {
    return { zipCode: locationText, radiusMiles, category, keyword, ...options }
  }
  return {
    ...options,
    exactZip: undefined,
    zipCode: '',
    location: locationText,
    countryCode: countryCode || undefined,
    radiusMiles,
    radiusKm,
    category,
    keyword,
  }
}

export interface TerritoryFeed {
  count: number
  updates: TerritoryUpdate[]
  completedAt: Record<string, string>
}

export async function readTerritoryFeed(
  db: SupabaseClient,
  userId: string,
  { searchId = null, after = null, limit = 12 }: {
    searchId?: string | null
    after?: string | null
    limit?: number
  } = {},
): Promise<TerritoryFeed> {
  const { data, error } = await db.rpc('read_saved_territory_updates', {
    p_user_id: userId,
    p_search_id: searchId,
    p_after: after,
    p_limit: limit,
  })
  if (error) throw error
  return data as TerritoryFeed
}

export function filterTerritoryMatches(leads: Lead[], params: SearchParams, pilot: boolean): Lead[] {
  const keyword = pilot || params.category === 'Custom Keyword' ? '' : params.keyword?.trim().toLowerCase() ?? ''
  return leads.filter((lead) => (
    (!keyword || lead.businessName.toLowerCase().includes(keyword)) &&
    (!params.hasWebsite || Boolean(lead.website)) &&
    (!params.noWebsite || (!lead.website && lead.websiteStatus !== 'unknown')) &&
    (!params.websiteUnlisted || lead.websiteStatus === 'unknown') &&
    (!params.hasPhone || Boolean(lead.phone)) &&
    (!params.minRating || (lead.rating != null && lead.rating >= params.minRating)) &&
    (!params.minReviews || (lead.reviewCount != null && lead.reviewCount >= params.minReviews))
  ))
}

export async function recordTerritorySnapshot(
  db: SupabaseClient,
  searchId: string,
  userId: string,
  source: string,
  leads: Lead[],
  observedAt: string,
) {
  const { data: cached, error } = await db.from('saved_territory_state')
    .select('version, source, completed_at, listings')
    .eq('search_id', searchId).maybeSingle()
  if (error) throw error
  if (cached?.completed_at && Date.parse(cached.completed_at) >= Date.parse(observedAt)) return

  const websites = leads.map((lead) => lead.website.trim()).filter(Boolean)
  const checks = await readFreshWebsiteChecks(db, userId, websites)
  const snapshot = diffTerritory(
    cached?.source === source ? cached.listings as Record<string, TerritoryListing> : null,
    leads.map((lead) => ({
      id: lead.id,
      businessName: lead.businessName,
      website: websiteUrl(lead.website)?.href ?? '',
      evidence: checks.get(lead.website.trim())?.opportunityEvidence,
    })),
  )
  const committed = await db.rpc('commit_saved_territory_snapshot', {
    p_search_id: searchId,
    p_user_id: userId,
    p_version: cached?.version ?? 0,
    p_source: source,
    p_observed_at: observedAt,
    p_listings: snapshot.listings,
    p_events: snapshot.events,
  })
  if (committed.error) throw committed.error
}

export function territorySnapshotOutcome(result: SearchResult) {
  if (result.coverage === 'limited') return 'partial' as const
  if (result.degraded) return 'unavailable' as const
  if (result.coverage !== 'covered' || result.source !== OVERTURE_SOURCE) return 'outside' as const
  if (result.total !== result.leads.length || result.nextOffset) return 'too_broad' as const
  return 'complete' as const
}

export async function refreshSavedTerritory(db: SupabaseClient, row: Record<string, unknown>) {
  if (!isOverturePilot()) return 'unsupported_provider' as const
  const params = paramsForSavedSearch(row)
  if (params.minRating || params.minReviews || params.noWebsite) return 'filters' as const

  const observedAt = new Date().toISOString()
  const result = await searchLeadsCombined(params)
  const outcome = territorySnapshotOutcome(result)
  if (outcome !== 'complete') return outcome

  await recordTerritorySnapshot(db, row.id as string, row.user_id as string, OVERTURE_SOURCE,
    filterTerritoryMatches(result.leads, params, true), observedAt)
  return 'complete' as const
}
