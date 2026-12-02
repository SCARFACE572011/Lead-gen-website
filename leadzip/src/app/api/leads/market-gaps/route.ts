import { NextRequest, NextResponse } from 'next/server'
import { searchLeads } from '@/lib/providers/leadDataProvider'
import type { Lead, SearchParams, SearchResult } from '@/types/lead'
import { buildCacheKey, CACHE_TTL_MS } from '@/lib/leadsCache'
import { marketGapsLimiter, pilotMarketGapsLimiter, checkRateLimit } from '@/lib/ratelimit'
import { requireActiveUser } from '@/lib/requireActiveUser'
import { LocationNotFoundError, resolveSearchLocation } from '@/lib/geocode'
import {
  getOverturePilotLocation,
  isOverturePilot,
  OVERTURE_LICENSES,
  OVERTURE_OUTSIDE_COVERAGE,
  overtureCoverageFromSource,
} from '@/lib/providers/overturePilotCoverage'
import {
  featureQuotaExceededResponse,
  featureUsageUnavailableResponse,
  reserveFeatureUsage,
} from '@/lib/featureUsage'

export const maxDuration = 60

const RADIUS_MILES = 25
const INTERNATIONAL_RADIUS_KM = 25
const GAP_CATEGORIES = [
  'Plumbers',
  'Dentists',
  'Hair & Beauty Salons',
  'Restaurants',
  'Contractors',
  'Auto Shops',
] as const

export interface CategoryGap {
  category: string
  total: number
  sampleSize: number
  websiteListedPct: number | null
  websiteListingsCounted?: number
  noWebsitePct: number | null
  weakRatingPct: number | null
  avgReviews: number | null
  avgRating: number | null
  opportunityIndex: number | null
  fromCache: boolean
  error?: string
}

type MarketPool = SearchResult & { countryCode?: string }

type CatalogCachePayload = Pick<MarketPool, 'countryCode' | 'locationLabel' | 'coverageNote' | 'websiteListedCount'> & {
  version: 1
  leads: Lead[]
}

function readCachedPool(
  row: { leads: unknown; total?: number | null; source?: string | null } | null,
  catalogOnly: boolean,
): MarketPool | undefined {
  if (!row) return undefined
  const value = row.leads
  // Older catalog rows and shared legacy rows store plain lead arrays.
  const payload = catalogOnly && value && typeof value === 'object' && 'version' in value && value.version === 1
    ? value as Partial<CatalogCachePayload>
    : undefined
  const leads = payload?.leads ?? value
  if (!Array.isArray(leads) || leads.length === 0) return undefined
  return {
    leads,
    total: row.total ?? leads.length,
    source: row.source ?? undefined,
    coverage: overtureCoverageFromSource(row.source),
    countryCode: typeof payload?.countryCode === 'string' ? payload.countryCode : undefined,
    locationLabel: typeof payload?.locationLabel === 'string' ? payload.locationLabel : undefined,
    coverageNote: typeof payload?.coverageNote === 'string' ? payload.coverageNote : undefined,
    websiteListedCount: typeof payload?.websiteListedCount === 'number' ? payload.websiteListedCount : undefined,
  }
}

function parseLocation(input: unknown): Omit<SearchParams, 'category'> | null {
  if (typeof input !== 'object' || input === null) return null
  const { zipCode, location, countryCode } = input as Record<string, unknown>
  if (countryCode != null && (typeof countryCode !== 'string' || !/^[A-Z]{2}$/i.test(countryCode.trim()))) return null
  const normalizedCountry = typeof countryCode === 'string' ? countryCode.trim().toUpperCase() : undefined
  const country = normalizedCountry === 'UK' ? 'GB' : normalizedCountry
  const raw = (typeof location === 'string' ? location.trim() : '') || (typeof zipCode === 'string' ? zipCode.trim() : '')
  if (raw.length < 2 || raw.length > 160) return null
  const usIntent = !country || country === 'US'
  if (usIntent && /^\d{5}(?:-\d{4})?$/.test(raw)) {
    return { zipCode: raw.slice(0, 5), countryCode: 'US', radiusMiles: RADIUS_MILES }
  }
  if (country === 'US' && /^[\d-]+$/.test(raw)) return null
  return country === 'US'
    ? { zipCode: '', location: raw, countryCode: country, radiusMiles: RADIUS_MILES }
    : {
      zipCode: '',
      location: raw,
      countryCode: country,
      radiusKm: INTERNATIONAL_RADIUS_KM,
      radiusMiles: INTERNATIONAL_RADIUS_KM / 1.609344,
    }
}

function analyzePool(
  category: string,
  result: SearchResult,
  fromCache: boolean,
  catalogOnly: boolean,
): CategoryGap {
  const { leads, source } = result
  const sampleSize = leads.length
  const total = typeof result.total === 'number' && Number.isSafeInteger(result.total)
    ? Math.max(sampleSize, result.total)
    : sampleSize
  const catalogWebsiteCount = result.websiteListedCount
  const hasFullWebsiteCount = catalogOnly && catalogWebsiteCount != null &&
    Number.isSafeInteger(catalogWebsiteCount) && catalogWebsiteCount >= 0 && catalogWebsiteCount <= total
  const websiteListingsCounted = hasFullWebsiteCount ? total : sampleSize
  const websiteListedCount = hasFullWebsiteCount ? catalogWebsiteCount : leads.filter((lead) => lead.website).length
  const websiteListedPct = websiteListingsCounted > 0 ? Math.round(100 * websiteListedCount / websiteListingsCounted) : null
  const noWebsitePct = websiteListedPct !== null && !catalogOnly &&
    source !== 'osm' && !leads.some((lead) => lead.websiteStatus === 'unknown')
    ? 100 - websiteListedPct
    : null
  const ratings = leads.flatMap((lead) => Number.isFinite(lead.rating) ? [Number(lead.rating)] : [])
  const reviews = leads.flatMap((lead) => Number.isFinite(lead.reviewCount) ? [Number(lead.reviewCount)] : [])
  const comparable = leads.filter((lead) => Number.isFinite(lead.rating) || Number.isFinite(lead.reviewCount))
  const weakCount = comparable.filter(
    (lead) => (lead.rating != null && lead.rating < 4) || (lead.reviewCount != null && lead.reviewCount < 10),
  ).length
  const weakRatingPct = comparable.length ? Math.round(100 * weakCount / comparable.length) : null
  const avgReviews = reviews.length ? Math.round(reviews.reduce((sum, value) => sum + value, 0) / reviews.length) : null
  const avgRating = ratings.length ? Math.round(10 * ratings.reduce((sum, value) => sum + value, 0) / ratings.length) / 10 : null
  const opportunityIndex = noWebsitePct != null && weakRatingPct != null
    ? Math.round(0.5 * noWebsitePct + 0.3 * weakRatingPct + 0.2 * (Math.min(total, 40) / 40 * 100))
    : null

  return {
    category, total, sampleSize, websiteListedPct, websiteListingsCounted,
    noWebsitePct, weakRatingPct, avgReviews, avgRating, opportunityIndex, fromCache,
  }
}

const unavailable = () => NextResponse.json(
  { error: 'Market gap data is temporarily unavailable. Please try again in a moment.', code: 'market_gaps_unavailable' },
  { status: 503, headers: { 'Retry-After': '30' } },
)

const outsideCoverage = () => NextResponse.json(
  { error: OVERTURE_OUTSIDE_COVERAGE, coverage: 'outside', code: 'outside_coverage' },
  { status: 422 },
)

export async function POST(request: NextRequest) {
  try {
    const location = parseLocation(await request.json().catch(() => null))
    if (!location) {
      return NextResponse.json(
        { error: 'Enter a valid ZIP code, postal code, or city and select the country if needed.', code: 'invalid_location' },
        { status: 400 },
      )
    }

    if (!process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL === 'https://placeholder.supabase.co') {
      console.error('[market-gaps] Supabase is not configured')
      return unavailable()
    }

    const { createClient } = await import('@/lib/supabase/server')
    const supabase = await createClient()
    const auth = await requireActiveUser(supabase)
    if (!auth.ok) {
      return auth.reason === 'unauthenticated'
        ? NextResponse.json({ error: 'Sign in to analyze market gaps' }, { status: 401 })
        : auth.response
    }
    const { user } = auth
    const catalogOnly = isOverturePilot()

    try {
      const { success, retryAfter } = await checkRateLimit(catalogOnly ? pilotMarketGapsLimiter : marketGapsLimiter, user.id)
      if (!success) {
        return NextResponse.json(
          { error: 'Market gap analysis is limited to a few runs per hour. Try again shortly, or search categories individually.', retryAfter },
          { status: 429, headers: { 'Retry-After': String(retryAfter) } },
        )
      }
    } catch (error) {
      console.warn('[market-gaps] rate limiter unavailable', error)
      return unavailable()
    }

    let admin: import('@supabase/supabase-js').SupabaseClient | null = null
    const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY
    if (serviceRoleKey) {
      const { createClient: createAdminClient } = await import('@supabase/supabase-js')
      admin = createAdminClient(process.env.NEXT_PUBLIC_SUPABASE_URL, serviceRoleKey, {
        auth: { autoRefreshToken: false, persistSession: false },
      })
    }

    const reserveRun = async () => {
      if (!admin) return featureUsageUnavailableResponse('market_gaps')
      const reservation = await reserveFeatureUsage(admin, user.id, 'market_gaps')
      if (!reservation.ok) return featureUsageUnavailableResponse('market_gaps')
      return reservation.usage.allowed ? null : featureQuotaExceededResponse(reservation.usage)
    }

    const pools = await Promise.all(GAP_CATEGORIES.map(async (category) => {
      // This private key namespace is the only one that stores catalog metadata
      // beside the sampled leads. Legacy keys still use shared plain arrays.
      const key = (catalogOnly ? 'market-gaps:v2:' : '') + buildCacheKey({ ...location, category })
      let cachedResult: MarketPool | undefined
      try {
        const { data: cached } = await supabase
          .from('leads_cache')
          .select('leads, total, source')
          .eq('cache_key', key)
          .gt('expires_at', new Date().toISOString())
          .maybeSingle()
        cachedResult = readCachedPool(cached, catalogOnly)
      } catch {
        // A failed cache read can recover from the provider.
      }
      return { category, key, cachedResult }
    }))

    // A fully cached analysis stays available during location-service outages.
    let locationFailure: 'not_found' | 'unavailable' | undefined
    if (pools.some((pool) => !pool.cachedResult)) {
      try {
        location.resolved = await resolveSearchLocation(location)
      } catch (error) {
        locationFailure = error instanceof LocationNotFoundError ? 'not_found' : 'unavailable'
        if (locationFailure === 'unavailable') console.warn('[market-gaps] location lookup failed', error)
      }
      if (!locationFailure && !catalogOnly) {
        const denied = await reserveRun()
        if (denied) return denied
      }
    }

    const loadPool = async (pool: typeof pools[number]): Promise<MarketPool | undefined> => {
      if (pool.cachedResult) return pool.cachedResult
      if (locationFailure) return undefined
      try {
        return await searchLeads({ ...location, category: pool.category })
      } catch (error) {
        console.warn(`[market-gaps] category "${pool.category}" failed`, error)
        return undefined
      }
    }

    // The catalog provider shares a single bounded area load among the open
    // searches. Keep paid calls sequential to preserve existing rate behavior.
    const raw: (MarketPool | undefined)[] = []
    if (catalogOnly) raw.push(...await Promise.all(pools.map(loadPool)))
    else for (const pool of pools) raw.push(await loadPool(pool))

    const results: CategoryGap[] = []
    const cacheWrites: { cache_key: string; leads: Lead[] | CatalogCachePayload; total: number; source: string; expires_at: string }[] = []
    let limitedCoverage = false
    let coverageNote: string | undefined
    let providerLocationLabel: string | undefined
    let cachedCountryCode: string | undefined
    let usedOverture = false
    let partialData = false
    for (const [index, { category, key, cachedResult }] of pools.entries()) {
      const result = raw[index]
      const fromCache = Boolean(cachedResult)
      if (result?.coverage === 'outside') return outsideCoverage()
      if (!result || (result.degraded && result.leads.length === 0)) {
        results.push({
          ...analyzePool(category, { leads: [], total: 0 }, false, catalogOnly),
          error: locationFailure ? 'Location could not be checked for this category' : 'Business data is temporarily unavailable for this category',
        })
        continue
      }
      if (!fromCache && !result.degraded && result.leads.length > 0) {
        cacheWrites.push({
          cache_key: key,
          leads: catalogOnly ? {
            version: 1,
            leads: result.leads,
            countryCode: location.countryCode ?? location.resolved?.countryCode,
            locationLabel: location.resolved?.displayName ?? result.locationLabel,
            coverageNote: result.coverageNote,
            ...(result.websiteListedCount !== undefined && { websiteListedCount: result.websiteListedCount }),
          } : result.leads,
          total: result.total,
          source: result.source ?? 'osm',
          expires_at: new Date(Date.now() + CACHE_TTL_MS).toISOString(),
        })
      }
      limitedCoverage ||= result.coverage === 'limited'
      coverageNote = fromCache ? coverageNote ?? result.coverageNote : result.coverageNote ?? coverageNote
      providerLocationLabel ??= result.locationLabel
      cachedCountryCode ??= result.countryCode
      usedOverture ||= result.source?.startsWith('overture_places') ?? false
      partialData ||= Boolean(result.degraded)
      results.push(analyzePool(category, result, fromCache, catalogOnly))
    }

    if (results.every((result) => result.error)) {
      if (locationFailure === 'not_found') {
        return NextResponse.json(
          { error: 'We could not locate that area. Check the country or try a nearby city.', code: 'location_not_found' },
          { status: 422 },
        )
      }
      return unavailable()
    }

    // Open-data lookups do not create vendor costs. Charge the monthly
    // allowance only when a fresh run returns listings the user can use.
    if (catalogOnly && results.some((result) => !result.error && !result.fromCache && result.sampleSize > 0)) {
      const denied = await reserveRun()
      if (denied) return denied
    }

    if (admin && cacheWrites.length > 0) {
      try {
        await admin.from('leads_cache').upsert(cacheWrites)
      } catch {
        // The current analysis is usable even when its cache write fails.
      }
    }

    const rankedByOpportunity = results.some((result) => !result.error && result.total > 0) &&
      results.every((result) => result.error || result.total === 0 || result.opportunityIndex !== null)
    results.sort((a, b) => Number(Boolean(a.error)) - Number(Boolean(b.error)) || (
      rankedByOpportunity ? (b.opportunityIndex ?? 0) - (a.opportunityIndex ?? 0) : b.total - a.total
    ) || b.total - a.total)

    return NextResponse.json({
      zipCode: location.zipCode,
      location: location.location,
      countryCode: location.countryCode ?? location.resolved?.countryCode ?? cachedCountryCode,
      locationLabel: location.resolved?.displayName ?? providerLocationLabel ??
        (catalogOnly ? getOverturePilotLocation(location)?.displayName : undefined) ?? (location.location || location.zipCode),
      radiusMiles: location.radiusMiles,
      radiusKm: location.radiusKm,
      categories: results,
      limitedCoverage,
      coverageNote,
      partialData: partialData || results.some((result) => result.error),
      rankedByOpportunity,
      sourceLicenses: usedOverture ? OVERTURE_LICENSES : undefined,
      analyzedAt: new Date().toISOString(),
    })
  } catch (error) {
    console.error('[market-gaps] analysis failed', error)
    return unavailable()
  }
}
