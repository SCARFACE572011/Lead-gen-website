import { NextRequest, NextResponse } from 'next/server'
import { searchLeads } from '@/lib/providers/leadDataProvider'
import {
  isOverturePilot,
  overtureCoverageFromSource,
} from '@/lib/providers/overturePilotCoverage'
import {
  isUsZip,
  resolveSearchLocation,
  LocationNotFoundError,
  effectiveRadiusMiles,
} from '@/lib/geocode'
import type { SearchParams, SearchResult, Lead } from '@/types/lead'
import { buildCacheKey, CACHE_TTL_MS } from '@/lib/leadsCache'
import { createSearchContinuation, hasSearchContinuation } from '@/lib/searchContinuation'
import {
  searchLimiterFree,
  searchLimiterPaid,
  pilotSearchLimiterFree,
  pilotSearchLimiterPaid,
  anonSearchLimiter,
  anonSearchBurstLimiter,
  checkRateLimit,
} from '@/lib/ratelimit'

import { getClientIp } from '@/lib/clientIp'
import { requireActiveUser, type RequireActiveUserResult } from '@/lib/requireActiveUser'
import { releaseLiveSearch, reserveRefundableLiveSearch, reserveLiveSearchLegacy } from '@/lib/searchUsage'
import { resolveProductAccess } from '@/lib/productAccess'

export const maxDuration = 60

function searchError(error: string, code: string, status: number, retryAfter?: number) {
  return NextResponse.json({ error, code, retryAfter }, {
    status,
    headers: retryAfter != null ? { 'Retry-After': String(retryAfter) } : undefined,
  })
}

function tooManyRequests(retryAfter: number) {
  return searchError('Too many requests. Give it a moment, then try again.', 'rate_limited', 429, retryAfter)
}

function searchUnavailable() {
  return searchError('Business data is temporarily unavailable. Try again in a moment.', 'search_unavailable', 503, 60)
}

function cacheAlternatives(leads: Lead[], filtered: Lead[]) {
  return !filtered.length && leads.length > 0 ? { leads: leads.slice(0, 12), total: leads.length } : undefined
}

// Cache key + TTL now live in src/lib/leadsCache.ts so every reader and writer of
// leads_cache (this route, /api/v1/search, market-gaps, and both crons) agrees on
// the key format and on how long a row lives. The ZIP key format is unchanged.

// Refinement filters applied to the cached POOL on BOTH cache hit and miss, so the
// pool stays filter-agnostic and refining never triggers a new billable fetch.
//
// EVERY narrowing filter the caller asked for must be applied HERE and nowhere
// else. Providers can also pre-filter minRating/hasWebsite/hasPhone at fetch time,
// but this route deliberately withholds those params from the provider call (see
// providerParams below) so the pool it caches is genuinely raw. Passing them
// through poisoned the shared pool: a "4.0+ stars" search wrote a 4.0+-only pool
// under the filter-agnostic key, and the next person to search that same
// zip/category/radius — say with the "No Website" preset — got a cache HIT over
// only the highest-rated businesses, the exact inverse of what they asked for.
function applyPoolFilters(leads: Lead[], params: SearchParams): Lead[] {
  let out = leads
  if (params.noWebsite === true) {
    out = out.filter((l) => !l.website && l.websiteStatus !== 'unknown')
  }
  if (params.websiteUnlisted === true) {
    out = out.filter((l) => !l.website && l.websiteStatus === 'unknown')
  }
  if (params.hasWebsite === true) {
    out = out.filter((l) => !!l.website)
  }
  if (params.hasPhone === true) {
    out = out.filter((l) => !!l.phone)
  }
  if (params.minReviews != null && params.minReviews > 0) {
    out = out.filter((l) => (l.reviewCount ?? 0) >= params.minReviews!)
  }
  if (params.minRating != null && params.minRating > 0) {
    out = out.filter((l) => l.rating != null && l.rating >= params.minRating!)
  }
  // Keyword narrowing for NORMAL categories. Providers apply this same
  // name/address/category "contains keyword" filter at fetch time, but the cache
  // key excludes the keyword for normal categories — so on a cache HIT the pool is
  // un-narrowed and we must reproduce the provider's keyword filter here, or a
  // keyword would be silently ignored on cached results. (Custom Keyword is
  // excluded: there the keyword is the query itself and lives in the cache key.)
  if (params.keyword && params.category !== 'Custom Keyword') {
    const kw = params.keyword.toLowerCase()
    out = out.filter(
      (l) =>
        l.businessName.toLowerCase().includes(kw) ||
        l.address.toLowerCase().includes(kw) ||
        l.category.toLowerCase().includes(kw)
    )
  }
  return out
}

export async function POST(request: NextRequest) {
  try {
    const parsed: unknown = await request.json().catch(() => null)
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return searchError('Enter a ZIP code or city to start.', 'invalid_location', 400)
    }
    const body = parsed as SearchParams & { includeAlternatives?: boolean }
    const pilot = isOverturePilot()
    const secret = process.env.SUPABASE_SERVICE_ROLE_KEY
    const addressText = (value: unknown) => typeof value === 'string' ? value.trim().slice(0, 160) : ''
    body.category = addressText(body.category)
    body.keyword = addressText(body.keyword) || undefined
    body.searchToken = addressText(body.searchToken) || undefined
    body.outreachOrder = pilot && body.outreachOrder === true
    body.offset = Number.isSafeInteger(body.offset) && body.offset! > 0 ? body.offset : 0
    body.pageSize = Number.isSafeInteger(body.pageSize) && body.pageSize! > 0
      ? Math.min(100, body.pageSize!) : undefined
    // NEVER trust a client-supplied resolved location: the cache key comes from
    // the location text, so spoofed coordinates could poison the shared pool.
    body.resolved = undefined

    // ── Location mode detection ───────────────────────────────────────────────
    // One location box, two modes: a 5-digit input with country US (or none) is
    // the existing US ZIP fast path; anything else is a worldwide free-text
    // search ("Berlin, Germany", "Dubai", a UK postcode, ...). A 5-digit input
    // with a non-US country selected (e.g. "10117" + Germany) is free text.
    const rawZip = addressText(body.zipCode)
    const rawLocation = addressText(body.location)
    const countryCode = addressText(body.countryCode).toUpperCase()
    body.countryCode = countryCode || undefined
    const usIntent = countryCode === '' || countryCode === 'US'
    const postalCode = (value: string) => pilot && /^\d{5}-\d{4}$/.test(value) ? value.slice(0, 5) : value
    const zipInput = [postalCode(rawZip), postalCode(rawLocation)].find(isUsZip) ?? ''

    if (usIntent && zipInput) {
      // ZIP fast path — normalize so cache keys and history match legacy rows
      body.zipCode = zipInput
      body.location = undefined
      body.radiusKm = undefined
    } else {
      const locationText = rawLocation || rawZip
      if (!locationText) {
        return searchError('Enter a ZIP code or a city.', 'invalid_location', 400)
      }
      if (usIntent && /^\d+$/.test(locationText)) {
        return searchError('Enter a valid 5-digit US ZIP code or a city.', 'invalid_location', 400)
      }
      body.location = locationText
      body.zipCode = ''
      // Clamp the international radius to the provider bias cap (50 km)
      if (typeof body.radiusKm === 'number' && Number.isFinite(body.radiusKm)) {
        body.radiusKm = Math.min(Math.max(body.radiusKm, 1), 50)
      } else {
        body.radiusKm = undefined
      }
    }
    if (typeof body.radiusMiles !== 'number' || !Number.isFinite(body.radiusMiles)) {
      body.radiusMiles =
        body.radiusKm != null ? Math.round(body.radiusKm * 0.621371 * 100) / 100 : 25
    }
    body.exactZip = pilot && Boolean(body.zipCode) && body.exactZip === true
    if (pilot) {
      body.radiusMiles = Math.min(100, Math.max(1, body.radiusMiles || 25))
      if (body.noWebsite === true || Number(body.minRating) > 0 || Number(body.minReviews) > 0) {
        return searchError('This area’s catalog doesn’t verify missing websites or include reviews. Clear those filters to continue.', 'unsupported_filters', 422)
      }
    }

    const isSupabaseConfigured =
      process.env.NEXT_PUBLIC_SUPABASE_URL &&
      process.env.NEXT_PUBLIC_SUPABASE_URL !== 'https://placeholder.supabase.co'
    let meteredSearch: {
      supabase: import('@supabase/supabase-js').SupabaseClient
      admin: import('@supabase/supabase-js').SupabaseClient
      userId: string
      /** Account whose shared allowance is charged (Agency owner for a seat). */
      subjectUserId: string
      plan: string
      role: string
    } | null = null
    let searchReceipt: string | undefined
    let anonymousAllowanceConsumed = false
    let continuationSubject: string | undefined
    let continuedSearch = false
    let lastOpenMapResults: (SearchResult & { fromCache: true }) | undefined

    // ── Cache check ───────────────────────────────────────────────────────────
    // Guarded by its own anonymous throttle. A cache HIT costs nothing at the
    // provider, but the cached pool IS the product: names, addresses, phones,
    // ratings. Cache keys are trivially enumerable (zip|category|radius) and the
    // leads_cache policy allows anon SELECT, so an unguarded hit path let a
    // logged-out client walk every warm key and drain the corpus without an
    // account, never reaching the limits further down. Cheap, so it runs first.
    if (isSupabaseConfigured && !pilot) {
      try {
        const { createClient } = await import('@/lib/supabase/server')
        const supabase = await createClient()

        // A cache HIT returns leads and never reaches the gate further down, so
        // the deactivated check has to happen HERE too. Without it a deactivated
        // account could still pull the product out of every warm cache key.
        const cacheAuth = await requireActiveUser(supabase)
        if (!cacheAuth.ok && cacheAuth.reason === 'deactivated') {
          return cacheAuth.response
        }

        if (!cacheAuth.ok) {
          const ip = getClientIp(request)
          try {
            const burst = await checkRateLimit(anonSearchBurstLimiter, ip)
            if (!burst.success) {
              return tooManyRequests(burst.retryAfter)
            }
            const daily = await checkRateLimit(anonSearchLimiter, ip)
            if (!daily.success) {
              return NextResponse.json(
                { error: 'Create a free account to keep searching', code: 'signup_required', signupRequired: true },
                { status: 401 }
              )
            }
            anonymousAllowanceConsumed = true
          } catch (err) {
            // Fail closed: an unmetered cache path is a scraping hole.
            console.warn('[search] anon cache-read limiter error, failing closed', err)
            return searchUnavailable()
          }
        }

        const cacheKey = buildCacheKey(body)

        const { data: cached } = await supabase
          .from('leads_cache')
          .select('leads, total, source, expires_at')
          .eq('cache_key', cacheKey)
          .gt('expires_at', new Date(Date.now() - CACHE_TTL_MS).toISOString())
          .maybeSingle()

        // An empty cached pool is treated as a MISS: empty results usually mean
        // a transient provider failure, and serving them for the full TTL would
        // pin "0 results" on a working search (self-heals old empty entries too).
        if (cached && ((cached.leads as Lead[])?.length ?? 0) > 0) {
          // The cache stores the raw, filter-agnostic pool. Apply the caller's
          // refinement filters here so refining a search is a cache HIT and never
          // re-bills the paid provider.
          const pool = (cached.leads as Lead[]) ?? []
          let leads = applyPoolFilters(pool, body)

          // Mark leads the current user already saved. This is a per-user
          // annotation, so it must be re-applied on every request rather than
          // baked into the shared cached pool. Reuses the session resolved above
          // rather than asking the auth server a second time.
          try {
            if (cacheAuth.ok) {
              const { user } = cacheAuth
              const { data: savedLeads } = await supabase
                .from('leads')
                .select('business_name, zip_code')
                .eq('user_id', user.id)
              if (savedLeads?.length) {
                const { markDuplicates } = await import('@/lib/deduplicateLeads')
                const savedForMark = savedLeads.map((l) => ({ businessName: l.business_name, zipCode: l.zip_code })) as Lead[]
                leads = markDuplicates(leads, savedForMark)
              }
            }
          } catch { /* non-fatal */ }

          const firstWithCoords = pool.find((l) => l.latitude != null && l.longitude != null)
          // Derive fetchedAt from expires_at - TTL. leads_cache has no fetched_at
          // column, so this is only correct while EVERY writer uses the shared
          // CACHE_TTL_MS — which they now do (the prefetch cron used to write 24h
          // here, making cron-warmed rows look 12 hours fresher than they were).
          const fetchedAt = cached.expires_at
            ? new Date(new Date(cached.expires_at as string).getTime() - CACHE_TTL_MS).toISOString()
            : new Date().toISOString()
          const cacheResponse = {
            leads,
            total: leads.length,
            alternatives: cacheAlternatives(pool, leads),
            fromCache: true as const,
            source: cached.source,
            coverage: overtureCoverageFromSource(cached.source),
            fetchedAt,
            center: firstWithCoords?.latitude != null && firstWithCoords.longitude != null
              ? { lat: firstWithCoords.latitude, lon: firstWithCoords.longitude }
              : undefined,
            // Cache rows don't store a normalized label; echo the searched text
            // so the results header can still say "42 leads in Berlin, Germany".
            locationLabel: body.location || undefined,
          }
          if (Date.parse(cached.expires_at) > Date.now()) return NextResponse.json(cacheResponse)

          // The last OpenStreetMap result can bridge a brief outage. Expired
          // commercial listing caches are ineligible for this extension.
          if (cached.source === 'osm' && (leads.length || cacheResponse.alternatives)) {
            lastOpenMapResults = { ...cacheResponse, stale: true, degraded: true }
          }
        }
      } catch {
        // Cache read failed — proceed to live fetch
      }
    }

    // ── Usage limit check (guards the billable path only) ─────────────────────
    // Cache HITs already returned above and never bill, so everything below only
    // gates the paid provider call. Limiter/DB errors here are NOT blanket-swallowed
    // (that was the old M1/M2 bug: a Redis outage disabled every cap and kept
    // billing). Instead we fail CLOSED where a miss would cost money and only fail
    // OPEN for paying customers over a pure infra blip.
    if (isSupabaseConfigured) {
      const { createClient } = await import('@/lib/supabase/server')
      let supabase: Awaited<ReturnType<typeof createClient>> | null = null
      let auth: RequireActiveUserResult | null = null
      try {
        supabase = await createClient()
        // One round trip covers the deactivated check AND the plan/role this
        // route already needed for its caps.
        auth = await requireActiveUser(supabase, {
          columns: ['plan', 'role', 'workspace_id'],
        })
      } catch {
        // Couldn't establish a session — treat as anonymous (strictest gate).
        supabase = null
        auth = null
      }

      // A deactivated account must NOT fall through to the anonymous branch:
      // that would hand it the logged-out daily allowance of billable searches.
      // It is a hard 403. Genuinely logged-out callers are unaffected.
      if (auth && !auth.ok && auth.reason === 'deactivated') {
        return auth.response
      }

      if (!auth?.ok || !supabase) {
        // ── Anonymous caller: value-first signup gate + cost/abuse protection ──
        // Without this a logged-out client could hit the paid provider with NO
        // limit at all. FAIL CLOSED: if the limiter itself errors (e.g. an Upstash
        // outage) we DENY rather than fall through to the billable path — reopening
        // that hole is exactly what this fix prevents.
        const ip = getClientIp(request)
        continuationSubject = `ip:${ip}`
        continuedSearch = Boolean(pilot && secret && hasSearchContinuation(body, continuationSubject, secret))
        if (pilot && body.offset && !continuedSearch) {
          return searchError('This search session expired. Rerun the search to continue.', 'search_session_expired', 409)
        }
        try {
          if (!anonymousAllowanceConsumed) {
            // The pre-cache gate may already have charged this anonymous
            // request. A cache miss must not consume the allowance twice.
            // Burst guard first — blocks rapid-fire scraping within the daily allowance.
            const burst = await checkRateLimit(anonSearchBurstLimiter, ip)
            if (!burst.success) {
              return tooManyRequests(burst.retryAfter)
            }
            // Daily allowance — once spent, prompt account creation (conversion win).
            if (!continuedSearch && !(await checkRateLimit(anonSearchLimiter, ip)).success) {
              return NextResponse.json(
                { error: 'Create a free account to keep searching', code: 'signup_required', signupRequired: true },
                { status: 401 }
              )
            }
          }
        } catch (err) {
          console.warn('[search] anon rate limiter error — failing closed', err)
          return searchUnavailable()
        }
      } else {
        // ── Logged-in caller: per-plan caps ───────────────────────────────────
        const { user } = auth
        const serviceRoleKey = secret
        if (!serviceRoleKey || !process.env.NEXT_PUBLIC_SUPABASE_URL) {
          return searchUnavailable()
        }
        const { createClient: createAdminClient } = await import('@supabase/supabase-js')
        const admin = createAdminClient(process.env.NEXT_PUBLIC_SUPABASE_URL, serviceRoleKey, {
          auth: { autoRefreshToken: false, persistSession: false },
        })
        const access = await resolveProductAccess(admin, user.id, auth.profile)
        if (!access) {
          return searchUnavailable()
        }
        const plan = access.plan
        const role = access.role
        const isPaidOrAdmin = role === 'admin' || plan !== 'free'
        continuationSubject = `user:${user.id}:${access.quotaSubjectUserId}`
        continuedSearch = pilot && hasSearchContinuation(body, continuationSubject, serviceRoleKey)
        if (pilot && body.offset && !continuedSearch) {
          return searchError('This search session expired. Rerun the search to continue.', 'search_session_expired', 409)
        }
        meteredSearch = {
          supabase,
          admin,
          userId: user.id,
          subjectUserId: access.quotaSubjectUserId,
          plan,
          role,
        }

        // Rate limit: 15 req/min (free) or 60 req/min (paid/admin). On a limiter
        // OUTAGE fail CLOSED for free users (protect margin) but fail OPEN for
        // paid/admin (never block a paying customer over an infra blip) — just warn.
        const limiter = pilot
          ? (isPaidOrAdmin ? pilotSearchLimiterPaid : pilotSearchLimiterFree)
          : (isPaidOrAdmin ? searchLimiterPaid : searchLimiterFree)
        try {
          const { success: rlOk, retryAfter } = await checkRateLimit(limiter, user.id)
          if (!rlOk) {
            return tooManyRequests(retryAfter)
          }
        } catch (err) {
          if (!isPaidOrAdmin) {
            console.warn('[search] rate limiter error — failing closed for free user', err)
            return searchUnavailable()
          }
          console.warn('[search] rate limiter error — failing open for paid/admin', err)
        }

      }
    }

    // ── Geocode the location ONCE, server-side ────────────────────────────────
    // Validates the input with a friendly error BEFORE any billable provider
    // call, and hands the resolved coordinates to every provider so fallback
    // chains don't re-geocode. Geocoder outages fall through: providers resolve
    // on their own (preserving the old behavior for transient failures).
    try {
      body.resolved = await resolveSearchLocation(body)
    } catch (err) {
      if (err instanceof LocationNotFoundError || (err as Error)?.name === 'LocationNotFoundError') {
        const searched = body.location || body.zipCode
        return searchError(`We couldn't locate "${searched}". Check the country or try a nearby city.`, 'invalid_location', 422)
      }
      console.warn('[search] location resolution failed', err)
      if (pilot) return searchUnavailable()
      body.resolved = undefined
    }

    // Atomically reserve allowance only after the location has validated and
    // immediately before the provider path. Cache hits returned much earlier,
    // so opening/refining cached data never consumes a search.
    if (meteredSearch && !continuedSearch) {
      // One shape for both the new RPC and the legacy fallback, so the client
      // sees an identical payload whichever meter answered.
      const allowanceReached = (
        daily: boolean,
        limit: number | null | undefined,
        plan: string
      ) =>
        NextResponse.json(
          {
            error: daily
              ? `You've hit today's ${limit ?? ''}-search fair-use limit. It resets tomorrow; cached results and filter changes still work.`
              : `You’ve used your live-search allowance${limit == null ? '' : ` of ${limit.toLocaleString()}`}. Cached results and filter changes stay free.`,
            code: 'allowance_exhausted',
            fairUse: daily,
            limitReached: !daily,
            limit,
            plan,
          },
          { status: 429 }
        )

      const reservation = await reserveRefundableLiveSearch(
        meteredSearch.supabase,
        meteredSearch.admin,
        meteredSearch.userId
      )
      if (reservation.status === 'reserved') {
        if (!reservation.reservation.allowed) {
          const daily = reservation.reservation.reason === 'daily'
          const limit = daily
            ? reservation.reservation.dailyLimit
            : reservation.reservation.monthlyLimit
          return allowanceReached(
            daily,
            limit,
            reservation.reservation.plan ?? meteredSearch.plan
          )
        }
        searchReceipt = reservation.reservation.receiptId
      } else if (reservation.status === 'error') {
        // Metering EXISTS but failed. Proceeding would risk unmetered spend on
        // the paid provider, so this stays a hard stop.
        console.error('[search] live-search reservation failed, refusing provider call', reservation.message)
        return searchUnavailable()
      } else {
        // The metering RPC ships in a migration that is applied by hand, so a
        // deploy can reach production before the database has it. Refusing here
        // would break every signed-in cache-miss search while anonymous search
        // kept working, i.e. the product would look broken only to customers.
        // Fall back to the counting path this route used before the RPC
        // existed. It still enforces the Free plan's monthly limit,
        // paid plans keep the 150-a-day fair-use ceiling.
        console.warn('[search] reserve_live_search is unavailable, using the legacy bounded allowance')
        const legacy = await reserveLiveSearchLegacy(
          meteredSearch.admin,
          meteredSearch.subjectUserId,
          meteredSearch.plan,
          meteredSearch.role
        )
        if (!legacy.allowed) {
          return allowanceReached(legacy.reason === 'daily', legacy.limit, meteredSearch.plan)
        }
      }
    }

    // ── Live fetch (the billable provider call) ───────────────────────────────
    // Send the provider the POOL-defining params only. minRating / hasWebsite /
    // hasPhone are pure post-filters in every provider (they do not change the
    // upstream query or its cost), so withholding them costs nothing and keeps the
    // pool we are about to cache raw and reusable. They are applied to the response
    // by applyPoolFilters below, exactly as they already are on a cache HIT — so
    // the caller sees the same leads either way.
    const providerParams: SearchParams = pilot ? body : {
      ...body,
      keyword: body.category === 'Custom Keyword' ? body.keyword : undefined,
      minRating: undefined,
      hasWebsite: undefined,
      hasPhone: undefined,
    }
    const restoreAllowance = async () => {
      if (meteredSearch && searchReceipt) {
        try {
          await releaseLiveSearch(meteredSearch.admin, searchReceipt)
        } catch (error) {
          console.error('[search] could not restore provider-failed search allowance', searchReceipt, error)
        }
      }
    }
    const providerUnavailable = async () => {
      await restoreAllowance()
      if (lastOpenMapResults) return NextResponse.json(lastOpenMapResults)
      return searchUnavailable()
    }
    let results: SearchResult
    try {
      results = await searchLeads(providerParams)
    } catch (error) {
      console.error('[search] business data provider failed', error)
      return providerUnavailable()
    }

    // Snapshot the raw provider pool BEFORE refinement filters or per-user marks.
    // This is what gets cached — shared and filter-agnostic — so later refines are
    // cache HITs. applyPoolFilters + markDuplicates below return NEW arrays, so this
    // reference keeps pointing at the full, unfiltered pool.
    const poolLeads = results.leads
    const poolSource = results.source ?? 'osm'
    const incompleteArea = pilot && results.coverage === 'limited'
    if (results.degraded && poolLeads.length === 0 && !incompleteArea) {
      return providerUnavailable()
    }

    if (!pilot) {
      // Legacy providers return reusable pools. The local catalog applies
      // refinements to its complete inventory before taking any page.
      results.leads = applyPoolFilters(poolLeads, body)
      results.total = results.leads.length
      results.alternatives = cacheAlternatives(poolLeads, results.leads)
    } else if ((body.includeAlternatives !== false || (incompleteArea && results.degraded)) && results.total === 0 && !body.offset &&
      (body.category || body.keyword || body.hasPhone || body.hasWebsite || body.websiteUnlisted || body.exactZip)) {
      // Preserve the default alternatives for existing callers and recover
      // available listings if only part of the source could be read. The search
      // form lets the user pick a broader query after a completed search.
      try {
        const narrow = Boolean(body.category || body.keyword || body.hasPhone || body.hasWebsite || body.websiteUnlisted)
        const exactZip = narrow && body.exactZip
        const nearby = await searchLeads({
          ...body,
          exactZip,
          category: '',
          keyword: undefined,
          hasPhone: undefined,
          hasWebsite: undefined,
          websiteUnlisted: undefined,
          pageSize: 12,
        })
        if (!nearby.degraded && nearby.leads.length > 0) {
          results.alternatives = { leads: nearby.leads, total: nearby.total }
          if (body.exactZip && !exactZip) results.coverageNote = nearby.coverageNote
        }
      } catch (error) {
        console.warn('[search] nearby catalog suggestions unavailable', error)
      }
    }

    if (results.degraded && poolLeads.length === 0) {
      if (!results.alternatives?.leads.length) return providerUnavailable()
      await restoreAllowance()
    }

    // Mark leads already saved by this user
    try {
      if (isSupabaseConfigured) {
        const { createClient } = await import('@/lib/supabase/server')
        const supabase = await createClient()
        const { data: { user } } = await supabase.auth.getUser()
        if (user) {
          const { data: savedLeads } = await supabase
            .from('leads')
            .select('business_name, zip_code')
            .eq('user_id', user.id)
          if (savedLeads?.length) {
            const { markDuplicates } = await import('@/lib/deduplicateLeads')
            const savedForMark = savedLeads.map(l => ({ businessName: l.business_name, zipCode: l.zip_code })) as import('@/types/lead').Lead[]
            results.leads = markDuplicates(results.leads, savedForMark)
          }
        }
      }
    } catch { /* non-fatal */ }

    // ── Cache write + analytics (non-fatal) ───────────────────────────────────
    if (isSupabaseConfigured && !continuedSearch && !body.offset) {
      try {
        const { createClient } = await import('@/lib/supabase/server')
        const supabase = await createClient()
        const cacheKey = buildCacheKey(body)

        // Service-role admin client for ALL counter/cache WRITES. leads_cache,
        // search_history and usage_limits are locked to service-role-write under
        // RLS, so a session-client write is silently denied — the cache would never
        // warm and usage counts would never move. Read paths (auth.getUser, the
        // caller's own-row selects) still use the session client.
        const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY
        let admin: import('@supabase/supabase-js').SupabaseClient | null = null
        if (serviceRoleKey && process.env.NEXT_PUBLIC_SUPABASE_URL) {
          const { createClient: createAdminClient } = await import('@supabase/supabase-js')
          admin = createAdminClient(process.env.NEXT_PUBLIC_SUPABASE_URL, serviceRoleKey, {
            auth: { autoRefreshToken: false, persistSession: false },
          })
        }

        // Shared cache rows cannot retain the degraded flag. Serve usable fallback
        // results now and retry the providers on the next uncached request.
        if (!pilot && admin && poolLeads.length > 0 && !results.degraded) {
          await admin.from('leads_cache').upsert({
            cache_key: cacheKey,
            // Cache the RAW pool (pre-filter, pre-mark) so refining stays a cache hit
            leads: poolLeads,
            total: poolLeads.length,
            source: poolSource,
            expires_at: new Date(Date.now() + CACHE_TTL_MS).toISOString(),
          })
        }

        // Log search history + increment usage. These are counter tables locked to
        // service-role writes, so the WRITES go through the admin client (a session
        // write is silently denied post-lockdown, which would break counting).
        const {
          data: { user },
        } = await supabase.auth.getUser()

        if (user && admin && (!results.degraded || poolLeads.length > 0)) {
          await admin.from('search_history').insert({
            user_id: user.id,
            // ZIP searches store the ZIP as always; international searches store
            // the location display text in the same (text) column, so history
            // and its Rerun links keep working without a schema change.
            zip_code: body.location || body.zipCode,
            // Integer column, always miles (10 km ≈ 6 mi) — the search page
            // converts back to the nearest km option on rerun.
            radius: Math.max(1, Math.round(effectiveRadiusMiles(body))),
            category: body.category || '',
            keyword: body.keyword || '',
            ...(pilot && body.exactZip === true && body.zipCode ? { exact_zip: true } : {}),
            result_count: results.total,
          })

          // The allowance was already incremented atomically immediately
          // before the provider call. Search history is display-only and can be
          // cleared without changing billing usage.
        }
      } catch {
        // Non-fatal — search result still returned
      }
    }

    const searchToken = pilot && secret && continuationSubject && !results.degraded
      ? continuedSearch ? body.searchToken : createSearchContinuation(body, continuationSubject, secret)
      : undefined
    return NextResponse.json({
      ...results,
      searchToken,
      source: results.source,
      fetchedAt: new Date().toISOString(),
      locationLabel: results.locationLabel ?? body.resolved?.displayName ?? body.location ?? undefined,
    })
  } catch (error) {
    console.error('Lead search error:', error)
    return searchUnavailable()
  }
}
