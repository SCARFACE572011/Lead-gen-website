'use client'

import { useState, useCallback, useEffect, useEffectEvent, useMemo, useRef, Suspense } from 'react'
import Link from 'next/link'
import { usePathname, useSearchParams } from 'next/navigation'
import {
  LayoutGrid,
  List,
  Map as MapIcon,
  Download,
  CheckSquare,
  X,
  ChevronDown,
  SearchX,
  Loader2,
  Bell,
  Bookmark,
  Activity,
  SlidersHorizontal,
  TrendingUp,
} from 'lucide-react'
import { cn } from '@/lib/utils'
import { track, bucketResultCount, recordFirstLeadSearch, recordFirstNonemptyLeadSearch, recordFirstVerifiedLeadSave } from '@/lib/analytics'
import { Lead, SearchParams, SearchHistory, SearchResult } from '@/types/lead'
import { exportToHubSpot, exportToSalesforce } from '@/lib/export'
import {
  exportReturnedLeadsCsv,
  LeadBulkActionError,
  saveReturnedLeads,
} from '@/lib/leadBulkActions'
import { getLeadEntitlements } from '@/lib/leadEntitlements'
import { isOverturePilotUi, OVERTURE_ATTRIBUTION_URL, OVERTURE_LICENSE_URL, OVERTURE_LIMITED_COVERAGE, overtureCoverageFromSource } from '@/lib/providers/overturePilotCoverage'
import { getWebsiteCheck, hasFreshWebsiteCheck, requestWebsiteCheckOutcome, shortlistWebsiteProspects, websiteCheckHostname, websiteOpportunityFindings, WEBSITE_PROSPECT_LIMIT, type WebsiteCheckResult } from '@/lib/leadOpportunity'
import { compareDirectoryOutreachPriority, rankOutreachOpportunities } from '@/lib/outreachOpportunity'
import { tradeSearchSuggestions } from '@/lib/tradeSearch'
import { mergeLeadEmail, type LeadEmail, type LeadEmailFound } from '@/lib/leadEmail'
import { SearchFilters } from '@/components/leads/SearchFilters'
import { SearchCoverage } from '@/components/leads/SearchCoverage'
import { LeadCard } from '@/components/leads/LeadCard'
import { LeadTable } from '@/components/leads/LeadTable'
import { WebsiteProspectList } from '@/components/leads/WebsiteProspectList'
import { LeadsMapWrapper } from '@/components/leads/LeadsMapWrapper'
import { SaveSearchModal } from '@/components/SaveSearchModal'
import type { SavedSearch } from '@/types/saved-search'
import { PLAN_POLICY } from '@/lib/planPolicy'
import { createClient, isSupabaseConfigured } from '@/lib/supabase/client'
import { countryName } from '@/lib/countries'

type ViewMode = 'card' | 'table' | 'map'
type ResultMode = 'all' | 'prospects'
type SortOption = 'outreach' | 'score_desc' | 'score_asc' | 'rating_desc' | 'name_asc'

const SORT_LABELS: Record<SortOption, string> = {
  outreach: 'Outreach priority',
  score_desc: 'Best match',
  score_asc: 'Lowest opportunity score',
  rating_desc: 'Rating: High to Low',
  name_asc: 'Name: A to Z',
}

const SAVED_IDS_KEY = 'leadzip_saved'
const HISTORY_KEY = 'leadzip_search_history'
const PILOT_PAGE_SIZE = 50
const WEBSITE_CHECK_BATCH_SIZE = 5
const WEBSITE_CACHE_BATCH_SIZE = 50
const WEBSITE_CACHE_WAIT_MS = 1500
const pilot = isOverturePilotUi()

type SearchResponse = SearchResult & { fetchedAt?: string; fromCache?: boolean }
type WebsiteCacheResponse = { checks: Array<{ website: string; result: WebsiteCheckResult }> }
type SearchProblem = { code?: string; message: string }
type SearchAttempt =
  | { mode: 'single'; params: SearchParams; offset?: number; checkWebsites?: boolean }
  | { mode: 'bulk'; baseParams: Omit<SearchParams, 'zipCode'>; zips: string[] }

function uncheckedWebsiteUrls(leads: Lead[], lookedUp: ReadonlySet<string>) {
  const websites = new Set(leads.map((lead) => lead.website).filter((website) => websiteCheckHostname(website)))
  return [...websites].filter((website) => !lookedUp.has(website))
}

const PROBLEM_TITLES: Record<string, string> = {
  invalid_location: 'Check the search location',
  outside_coverage: 'This location is outside current coverage',
  rate_limited: 'Search will be available shortly',
  allowance_exhausted: 'Search allowance used',
  search_unavailable: 'Search is temporarily unavailable',
  signup_required: 'Sign in to search',
  unsupported_filters: 'These filters are unavailable here',
  search_session_expired: 'This search session expired',
}

function searchLabel(params: SearchParams) {
  const radius = params.exactZip && params.zipCode ? 'ZIP code only' : params.radiusKm == null ? `${params.radiusMiles} miles` : `${params.radiusKm} km`
  const country = params.countryCode && params.countryCode !== 'US' ? countryName(params.countryCode) : undefined
  return [params.location || params.zipCode, country, params.category || 'All business types', radius].filter(Boolean).join(' · ')
}

// Radius options offered in international (km) mode. Reruns from history store
// miles (integer column), so we snap the converted value back onto an option.
const KM_OPTIONS = pilot ? [1, 2, 5, 10, 25, 50] : [1, 5, 10, 25, 50]
function snapKm(km: number): number {
  return KM_OPTIONS.reduce(
    (best, opt) => (Math.abs(opt - km) < Math.abs(best - km) ? opt : best),
    KM_OPTIONS[0]
  )
}
const ZIP_RE = /^\d{5}(-\d{4})?$/

function haversineDistanceMiles(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 3958.8
  const dLat = ((lat2 - lat1) * Math.PI) / 180
  const dLon = ((lon2 - lon1) * Math.PI) / 180
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) ** 2
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))
}

function computeCompetitorDensity(leads: Lead[]): Lead[] {
  return leads.map((lead) => {
    if (lead.latitude == null || lead.longitude == null) return lead
    const count = leads.filter(
      (other) =>
        other.id !== lead.id &&
        other.category === lead.category &&
        other.latitude != null &&
        other.longitude != null &&
        haversineDistanceMiles(lead.latitude!, lead.longitude!, other.latitude!, other.longitude!) <= 1
    ).length
    return { ...lead, nearbyCompetitorCount: count }
  })
}

function formatAge(iso: string): string {
  const secs = Math.floor((Date.now() - new Date(iso).getTime()) / 1000)
  if (!Number.isFinite(secs)) return 'earlier'
  if (secs < 60) return 'just now'
  const mins = Math.floor(secs / 60)
  if (mins < 60) return `${mins}m ago`
  const hrs = Math.floor(mins / 60)
  if (hrs < 24) return `${hrs}h ago`
  return `${Math.floor(hrs / 24)}d ago`
}

// Map raw provider ids to friendly names for the "real, not scraped" freshness badge
function sourceLabel(source: string | null): string {
  switch (source) {
    case 'google_places':
      return 'Google'
    case 'yelp':
      return 'Yelp'
    case 'osm':
      return 'OpenStreetMap'
    case 'foursquare':
      return 'Foursquare'
    case 'here':
      return 'HERE'
    case 'tomtom':
      return 'TomTom'
    case 'overture_places':
    case 'overture_places_limited':
      return 'Overture Maps Places'
    case 'demo':
      return 'demo data'
    default:
      return 'live data'
  }
}

function SkeletonCard() {
  return (
    <div className="flex flex-col gap-3 rounded-2xl border border-sand bg-card p-4 shadow-card">
      <div className="flex items-start justify-between gap-2">
        <div className="flex-1 space-y-2">
          <div className="h-4 w-3/4 motion-safe:animate-pulse rounded bg-sand" />
          <div className="h-3 w-1/3 motion-safe:animate-pulse rounded-full bg-paper-2" />
        </div>
        <div className="h-6 w-16 motion-safe:animate-pulse rounded-full bg-paper-2" />
      </div>
      <div className="h-3 w-1/2 motion-safe:animate-pulse rounded bg-paper-2" />
      <div className="h-3 w-2/3 motion-safe:animate-pulse rounded bg-paper-2" />
      <div className="h-3 w-1/3 motion-safe:animate-pulse rounded bg-paper-2" />
      <div className="h-3 w-1/4 motion-safe:animate-pulse rounded bg-signal-50" />
      <div className="mt-1 flex gap-2 border-t border-sand pt-3">
        <div className="h-7 w-16 motion-safe:animate-pulse rounded-full bg-paper-2" />
        <div className="h-7 w-16 motion-safe:animate-pulse rounded-full bg-paper-2" />
      </div>
    </div>
  )
}

function EmptyState({
  coverage,
  action,
}: {
  coverage?: 'covered' | 'limited' | 'outside'
  action?: React.ReactNode
}) {
  return (
    <div className="flex flex-col items-center gap-4 rounded-2xl border border-sand bg-card px-5 py-12 text-center">
      <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-paper-2">
        <SearchX className="h-6 w-6 text-stone" aria-hidden="true" />
      </div>
      <div>
        <h2 className="font-display text-base font-semibold text-ink">
          Try a broader search
        </h2>
        <p className="mt-1 max-w-md text-sm text-stone">
          {coverage === 'limited'
            ? 'The available data covers part of your search area. Try all business types or search for a nearby postal code or city.'
            : 'No listings match this search. Try a nearby city, a different radius, or all business types.'}
        </p>
      </div>
      {action}
    </div>
  )
}

function SearchPageInner() {
  const routeParams = useSearchParams()
  const pathname = usePathname()
  const resultMode: ResultMode = routeParams.get('view') === 'prospects' ? 'prospects' : 'all'
  // A different results view changes presentation only. Keep it out of the
  // search identity so switching views never runs the metered search again.
  const urlSearch = useMemo(() => {
    const params = new URLSearchParams(routeParams.toString())
    params.delete('view')
    return params.toString()
  }, [routeParams])
  const searchParams = useMemo(() => new URLSearchParams(urlSearch), [urlSearch])
  const queuedLocation = Boolean(searchParams.get('zip')?.trim() || searchParams.get('location')?.trim() || searchParams.get('postalCode')?.trim())

  const [searchLeads, setLeads] = useState<Lead[]>([])
  const [foundEmails, setFoundEmails] = useState(() => new Map<string, LeadEmail & Pick<Lead, 'website'>>())
  const [websiteChecks, setWebsiteChecks] = useState(() => new Map<string, WebsiteCheckResult>())
  const allLeads = useMemo(() => searchLeads.map((lead) => {
    const found = foundEmails.get(lead.id)
    const withEmail = found && found.website === lead.website ? mergeLeadEmail(lead, found) : lead
    const check = lead.website ? websiteChecks.get(lead.website) : undefined
    return check ? {
      ...withEmail,
      digitalHealthScore: check.score,
      digitalHealthDetails: check.details,
      opportunityEvidence: check.opportunityEvidence ?? withEmail.opportunityEvidence,
    } : withEmail
  }), [searchLeads, foundEmails, websiteChecks])
  const { rankedLeads, outreachByLeadId } = useMemo(() => {
    const ranked = rankOutreachOpportunities(allLeads)
    return {
      rankedLeads: ranked.map(({ lead }) => lead),
      outreachByLeadId: new Map(ranked.map(({ lead, opportunity }, index) => [
        lead.id, { ...opportunity, rank: index + 1 },
      ])),
    }
  }, [allLeads])
  const prospects = useMemo(() => shortlistWebsiteProspects(allLeads).map((lead) =>
    lead.emailConfidence === 'verified' ? lead : { ...lead, email: undefined, emailConfidence: undefined }
  ), [allLeads])
  const leads = resultMode === 'prospects' ? prospects : allLeads
  const [mapCenter, setMapCenter] = useState<{ lat: number; lon: number } | null>(null)
  const [isLoading, setIsLoading] = useState(false)
  const [hasSearched, setHasSearched] = useState(false)
  const [searchProblem, setSearchProblem] = useState<SearchProblem | null>(null)
  const [lastAttempt, setLastAttempt] = useState<SearchAttempt | null>(null)
  const searchInFlight = useRef(false)
  const searchToken = useRef<string | undefined>(undefined)
  const lastSearchRequestUrl = useRef<string | undefined>(undefined)
  const [nextOffset, setNextOffset] = useState<number | undefined>(undefined)
  const [isLoadingMore, setIsLoadingMore] = useState(false)
  const [alternativeTotal, setAlternativeTotal] = useState<number | undefined>(undefined)
  const [filtersOpen, setFiltersOpen] = useState(!queuedLocation)
  const editingDuringSearch = useRef(false)
  const [formOverride, setFormOverride] = useState<{ url: string; params: SearchParams }>()
  const resultsHeading = useRef<HTMLHeadingElement>(null)
  const [viewMode, setViewMode] = useState<ViewMode>('card')
  const [sortOption, setSortOption] = useState<SortOption>('outreach')
  const [savedLeadIds, setSavedLeadIds] = useState<Set<string>>(new Set())
  const savedIdsStorageKey = useRef<string | null>(null)
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set())
  const [selectionMode, setSelectionMode] = useState(resultMode)
  const [totalFound, setTotalFound] = useState(0)

  const [searchMode, setSearchMode] = useState<'single' | 'bulk'>('single')
  const [bulkProgress, setBulkProgress] = useState<{ done: number; total: number } | null>(null)
  const [noResultZips, setNoResultZips] = useState<string[]>([])
  const [failedBulkZips, setFailedBulkZips] = useState<string[]>([])
  const [userPlan, setUserPlan] = useState<'free' | 'pro' | 'agency'>('free')
  const [searchedZipCount, setSearchedZipCount] = useState(0)
  const [lastSearchParams, setLastSearchParams] = useState<SearchParams | null>(null)
  const [saveModalOpen, setSaveModalOpen] = useState(false)
  const [savedSearchCount, setSavedSearchCount] = useState(0)
  // Only the setter is used: the list itself is never rendered here, it is
  // kept so the saved-search count and modal stay in sync after a save.
  const [, setSavedSearches] = useState<SavedSearch[]>([])
  const [healthCheckProgress, setHealthCheckProgress] = useState<{ done: number; total: number } | null>(null)
  const healthCheckAbortRef = useRef(false)
  const healthCheckScopeRef = useRef(0)
  const autoCheckScope = useRef<number | undefined>(undefined)
  const healthCheckRunning = useRef(false)
  const [attemptedWebsiteHosts, setAttemptedWebsiteHosts] = useState(() => new Set<string>())
  const [lookedUpWebsites, setLookedUpWebsites] = useState(() => new Set<string>())
  const [websiteCacheFailed, setWebsiteCacheFailed] = useState(false)
  const [websiteCheckNotice, setWebsiteCheckNotice] = useState<string>()
  const [websiteCheckLimitReached, setWebsiteCheckLimitReached] = useState(false)
  const [dataSource, setDataSource] = useState<string | null>(null)
  const [degraded, setDegraded] = useState(false)
  const [stale, setStale] = useState(false)
  const [coverageNote, setCoverageNote] = useState<string>()
  const pilotCoverage = overtureCoverageFromSource(dataSource)
  const [sourceBannerDismissed, setSourceBannerDismissed] = useState(false)
  const [fetchedAt, setFetchedAt] = useState<string | null>(null)
  const [fromCache, setFromCache] = useState(false)
  const [locationLabel, setLocationLabel] = useState<string | null>(null)
  const [bulkSaveProgress, setBulkSaveProgress] = useState<{ completed: number; total: number; saved: number } | null>(null)
  const [exporting, setExporting] = useState(false)
  const [actionNotice, setActionNotice] = useState<{ tone: 'success' | 'warning' | 'error'; message: string } | null>(null)

  if (selectionMode !== resultMode) {
    setSelectionMode(resultMode)
    setSelectedIds(new Set())
  }

  useEffect(() => {
    if (resultMode === 'all') {
      healthCheckAbortRef.current = true
      autoCheckScope.current = undefined
    }
  }, [resultMode])

  // The browser cache is only a convenience for badges, scoped to this account.
  useEffect(() => {
    let active = true
    async function loadSavedIds() {
      try {
        let key = SAVED_IDS_KEY
        if (isSupabaseConfigured()) {
          const { data: { user } } = await createClient().auth.getUser()
          if (!user) return
          key = `${SAVED_IDS_KEY}:${user.id}`
        }
        if (!active) return
        const ids: unknown = JSON.parse(localStorage.getItem(key) ?? '[]')
        savedIdsStorageKey.current = key
        if (Array.isArray(ids)) {
          setSavedLeadIds((previous) => new Set([...ids.filter((id) => typeof id === 'string'), ...previous]))
        }
      } catch {
        // The server still owns all saves even when persistent storage is unavailable.
      }
    }
    void loadSavedIds()
    return () => { active = false }
  }, [])

  useEffect(() => {
    const key = savedIdsStorageKey.current
    if (!key) return
    try {
      localStorage.setItem(key, JSON.stringify([...savedLeadIds]))
    } catch {
      // Storage may be blocked or out of space.
    }
  }, [savedLeadIds])

  useEffect(() => {
    fetch('/api/usage', { cache: 'no-store' })
      .then((response) => response.ok ? response.json() : null)
      .then((data) => {
        if (data?.plan === 'pro' || data?.plan === 'agency') setUserPlan(data.plan)
      })
      .catch(() => {})
  }, [])

  useEffect(() => {
    fetch('/api/saved-searches')
      .then((r) => r.ok ? r.json() : { searches: [] })
      .then((data: { searches: SavedSearch[] }) => {
        setSavedSearches(data.searches)
        setSavedSearchCount(data.searches.length)
      })
      .catch(() => {})
  }, [])

  // History and saved searches can store non-US inputs in the original zip field.
  const initialValues = useMemo<Partial<SearchParams>>(() => {
    const locationText = searchParams.get('location')?.trim() || searchParams.get('postalCode')?.trim() || searchParams.get('zip')?.trim() || ''
    const miles = Number(searchParams.get('radius'))
    const kilometers = Number(searchParams.get('radiusKm'))
    const radiusParam = Number.isFinite(miles) && miles > 0 ? miles : undefined
    const radiusKmParam = Number.isFinite(kilometers) && kilometers > 0 ? kilometers : undefined
    const rawCountry = (searchParams.get('country') || searchParams.get('countryCode') || '').trim().toUpperCase()
    const countryParam = rawCountry === 'UK' ? 'GB' : /^[A-Z]{2}$/.test(rawCountry) ? rawCountry : undefined
    const exactZip = searchParams.get('exactZip')
    const category = searchParams.get('category') ?? ''
    const keyword = searchParams.get('keyword') ?? undefined
    const hasWebsite = searchParams.get('hasWebsite') === 'true' || undefined
    const noWebsite = searchParams.get('noWebsite') === 'true'
    const filters = {
      category,
      keyword,
      hasWebsite,
      noWebsite: !pilot && !hasWebsite && noWebsite || undefined,
      websiteUnlisted: pilot && !hasWebsite && (noWebsite || searchParams.get('websiteUnlisted') === 'true') || undefined,
      hasPhone: searchParams.get('hasPhone') === 'true' || undefined,
      excludeSaved: searchParams.get('excludeSaved') === 'true' || undefined,
      minRating: !pilot ? Number(searchParams.get('minRating')) || undefined : undefined,
      minReviews: !pilot ? Number(searchParams.get('minReviews')) || undefined : undefined,
    }

    const isUSZip = ZIP_RE.test(locationText) && (!countryParam || countryParam === 'US')
    if (locationText && !isUSZip) {
      // History stores miles; snap back to the closest km option (10 km <-> 6 mi)
      const radiusKm = radiusKmParam ?? (radiusParam == null ? (pilot ? 2 : 10) : snapKm(radiusParam * 1.60934))
      return {
        zipCode: '',
        location: locationText,
        countryCode: countryParam,
        radiusKm,
        radiusMiles: Math.round(radiusKm * 0.621371 * 100) / 100,
        ...filters,
      }
    }
    return {
      zipCode: isUSZip ? locationText.slice(0, 5) : '',
      countryCode: countryParam,
      radiusMiles: radiusParam ?? 25,
      exactZip: pilot && isUSZip ? exactZip === 'true' || (exactZip == null && radiusParam == null) : undefined,
      ...filters,
    }
  }, [searchParams])

  const loadRecentWebsiteChecks = useCallback(async (websites: string[], signal: AbortSignal) => {
    for (let offset = 0; offset < websites.length; offset += WEBSITE_CACHE_BATCH_SIZE) {
      const batch = websites.slice(offset, offset + WEBSITE_CACHE_BATCH_SIZE)
      const requested = new Set(batch)
      const response = await fetch('/api/leads/enrich/health/cache', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ websites: batch }),
        signal,
      })
      if (!response.ok) throw new Error('Could not load saved website checks.')
      const { checks } = await response.json() as WebsiteCacheResponse
      if (!Array.isArray(checks)) throw new Error('Invalid saved checks response.')
      signal.throwIfAborted()
      setWebsiteChecks((previous) => {
        const next = new Map(previous)
        for (const check of checks) {
          const evidence = check?.result?.opportunityEvidence
          if (!evidence || !requested.has(check.website)) continue
          const { website, result } = check
          const existing = next.get(website)?.opportunityEvidence
          if (!existing || existing.checkedAt < evidence.checkedAt) next.set(website, result)
        }
        return next
      })
      setLookedUpWebsites((previous) => new Set([...previous, ...batch]))
    }
  }, [])

  // Include known findings in the first displayed order. A slow cache can
  // fall back to directory results without delaying a search indefinitely.
  const restoreWebsiteChecks = useCallback(async (incoming: Lead[]) => {
    if (!isSupabaseConfigured()) return
    const websites = uncheckedWebsiteUrls(incoming, lookedUpWebsites)
    try {
      await loadRecentWebsiteChecks(websites, AbortSignal.timeout(WEBSITE_CACHE_WAIT_MS))
    } catch {
      setWebsiteCacheFailed(true)
    }
  }, [loadRecentWebsiteChecks, lookedUpWebsites])

  const handleSearch = useCallback(async (params: SearchParams, offset?: number, queuedUrl?: string, checkWebsites = false) => {
    if (searchInFlight.current) return
    const startedAt = Date.now()
    searchInFlight.current = true
    editingDuringSearch.current = false
    const appending = offset !== undefined
    setLastAttempt({ mode: 'single', params, offset, checkWebsites })
    setSearchProblem(null)
    setHasSearched(true)
    if (appending) setIsLoadingMore(true)
    else {
      lastSearchRequestUrl.current = queuedUrl
      healthCheckAbortRef.current = true
      healthCheckScopeRef.current++
      setWebsiteCacheFailed(false)
      setWebsiteCheckNotice(undefined)
      setIsLoading(true)
    }

    try {
      const res = await fetch('/api/leads/search', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...params,
          ...(pilot && { offset: offset ?? 0, pageSize: PILOT_PAGE_SIZE, searchToken: searchToken.current, outreachOrder: true, includeAlternatives: false }),
        }),
      })

      if (!res.ok) {
        const body = await res.json().catch(() => ({})) as { error?: string; code?: string; coverage?: string }
        setSearchProblem({
          code: body.code ?? (body.coverage === 'outside' ? 'outside_coverage' : undefined),
          message: body.error || 'Please try your search again in a moment.',
        })
        return
      }

      const result = await res.json() as SearchResponse
      if (result.degraded && result.leads.length === 0 && !result.alternatives?.leads.length) {
        setSearchProblem({
          code: 'search_unavailable',
          message: 'The data source could not complete this search. Try again in a moment.',
        })
        return
      }

      const alternatives = result.leads.length === 0 ? result.alternatives : undefined
      const incoming = alternatives?.leads ?? result.leads
      const filtered = params.excludeSaved ? incoming.filter((lead) => !savedLeadIds.has(lead.id)) : incoming
      await restoreWebsiteChecks(filtered)
      if (result.searchToken) searchToken.current = result.searchToken
      setNextOffset(alternatives ? undefined : result.nextOffset)
      if (appending) {
        setTotalFound(result.total)
        setLeads((previous) => {
          const previousIds = new Set(previous.map(({ id }) => id))
          return [...previous, ...filtered.filter(({ id }) => !previousIds.has(id))]
        })
        return
      }

      setSelectedIds(new Set())
      setSearchedZipCount(0)
      setNoResultZips([])
      setFailedBulkZips([])
      setLastSearchParams(params)
      setLeads(pilot ? filtered : computeCompetitorDensity(filtered))
      setTotalFound(pilot ? result.total : filtered.length)
      setAlternativeTotal(alternatives?.total)
      setMapCenter(result.center ?? null)
      setDataSource(result.source ?? null)
      setDegraded(result.degraded ?? false)
      setStale(result.stale ?? false)
      setCoverageNote(result.coverageNote)
      setFetchedAt(result.fetchedAt ?? null)
      setFromCache(result.fromCache ?? false)
      setSourceBannerDismissed(false)
      setLocationLabel(result.locationLabel ?? params.location ?? params.zipCode)
      if (checkWebsites && !result.degraded && !result.stale && !alternatives && result.source !== 'demo') {
        autoCheckScope.current = healthCheckScopeRef.current
      }
      if (!editingDuringSearch.current) setFiltersOpen(false)

      // Aggregate usage only, with no search terms or personal data.
      track('search_run', {
        from_cache: result.fromCache ?? false,
        result_bucket: bucketResultCount(result.total),
      })
      if (!result.degraded && !result.stale) {
        recordFirstLeadSearch(startedAt)
        if (result.leads.length > 0) recordFirstNonemptyLeadSearch(startedAt)
      }

      try {
        const entry: SearchHistory = {
          id: `h_${Date.now()}`,
          userId: 'local',
          zipCode: params.location || params.zipCode,
          radius: params.radiusMiles,
          radiusKm: params.radiusKm,
          category: params.category,
          countryCode: params.countryCode,
          exactZip: params.exactZip,
          keyword: params.keyword ?? '',
          resultCount: result.total,
          createdAt: new Date().toISOString(),
        }
        const raw = localStorage.getItem(HISTORY_KEY)
        const existing: SearchHistory[] = raw ? JSON.parse(raw) : []
        localStorage.setItem(HISTORY_KEY, JSON.stringify([entry, ...existing].slice(0, 50)))
      } catch {
        // Local history is a convenience when storage is available.
      }
    } catch {
      setSearchProblem({ message: 'Check your connection and try your search again.' })
    } finally {
      searchInFlight.current = false
      if (appending) setIsLoadingMore(false)
      else setIsLoading(false)
    }
  }, [restoreWebsiteChecks, savedLeadIds])

  const handleBulkSearch = useCallback(async (
    baseParams: Omit<SearchParams, 'zipCode'>,
    zips: string[]
  ) => {
    if (searchInFlight.current) return
    const startedAt = Date.now()
    searchInFlight.current = true
    lastSearchRequestUrl.current = undefined
    healthCheckAbortRef.current = true
    healthCheckScopeRef.current++
    setWebsiteCacheFailed(false)
    setWebsiteCheckNotice(undefined)
    setIsLoading(true)
    setHasSearched(true)
    setLastAttempt({ mode: 'bulk', baseParams, zips })
    setSearchProblem(null)
    setBulkProgress({ done: 0, total: zips.length })

    try {
      const results = await Promise.all(
        zips.map(async (zip) => {
          try {
            const res = await fetch('/api/leads/search', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ ...baseParams, zipCode: zip, ...(pilot && { outreachOrder: true }) }),
            })
            const data = await res.json() as {
              leads: Lead[]
              center?: { lat: number; lon: number }
              error?: string
              code?: string
              degraded?: boolean
              stale?: boolean
              source?: string
              coverage?: string
            }
            if (!res.ok || (data.degraded && data.leads.length === 0)) {
              return {
                zip,
                error: data.error ?? 'Search is temporarily unavailable.',
                code: data.code ?? (data.coverage === 'outside' ? 'outside_coverage' : 'search_unavailable'),
              }
            }
            return { zip, leads: data.leads, center: data.center, source: data.source, degraded: data.degraded, stale: data.stale }
          } catch {
            return { zip, error: 'Search is temporarily unavailable.' }
          } finally {
            setBulkProgress((prev) =>
              prev ? { done: prev.done + 1, total: prev.total } : null
            )
          }
        })
      )

      const successful = results.filter((result) => result.leads !== undefined)
      const failed = results.filter((result) => result.error !== undefined)
      if (successful.length === 0) {
        if (failed.length > 0 && failed.every((result) => result.code === failed[0].code)) {
          setSearchProblem({ code: failed[0].code, message: failed[0].error })
        } else {
          setSearchProblem({ message: 'The selected ZIP codes could not be searched. Check coverage or try again.' })
        }
        return
      }

      setSearchedZipCount(zips.length)
      setLocationLabel(null)
      setFetchedAt(null)
      setDegraded(false)
      setStale(false)
      setCoverageNote(undefined)
      setSourceBannerDismissed(false)
      setNextOffset(undefined)
      setAlternativeTotal(undefined)
      setLastSearchParams(null)
      setSelectedIds(new Set())
      const limitedSource = successful.find(({ source }) => overtureCoverageFromSource(source) === 'limited')
      setDataSource(limitedSource?.source ?? successful[0]?.source ?? null)
      setNoResultZips(successful.filter((r) => r.leads.length === 0).map((r) => r.zip))
      setFailedBulkZips(failed.map((r) => r.zip))

      const firstCenter = successful.find((r) => r.center)?.center
      setMapCenter(firstCenter ?? null)

      const allLeads = successful.flatMap((r) =>
        r.leads.map((l) => ({ ...l, sourceZip: r.zip }))
      )

      const seen = new Map<string, Lead>()
      for (const lead of allLeads) {
        const key = lead.address.trim()
          ? `${lead.businessName.toLowerCase().trim()}|${lead.address.toLowerCase().trim()}`
          : lead.id
        const existing = seen.get(key)
        if (
          !existing ||
          (lead.distanceMiles ?? Infinity) < (existing.distanceMiles ?? Infinity)
        ) {
          seen.set(key, lead)
        }
      }

      const merged = [...seen.values()].sort((a, b) => b.leadScore - a.leadScore)

      const filtered = baseParams.excludeSaved
        ? merged.filter((l) => !savedLeadIds.has(l.id))
        : merged

      const enrichedBulk = pilot ? filtered : computeCompetitorDensity(filtered)
      await restoreWebsiteChecks(enrichedBulk)
      setLeads(enrichedBulk)
      setTotalFound(enrichedBulk.length)
      if (failed.length > 0 && enrichedBulk.length === 0) {
        setSearchProblem({ message: 'Some ZIP codes could not be searched. You can retry the search.' })
      }

      // One event for the whole bulk run. from_cache is null because a bulk run
      // merges several responses that can individually hit or miss the cache.
      track('search_run', {
        from_cache: null,
        result_bucket: bucketResultCount(enrichedBulk.length),
      })
      if (failed.length === 0 && successful.every((result) => !result.degraded)) {
        recordFirstLeadSearch(startedAt)
        if (successful.some((result) => !result.stale && result.leads.length > 0)) {
          recordFirstNonemptyLeadSearch(startedAt)
        }
      }

      try {
        const raw = localStorage.getItem(HISTORY_KEY)
        const existing: SearchHistory[] = raw ? JSON.parse(raw) : []
        const entries: SearchHistory[] = successful.map(({ zip, leads }) => ({
          id: `h_${Date.now()}_${zip}`,
          userId: 'local',
          zipCode: zip,
          radius: baseParams.radiusMiles,
          category: baseParams.category ?? '',
          exactZip: baseParams.exactZip,
          keyword: baseParams.keyword ?? '',
          resultCount: leads.length,
          createdAt: new Date().toISOString(),
        }))
        localStorage.setItem(
          HISTORY_KEY,
          JSON.stringify([...entries, ...existing].slice(0, 50))
        )
      } catch { /* non-fatal */ }

    } catch {
      setSearchProblem({ message: 'Check your connection and try your ZIP codes again.' })
    } finally {
      searchInFlight.current = false
      setIsLoading(false)
      setBulkProgress(null)
    }
  }, [restoreWebsiteChecks, savedLeadIds])

  const lastUrlSearch = useRef<string | null>(null)
  useEffect(() => {
    if (lastUrlSearch.current === urlSearch || searchInFlight.current) return
    lastUrlSearch.current = urlSearch
    if (!initialValues.zipCode && !initialValues.location) return
    // Back from the plain Find Leads route can restore a queue whose results
    // are already loaded. A different search clears this match.
    if (lastSearchRequestUrl.current === urlSearch) return
    void handleSearch({
      ...initialValues,
      zipCode: initialValues.zipCode ?? '',
      radiusMiles: initialValues.radiusMiles ?? 25,
      category: initialValues.category ?? '',
    }, undefined, urlSearch)
  }, [handleSearch, initialValues, isLoading, isLoadingMore, urlSearch])

  useEffect(() => {
    if (lastSearchParams) resultsHeading.current?.focus({ preventScroll: true })
  }, [lastSearchParams])

  function editSearch() {
    if (searchInFlight.current) editingDuringSearch.current = true
    setFiltersOpen(true)
    requestAnimationFrame(() => {
      const field = document.getElementById(searchMode === 'bulk' ? 'bulkZipInput' : 'locationInput')
      field?.focus()
    })
  }

  function retrySearch() {
    if (!lastAttempt) return
    if (lastAttempt.mode === 'bulk') {
      void handleBulkSearch(lastAttempt.baseParams, lastAttempt.zips)
      return
    }
    const checkWebsites = resultMode === 'prospects' && lastAttempt.checkWebsites
    if (searchProblem?.code === 'search_session_expired') {
      searchToken.current = undefined
      void handleSearch(lastAttempt.params, undefined, undefined, checkWebsites)
    } else {
      void handleSearch(lastAttempt.params, lastAttempt.offset, undefined, checkWebsites)
    }
  }

  function broadenSearch() {
    if (!lastAttempt) return
    const input = lastAttempt.mode === 'single' ? lastAttempt.params : lastAttempt.baseParams
    const params = {
      category: '',
      radiusMiles: input.radiusMiles,
      exactZip: input.exactZip,
      radiusKm: input.radiusKm,
      countryCode: input.countryCode,
      location: input.location,
    }
    if (lastAttempt.mode === 'bulk') {
      void handleBulkSearch(params, lastAttempt.zips)
    } else {
      const broader = { ...params, zipCode: lastAttempt.params.zipCode }
      setFormOverride({ url: urlSearch, params: broader })
      void handleSearch(broader)
    }
  }

  function runRefinedSearch(params: SearchParams) {
    setFormOverride({ url: urlSearch, params })
    void handleSearch(params)
  }

  const handleWebsiteCheck = useCallback((lead: Lead, result: WebsiteCheckResult) => {
    if (!lead.website) return
    setWebsiteChecks((previous) => new Map(previous).set(lead.website, result))
  }, [])

  const handleEmailFound = useCallback<LeadEmailFound>((lead, found) => {
    setFoundEmails((previous) => {
      const earlier = previous.get(lead.id)
      const email = earlier?.website === lead.website ? mergeLeadEmail(earlier, found) : found
      return new Map(previous).set(lead.id, { ...email, website: lead.website })
    })
  }, [])

  const handleSave = useCallback(async (lead: Lead) => {
    const removing = savedLeadIds.has(lead.id)
    setActionNotice(null)

    try {
      if (removing) {
        const response = await fetch('/api/leads/save', {
          method: 'DELETE',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ leadId: lead.id }),
        })
        if (!response.ok) {
          const payload = await response.json().catch(() => ({})) as { error?: string }
          throw new Error(payload.error || 'Could not remove this saved lead.')
        }

        setSavedLeadIds((previous) => {
          const next = new Set(previous)
          next.delete(lead.id)
          return next
        })
        return
      }

      const result = await saveReturnedLeads([{ ...lead, savedAt: new Date().toISOString() }])
      if (result.savedIds.includes(lead.id)) {
        setSavedLeadIds((previous) => new Set([...previous, lead.id]))
        if (result.insertedCount > 0 && hasFreshWebsiteCheck(lead) && getWebsiteCheck(lead)?.findings.length) {
          recordFirstVerifiedLeadSave()
        }
      }
      if (result.limitReached) {
        setActionNotice({
          tone: 'warning',
          message: 'Your saved-lead limit is full. Upgrade your plan to keep saving new leads.',
        })
      }
    } catch (error) {
      setActionNotice({
        tone: 'error',
        message: error instanceof Error ? error.message : 'Could not save this lead.',
      })
    }
  }, [savedLeadIds])

  const handleSelect = useCallback((id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev)
      if (next.has(id)) {
        next.delete(id)
      } else {
        next.add(id)
      }
      return next
    })
  }, [])

  const handleSelectAllVisible = useCallback((selected: boolean) => {
    setSelectedIds(selected ? new Set(leads.map((lead) => lead.id)) : new Set())
  }, [leads])

  const handleBulkSave = useCallback(async (scope: 'selected' | 'all') => {
    const entitlement = getLeadEntitlements(userPlan)
    if (!entitlement.canBulkSave) {
      setActionNotice({ tone: 'warning', message: 'Bulk saving is included with Pro and Agency. Free accounts can save leads one at a time.' })
      return
    }

    const candidates = (scope === 'selected'
      ? leads.filter((lead) => selectedIds.has(lead.id))
      : leads
    ).filter((lead) => !savedLeadIds.has(lead.id))

    if (candidates.length === 0) {
      setActionNotice({ tone: 'success', message: 'All of these leads are already saved.' })
      return
    }

    setActionNotice(null)
    try {
      const result = await saveReturnedLeads(candidates, setBulkSaveProgress)
      setSavedLeadIds((previous) => new Set([...previous, ...result.savedIds]))
      if (scope === 'selected') setSelectedIds(new Set())

      const detail = result.alreadySavedCount > 0 ? ` ${result.alreadySavedCount} were already in your list.` : ''
      setActionNotice({
        tone: result.limitReached || result.failedCount > 0 ? 'warning' : 'success',
        message: result.limitReached
          ? `Saved ${result.insertedCount} leads before reaching your plan limit.${detail}`
          : `Saved ${result.insertedCount} ${result.insertedCount === 1 ? 'lead' : 'leads'}.${detail}`,
      })
    } catch (error) {
      const message = error instanceof LeadBulkActionError && error.upgradeRequired
        ? 'Bulk saving is included with Pro and Agency.'
        : error instanceof Error ? error.message : 'Could not save these leads.'
      setActionNotice({ tone: 'error', message })
    } finally {
      setBulkSaveProgress(null)
    }
  }, [leads, savedLeadIds, selectedIds, userPlan])

  const handleExportCsv = useCallback(async (scope: 'selected' | 'all') => {
    const exportLeads = scope === 'selected'
      ? leads.filter((lead) => selectedIds.has(lead.id))
      : leads
    if (exportLeads.length === 0) return

    setExporting(true)
    setActionNotice(null)
    try {
      const result = await exportReturnedLeadsCsv(exportLeads, { filename: `leadzipp-${Date.now()}` })
      if (scope === 'selected') setSelectedIds(new Set())
      setActionNotice({
        tone: result.planCapped ? 'warning' : 'success',
        message: result.planCapped
          ? `Exported the first ${result.exportedCount} leads allowed on Free. Upgrade to export the full result set.`
          : `Exported ${result.exportedCount} ${result.exportedCount === 1 ? 'lead' : 'leads'} to CSV.`,
      })
    } catch (error) {
      setActionNotice({ tone: 'error', message: error instanceof Error ? error.message : 'Could not export these leads.' })
    } finally {
      setExporting(false)
    }
  }, [leads, selectedIds])

  const handleExportHubSpot = useCallback(() => {
    const selected = leads.filter((l) => selectedIds.has(l.id))
    if (selected.length === 0) return
    exportToHubSpot(selected)
    setSelectedIds(new Set())
  }, [leads, selectedIds])

  const handleExportSalesforce = useCallback(() => {
    const selected = leads.filter((l) => selectedIds.has(l.id))
    if (selected.length === 0) return
    exportToSalesforce(selected)
    setSelectedIds(new Set())
  }, [leads, selectedIds])

  const pendingWebsiteLookups = useMemo(() => uncheckedWebsiteUrls(searchLeads, lookedUpWebsites), [lookedUpWebsites, searchLeads])

  useEffect(() => {
    if (isLoading || isLoadingMore || websiteCacheFailed || pendingWebsiteLookups.length === 0) return
    const controller = new AbortController()
    const timeout = window.setTimeout(() => {
      controller.abort()
      setWebsiteCacheFailed(true)
    }, WEBSITE_CACHE_WAIT_MS)
    // The helper updates state after its cache request resolves.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void loadRecentWebsiteChecks(pendingWebsiteLookups.slice(0, WEBSITE_CACHE_BATCH_SIZE), controller.signal)
      .catch(() => { if (!controller.signal.aborted) setWebsiteCacheFailed(true) })
      .finally(() => window.clearTimeout(timeout))
    return () => {
      window.clearTimeout(timeout)
      controller.abort()
    }
  }, [isLoading, isLoadingMore, loadRecentWebsiteChecks, pendingWebsiteLookups, websiteCacheFailed])

  const candidateWebsites = useMemo(() => {
    const sites = new Map<string, Lead>()
    const ordered = [...allLeads].sort(compareDirectoryOutreachPriority)
    for (const lead of ordered) {
      const host = websiteCheckHostname(lead.website)
      if (!host) continue
      const previous = sites.get(host)
      if (!previous || (!hasFreshWebsiteCheck(previous) && hasFreshWebsiteCheck(lead))) sites.set(host, lead)
    }
    return [...sites].map(([host, lead]) => ({ host, lead }))
  }, [allLeads])
  const uncheckedWebsites = candidateWebsites.filter(({ lead }) => !hasFreshWebsiteCheck(lead))
  const unattemptedWebsites = uncheckedWebsites.filter(({ host }) => !attemptedWebsiteHosts.has(host))
  const unavailableWebsiteCount = uncheckedWebsites.length - unattemptedWebsites.length
  const websitesToCheck = (unattemptedWebsites.length ? unattemptedWebsites : uncheckedWebsites).slice(0, WEBSITE_CHECK_BATCH_SIZE)
  const loadingWebsiteCache = pendingWebsiteLookups.length > 0 && !websiteCacheFailed

  async function handleBatchHealthCheck() {
    if (websitesToCheck.length === 0 || healthCheckRunning.current || loadingWebsiteCache || websiteCheckLimitReached || searchInFlight.current) return
    const scope = healthCheckScopeRef.current
    healthCheckRunning.current = true
    let checked = 0
    let attempted = 0
    let verified = prospects.length
    let interruption: string | undefined
    healthCheckAbortRef.current = false
    setHealthCheckProgress({ done: 0, total: websitesToCheck.length })
    setWebsiteCheckNotice(undefined)

    for (const { host, lead } of websitesToCheck) {
      if (healthCheckAbortRef.current || verified >= WEBSITE_PROSPECT_LIMIT) break
      const outcome = await requestWebsiteCheckOutcome(lead.website)
      if (scope !== healthCheckScopeRef.current) break
      if (outcome.status === 'quota_exhausted') {
        setWebsiteCheckLimitReached(true)
        interruption = 'Your website check allowance has been reached.'
        break
      }
      if (outcome.status === 'retry_later') {
        interruption = 'Website checks are temporarily unavailable. Try again in a moment.'
        break
      }
      attempted++
      setAttemptedWebsiteHosts((previous) => new Set([...previous, host]))
      if (outcome.status === 'checked') {
        const checkedLead = { ...lead, opportunityEvidence: outcome.result.opportunityEvidence }
        if (hasFreshWebsiteCheck(checkedLead)) {
          checked++
          if (websiteOpportunityFindings(checkedLead).length > 0) verified++
        }
        handleWebsiteCheck(lead, outcome.result)
      }
      setHealthCheckProgress((previous) => previous ? { ...previous, done: previous.done + 1 } : null)
    }

    if (scope === healthCheckScopeRef.current) {
      const completed = attempted ? `${checked} of ${attempted} website checks completed.` : ''
      setWebsiteCheckNotice([completed, interruption].filter(Boolean).join(' ') || undefined)
    }
    healthCheckRunning.current = false
    setHealthCheckProgress(null)
  }

  const checkSearchResults = useEffectEvent(() => {
    if (autoCheckScope.current !== healthCheckScopeRef.current) return
    autoCheckScope.current = undefined
    if (prospects.length < WEBSITE_PROSPECT_LIMIT) void handleBatchHealthCheck()
  })

  useEffect(() => {
    if (resultMode !== 'prospects' || isLoading || isLoadingMore || loadingWebsiteCache || healthCheckProgress) return
    if (autoCheckScope.current !== healthCheckScopeRef.current) return
    const timer = window.setTimeout(checkSearchResults, 0)
    return () => window.clearTimeout(timer)
  }, [resultMode, isLoading, isLoadingMore, loadingWebsiteCache, healthCheckProgress])

  const sortedLeads = useMemo(() => {
    if (sortOption === 'outreach') return rankedLeads
    return [...allLeads].sort((a, b) => {
      switch (sortOption) {
        case 'score_asc': return a.leadScore - b.leadScore
        case 'rating_desc': return (b.rating ?? 0) - (a.rating ?? 0)
        case 'name_asc': return a.businessName.localeCompare(b.businessName)
        default: return b.leadScore - a.leadScore
      }
    })
  }, [allLeads, rankedLeads, sortOption])

  const selectedCount = leads.filter((lead) => selectedIds.has(lead.id)).length
  const maxBulkZips = PLAN_POLICY[userPlan].bulkZipLimit
  const leadEntitlements = getLeadEntitlements(userPlan)
  const allVisibleSelected = leads.length > 0 && leads.every((lead) => selectedIds.has(lead.id))
  const unsavedVisibleCount = leads.filter((lead) => !savedLeadIds.has(lead.id)).length

  const showAlternatives = alternativeTotal !== undefined && allLeads.length > 0
  const initialLoading = allLeads.length === 0 && (isLoading || (queuedLocation && !hasSearched))
  const compactParams = lastSearchParams ?? (queuedLocation ? {
    ...initialValues,
    zipCode: initialValues.zipCode ?? '',
    radiusMiles: initialValues.radiusMiles ?? 25,
    category: initialValues.category ?? '',
  } : null)
  const currentFormOverride = formOverride?.url === urlSearch ? formOverride.params : undefined
  const area = lastSearchParams ?? currentFormOverride ?? initialValues
  const areaName = area.location?.trim() || area.zipCode?.trim()
  const areaCountry = area.countryCode || (area.zipCode ? 'US' : undefined)
  const marketQuery = areaName ? new URLSearchParams({ location: areaName, ...(areaCountry && { country: areaCountry }) }) : undefined
  const marketHref = marketQuery ? `/market-gaps?${marketQuery}` : '/market-gaps'
  const hasSearchFilters = lastAttempt?.mode === 'single'
    ? Boolean(lastAttempt.params.category || lastAttempt.params.keyword || lastAttempt.params.hasPhone ||
        lastAttempt.params.hasWebsite || lastAttempt.params.websiteUnlisted || lastAttempt.params.noWebsite ||
        lastAttempt.params.minRating || lastAttempt.params.minReviews || lastAttempt.params.excludeSaved)
    : Boolean(lastAttempt)
  const searchSuggestions = pilot && lastAttempt?.mode === 'single' ? tradeSearchSuggestions(lastAttempt.params) : []
  const showFewMatches = !isLoading && !isLoadingMore && !searchProblem && !showAlternatives &&
    !degraded && !stale && totalFound > 0 && totalFound <= 3 && allLeads.length > 0 && searchSuggestions.length > 0
  const researchLeads = resultMode === 'prospects'
    ? rankedLeads.filter(({ id }) => outreachByLeadId.get(id)?.priority === 'research').slice(0, 3) : []
  const secondaryAction = 'inline-flex min-h-11 items-center gap-2 rounded-full border border-sand bg-card px-4 text-sm font-semibold text-ink-soft transition-colors hover:bg-paper-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-signal disabled:opacity-60'
  const refinementActions = searchSuggestions.map(({ label, params }) => (
    <button key={label} type="button" className={secondaryAction} onClick={() => runRefinedSearch(params)}>{label}</button>
  ))

  function searchExample(zipCode: string) {
    const params = { zipCode, category: '', radiusMiles: 5, exactZip: true }
    setSearchMode('single')
    setFormOverride({ url: urlSearch, params })
    void handleSearch(params)
  }

  function changeResultMode(mode: ResultMode) {
    if (mode === resultMode) return
    if (mode === 'all') {
      healthCheckAbortRef.current = true
      autoCheckScope.current = undefined
    }
    const url = new URL(window.location.href)
    if (mode === 'prospects') url.searchParams.set('view', mode)
    else url.searchParams.delete('view')
    window.history.replaceState(null, '', `${url.pathname}${url.search}${url.hash}`)
  }

  return (
    <div className="mx-auto max-w-[1720px] space-y-4 sm:space-y-5">
      <div>
        <div className="flex flex-wrap items-center justify-between gap-x-3">
          <h1 className="font-display text-2xl font-bold text-ink sm:text-3xl">Find leads</h1>
          <Link href={marketHref} className="focus-signal inline-flex min-h-11 items-center gap-1.5 rounded-md text-sm font-semibold text-signal underline-offset-4 hover:underline">
            <TrendingUp className="size-4 shrink-0" aria-hidden="true" />
            Compare business categories
          </Link>
        </div>
        {filtersOpen && <p className="mt-1 text-sm text-ink-soft">Find businesses to contact by ZIP code, postal code, or city.</p>}
      </div>

      <div>
        <div className="inline-flex max-w-full flex-wrap gap-1 rounded-xl border border-sand bg-paper-2 p-1" role="group" aria-label="Find leads view">
          <button type="button" aria-pressed={resultMode === 'all'} onClick={() => changeResultMode('all')}
            className={cn('min-h-11 rounded-lg px-3 text-sm font-semibold focus-visible:outline-2 focus-visible:outline-signal', resultMode === 'all' ? 'bg-card text-ink shadow-sm' : 'text-ink-soft')}>
            All businesses
          </button>
          <button type="button" aria-pressed={resultMode === 'prospects'} onClick={() => changeResultMode('prospects')}
            className={cn('min-h-11 rounded-lg px-3 text-sm font-semibold focus-visible:outline-2 focus-visible:outline-signal', resultMode === 'prospects' ? 'bg-card text-ink shadow-sm' : 'text-ink-soft')}>
            Website prospects
          </button>
        </div>
        {filtersOpen && (
          <p className="mt-2 max-w-2xl text-sm text-ink-soft">
            {resultMode === 'all'
              ? 'See local listings ranked by outreach priority, with a reason on each result.'
              : 'Find verified website issues. Searches reuse recent checks and can check up to five listed sites.'}
          </p>
        )}
      </div>

      {!filtersOpen && compactParams && (
        <div className="flex items-center justify-between gap-3 rounded-2xl border border-sand bg-card px-4 py-2">
          <div className="min-w-0">
            <p className="break-words text-sm font-semibold text-ink">{searchLabel(compactParams)}</p>
            {(compactParams.keyword || compactParams.websiteUnlisted || compactParams.hasWebsite || compactParams.hasPhone || compactParams.excludeSaved) && (
              <p className="break-words text-xs text-stone">
                {[
                  compactParams.keyword,
                  compactParams.websiteUnlisted ? 'Website unlisted' : undefined,
                  compactParams.hasWebsite ? 'Website listed' : undefined,
                  compactParams.hasPhone ? 'Phone listed' : undefined,
                  compactParams.excludeSaved ? 'Already saved hidden' : undefined,
                ].filter(Boolean).join(' · ')}
              </p>
            )}
          </div>
          <button type="button" onClick={editSearch} className={`${secondaryAction} shrink-0`} aria-expanded={filtersOpen} aria-controls="lead-search-editor">
            <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
            Edit search
          </button>
        </div>
      )}

      <div id="lead-search-editor" hidden={!filtersOpen && Boolean(compactParams)}>
        <SearchFilters
          key={currentFormOverride ? JSON.stringify(currentFormOverride) : urlSearch}
          onSearch={(params, checkWebsites) => {
            if (checkWebsites) changeResultMode('prospects')
            void handleSearch(params, undefined, undefined, checkWebsites)
          }}
          onBulkSearch={handleBulkSearch}
          isLoading={isLoading || isLoadingMore}
          initialValues={currentFormOverride ?? initialValues}
          searchMode={searchMode}
          onSearchModeChange={setSearchMode}
          maxBulkZips={maxBulkZips}
          bulkEnabled={userPlan !== 'free'}
          websiteProspects={resultMode === 'prospects'}
        />
      </div>

      {pilot && filtersOpen && searchProblem?.code !== 'outside_coverage' && (
        <SearchCoverage onSelect={searchExample} disabled={isLoading || isLoadingMore} />
      )}

      {pilot && filtersOpen && (
        <p className="text-xs text-stone">
          Postal code data from <a className="underline underline-offset-2" href="https://www.geonames.org/">GeoNames</a> and{' '}
          <a className="underline underline-offset-2" href="https://postcodes.io/">Postcodes.io</a>.
        </p>
      )}

      {pilot && !currentFormOverride && (Number(searchParams.get('minRating')) > 0 || Number(searchParams.get('minReviews')) > 0) && (
        <p className="text-sm text-stone" role="status">Ratings and reviews are unavailable in these listings. This search uses your other filters.</p>
      )}

      <section className="min-w-0 space-y-4" aria-label="Lead search results" aria-busy={initialLoading || isLoading || isLoadingMore}>
        {(initialLoading || isLoading) && (
          <p className={initialLoading && !filtersOpen ? 'sr-only' : 'flex items-center gap-2 text-sm text-stone'} role="status">
            <Loader2 className="h-4 w-4 shrink-0 text-signal motion-safe:animate-spin" aria-hidden="true" />
            {bulkProgress ? `Searching ${bulkProgress.total} ZIP codes (${bulkProgress.done} complete)…` : 'Searching for businesses…'}
          </p>
        )}
        {initialLoading && !filtersOpen && (
          <div className="space-y-4" aria-hidden="true">
            <div className="h-24 rounded-xl bg-paper-2 motion-safe:animate-pulse sm:h-11 sm:max-w-sm" />
            <div className="h-32 rounded-xl bg-paper-2 motion-safe:animate-pulse sm:h-16" />
            <div className="h-24 rounded-xl bg-paper-2 motion-safe:animate-pulse sm:h-11" />
          </div>
        )}

        {searchProblem && (
          <div role="alert" className="rounded-2xl border border-sand bg-paper-2 p-4 text-ink-soft">
            <h2 className="font-display text-base font-semibold text-ink">
              {PROBLEM_TITLES[searchProblem.code ?? ''] ?? 'This search could not finish'}
            </h2>
            <p className="mt-1 max-w-prose text-sm">{searchProblem.message}</p>
            {searchProblem.code === 'invalid_location' && (
              <p className="mt-1 max-w-prose text-sm">Try a nearby city or select the country for your postal code.</p>
            )}
            <div className="mt-3 flex flex-wrap gap-2">
              {searchProblem.code === 'allowance_exhausted' ? (
                <a href="/settings" className={secondaryAction}>View allowance</a>
              ) : searchProblem.code === 'signup_required' ? (
                <a href={`/login?next=${encodeURIComponent(pathname ?? '/search')}`} className={secondaryAction}>Sign in</a>
              ) : ['invalid_location', 'outside_coverage'].includes(searchProblem.code ?? '') ? (
                <button type="button" onClick={editSearch} className={secondaryAction}>Change location</button>
              ) : searchProblem.code === 'unsupported_filters' ? (
                <button type="button" onClick={broadenSearch} className={secondaryAction}>Clear filters and search</button>
              ) : (
                <button type="button" onClick={retrySearch} className={secondaryAction}>
                  {searchProblem.code === 'search_session_expired' ? 'Rerun search' : 'Try again'}
                </button>
              )}
            </div>
            {pilot && searchProblem.code === 'outside_coverage' && (
              <div className="mt-3"><SearchCoverage onSelect={searchExample} disabled={isLoading || isLoadingMore} /></div>
            )}
          </div>
        )}

        {showAlternatives && (
          <div role="status" className="rounded-2xl border border-sand bg-paper-2 p-4">
            <p className="text-sm text-ink-soft">
              {degraded || stale
                ? 'Your search could not finish. These local listings are available to review.'
                : 'Your original search returned 0 matches. These nearby businesses may be useful.'}
            </p>
            <button type="button" className={`${secondaryAction} mt-3`} onClick={broadenSearch} disabled={isLoading || isLoadingMore}>
              Search all nearby businesses
            </button>
          </div>
        )}

        {showFewMatches && (
          <div className="rounded-xl border border-sand bg-paper-2 px-4 py-3">
            <p className="text-sm font-semibold text-ink">Only {totalFound} {totalFound === 1 ? 'business matches' : 'businesses match'} this search</p>
            <div className="mt-2 flex flex-wrap gap-2">{refinementActions}</div>
          </div>
        )}

        {stale && allLeads.length > 0 && (
          <p role="status" className="rounded-xl border border-sand bg-paper-2 px-4 py-3 text-sm text-ink-soft">
            Showing the last available results{fetchedAt ? ` from ${formatAge(fetchedAt)}` : ''}. A fresh search could not finish.
          </p>
        )}

        {degraded && !stale && allLeads.length > 0 && (
          <p role="status" className="rounded-xl border border-sand bg-paper-2 px-4 py-3 text-sm text-ink-soft">
            Some sources are unavailable. Results from the available sources are shown.
          </p>
        )}

        {allLeads.length > 0 && (isLoading || (searchProblem && (lastAttempt?.mode === 'bulk' || lastAttempt?.offset === undefined))) && (
          <p className="text-sm font-semibold text-stone">Previous results{lastSearchParams ? ` for ${lastSearchParams.location || lastSearchParams.zipCode}` : ''}</p>
        )}

        {/* Results toolbar */}
        {(allLeads.length > 0 || (hasSearched && !searchProblem && !isLoading)) && (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0">
                <h2 ref={resultsHeading} tabIndex={-1} className="font-display text-base font-semibold text-ink focus-visible:outline-2 focus-visible:outline-signal">
                  {resultMode === 'prospects' ? 'Website prospect shortlist' : showAlternatives ? `Other businesses near ${locationLabel ?? 'your search'}` : 'Search results'}
                </h2>
                <p className="mt-0.5 text-sm text-ink-soft" role="status">
                  {resultMode === 'prospects' ? (prospects.length === 1 ? '1 business with a checked website issue' : `${prospects.length} businesses with checked website issues`)
                    : showAlternatives ? `Showing ${allLeads.length.toLocaleString()} of ${alternativeTotal.toLocaleString()} nearby listings`
                      : searchedZipCount > 1 ? `${totalFound.toLocaleString()} combined results across ${searchedZipCount} ZIP codes`
                        : `${totalFound.toLocaleString()} matches${lastSearchParams?.exactZip ? ` in ZIP ${lastSearchParams.zipCode}` : locationLabel ? ` near ${locationLabel}` : ''}`}
                  {resultMode === 'all' && !showAlternatives && nextOffset !== undefined && ` · ${allLeads.length.toLocaleString()} loaded`}
                </p>
                {fetchedAt && !stale && !pilotCoverage && (
                  <p className="mt-1 text-xs text-stone">{fromCache ? 'Cached results' : `From ${sourceLabel(dataSource)}`} · fetched {formatAge(fetchedAt)}</p>
                )}
                {noResultZips.length > 0 && <p className="mt-1 text-sm text-ink-soft">No matching listings for {noResultZips.join(', ')}.</p>}
                {failedBulkZips.length > 0 && <p className="mt-1 text-sm text-ink-soft">Could not search {failedBulkZips.join(', ')}.</p>}
              </div>

              <div className="flex flex-wrap items-center justify-end gap-2">
                {leads.length > 0 && !isLoading && (
                  <button
                    onClick={() => handleSelectAllVisible(!allVisibleSelected)}
                    className="flex items-center gap-1.5 rounded-full border border-sand bg-card px-3 py-2 text-xs font-medium text-ink-soft shadow-card transition-colors hover:bg-paper-2"
                  >
                    <CheckSquare className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    {allVisibleSelected ? 'Clear selection' : 'Select all'}
                  </button>
                )}

                {leads.length > 0 && !isLoading && leadEntitlements.canBulkSave && (
                  <button
                    onClick={() => void handleBulkSave('all')}
                    disabled={bulkSaveProgress !== null || unsavedVisibleCount === 0}
                    className="flex items-center gap-1.5 rounded-full bg-ink px-3 py-2 text-xs font-semibold text-white shadow-card transition-colors hover:bg-ink-soft disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {bulkSaveProgress ? <Loader2 className="h-3.5 w-3.5 motion-safe:animate-spin" aria-hidden="true" /> : <Bookmark className="h-3.5 w-3.5" aria-hidden="true" />}
                    {bulkSaveProgress
                      ? `Saving ${bulkSaveProgress.completed}/${bulkSaveProgress.total}`
                      : unsavedVisibleCount === 0 ? 'All saved' : `Save all ${unsavedVisibleCount}`}
                  </button>
                )}

                {leads.length > 0 && !isLoading && (
                  <button
                    onClick={() => void handleExportCsv('all')}
                    disabled={exporting}
                    className="flex items-center gap-1.5 rounded-full bg-signal px-3 py-2 text-xs font-semibold text-white shadow-card transition-colors hover:bg-signal-600 disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {exporting ? <Loader2 className="h-3.5 w-3.5 motion-safe:animate-spin" aria-hidden="true" /> : <Download className="h-3.5 w-3.5" aria-hidden="true" />}
                    {resultMode === 'prospects' ? 'Export shortlist CSV' : leadEntitlements.canExportAll && nextOffset !== undefined ? 'Export loaded' : 'Export CSV'}
                  </button>
                )}

                {/* Save this search */}
                {leads.length > 0 && !isLoading && !showAlternatives && resultMode === 'all' && lastSearchParams && (
                  <button
                    onClick={() => setSaveModalOpen(true)}
                    className="flex items-center gap-1.5 rounded-full border border-sand bg-card px-3 py-2 text-xs font-medium text-ink-soft shadow-card transition-colors hover:bg-paper-2"
                    aria-label="Save search"
                  >
                    <Bell className="h-3.5 w-3.5 shrink-0" />
                    Save search
                  </button>
                )}

                {leads.length > 0 && resultMode === 'all' && (
                  <div className="relative">
                    <select aria-label="Sort loaded results" value={sortOption} onChange={(event) => setSortOption(event.target.value as SortOption)}
                      className="min-h-10 appearance-none rounded-full border border-sand bg-card py-2 pl-3 pr-8 text-xs font-medium text-ink-soft shadow-card focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-signal">
                      {(Object.entries(SORT_LABELS) as [SortOption, string][]).filter(([key]) => !pilot || key === 'outreach' || key === 'name_asc')
                        .map(([key, label]) => <option key={key} value={key}>{label}</option>)}
                    </select>
                    <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-stone" aria-hidden="true" />
                  </div>
                )}

                {/* View toggle */}
                {resultMode === 'all' && <div className="flex rounded-full border border-sand bg-card p-0.5 shadow-card">
                  <button
                    onClick={() => setViewMode('card')}
                    aria-label="Card view"
                    aria-pressed={viewMode === 'card'}
                    className={cn(
                      'flex h-7 w-7 items-center justify-center rounded-full transition-all',
                      viewMode === 'card'
                        ? 'bg-signal text-white shadow-sm'
                        : 'text-stone hover:text-ink-soft'
                    )}
                  >
                    <LayoutGrid className="h-3.5 w-3.5 shrink-0" />
                  </button>
                  <button
                    onClick={() => setViewMode('table')}
                    aria-label="Table view"
                    aria-pressed={viewMode === 'table'}
                    className={cn(
                      'hidden lg:flex h-7 w-7 items-center justify-center rounded-full transition-all',
                      viewMode === 'table'
                        ? 'bg-signal text-white shadow-sm'
                        : 'text-stone hover:text-ink-soft'
                    )}
                  >
                    <List className="h-3.5 w-3.5 shrink-0" />
                  </button>
                  <button
                    onClick={() => setViewMode('map')}
                    aria-label="Map view"
                    aria-pressed={viewMode === 'map'}
                    className={cn(
                      'flex h-7 w-7 items-center justify-center rounded-full transition-all',
                      viewMode === 'map'
                        ? 'bg-signal text-white shadow-sm'
                        : 'text-stone hover:text-ink-soft'
                    )}
                  >
                    <MapIcon className="h-3.5 w-3.5 shrink-0" />
                  </button>
                </div>}
              </div>
            </div>
          )}

          {actionNotice && (
            <div
              role="status"
              aria-live="polite"
              className={cn(
                'flex items-center justify-between gap-3 rounded-xl border px-4 py-3 text-sm',
                actionNotice.tone === 'success' && 'border-emerald-200 bg-emerald-50 text-emerald-800',
                actionNotice.tone === 'warning' && 'border-amber-200 bg-amber-50 text-amber-800',
                actionNotice.tone === 'error' && 'border-red-200 bg-red-50 text-red-700'
              )}
            >
              <span>
                {actionNotice.message}{' '}
                {actionNotice.tone === 'warning' && userPlan === 'free' && (
                  <a href="/pricing" className="font-semibold underline underline-offset-2">View paid plans</a>
                )}
              </span>
              <button onClick={() => setActionNotice(null)} aria-label="Dismiss message" className="shrink-0 rounded-lg p-1 hover:bg-black/5">
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          )}

          {/* Data source banner */}
          {!isLoading && allLeads.length > 0 && !sourceBannerDismissed && dataSource && dataSource !== 'google_places' && dataSource !== 'foursquare' && (
            <div className={cn(
              'flex items-center justify-between gap-3 rounded-lg border px-4 py-2.5 text-sm',
              dataSource === 'demo'
                ? 'border-amber-200 bg-amber-50 text-amber-800'
                : 'border-sand bg-paper-2 text-ink-soft'
            )}>
              <span>
                {dataSource === 'demo' ? (
                  <>
                    <span className="font-semibold">Demo data:</span> these are sample businesses, not real leads.{' '}
                    Add a <span className="font-medium">GOOGLE_PLACES_API_KEY</span> in your Vercel environment variables to get real results.
                  </>
                ) : pilotCoverage ? (
                  <>
                    <a className="font-medium underline underline-offset-2" href={OVERTURE_ATTRIBUTION_URL}>Overture Maps Places</a>
                    {' · '}<a className="underline underline-offset-2" href={OVERTURE_LICENSE_URL}>Data license</a>.
                    {coverageNote ? ` ${coverageNote}` : pilotCoverage === 'limited' ? ` ${OVERTURE_LIMITED_COVERAGE}` : ''}
                  </>
                ) : (
                  <>Data from <span className="font-medium">{sourceLabel(dataSource)}</span> · Contact details may be limited</>
                )}
              </span>
              <button
                onClick={() => setSourceBannerDismissed(true)}
                aria-label="Dismiss"
                className="shrink-0 rounded p-0.5 hover:bg-black/10 transition-colors"
              >
                <X className="h-3.5 w-3.5 shrink-0" />
              </button>
            </div>
          )}

          {resultMode === 'prospects' && allLeads.length > 0 && (
            <>
              <div className="rounded-2xl border border-sand bg-card p-4 sm:p-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="min-w-0">
                    <h3 className="font-display text-base font-semibold text-ink">Check websites for issues</h3>
                    <p className="mt-1 text-sm text-ink-soft" role="status">
                      {loadingWebsiteCache ? 'Looking up recent website checks…' : candidateWebsites.length === 0
                        ? 'The loaded listings have no website links. Load more businesses or change your search.'
                        : `${candidateWebsites.length - uncheckedWebsites.length} checked · ${unattemptedWebsites.length} unchecked${unavailableWebsiteCount ? ` · ${unavailableWebsiteCount} unavailable` : ''}`}
                    </p>
                  </div>
                  {healthCheckProgress ? (
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm text-stone" role="status">Checking {healthCheckProgress.done}/{healthCheckProgress.total} websites…</span>
                      <button type="button" className={secondaryAction} onClick={() => { healthCheckAbortRef.current = true }}>Stop after current check</button>
                    </div>
                  ) : !websiteCheckLimitReached && prospects.length < WEBSITE_PROSPECT_LIMIT && websitesToCheck.length > 0 && (
                    <button type="button" onClick={() => void handleBatchHealthCheck()} disabled={isLoading || isLoadingMore || loadingWebsiteCache} className={secondaryAction}>
                      <Activity className="h-4 w-4" aria-hidden="true" />
                      {unattemptedWebsites.length ? 'Check' : 'Retry'} {websitesToCheck.length === 1 ? '1 website' : `up to ${websitesToCheck.length} websites`}
                    </button>
                  )}
                </div>
                {websiteCacheFailed && (
                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    <p className="text-sm text-ink-soft" role="status">Recent checks could not be loaded.</p>
                    <button type="button" className={secondaryAction} disabled={Boolean(healthCheckProgress)} onClick={() => setWebsiteCacheFailed(false)}>Retry saved checks</button>
                  </div>
                )}
                {websiteCheckLimitReached && !websiteCheckNotice && <p className="mt-2 text-sm text-ink-soft" role="status">Your website check allowance has been reached.</p>}
                {websiteCheckNotice && <p className="mt-2 text-sm text-ink-soft" role="status">{websiteCheckNotice}</p>}
                {prospects.length === 0 && !loadingWebsiteCache && !healthCheckProgress && (
                  <div className="mt-1 flex flex-wrap items-center gap-x-3">
                    {candidateWebsites.length > 0 && !websiteCheckLimitReached && (
                      <p className="text-sm text-ink-soft">
                        {candidateWebsites.length > uncheckedWebsites.length || unavailableWebsiteCount > 0
                          ? 'No confirmed issues in the checks so far.'
                          : 'When a check confirms an issue, the business appears here.'}
                      </p>
                    )}
                    <button
                      type="button"
                      onClick={() => changeResultMode('all')}
                      className="focus-signal inline-flex min-h-11 items-center rounded-md text-sm font-semibold text-signal underline-offset-4 hover:underline"
                    >
                      See ranked businesses
                    </button>
                  </div>
                )}
              </div>
              {prospects.length > 0 && (
                <div className="space-y-2">
                  <h3 className="font-display font-semibold text-ink">Verified website opportunities</h3>
                  <WebsiteProspectList leads={prospects} savedIds={savedLeadIds} selectedIds={selectedIds}
                    onSave={handleSave} onSelect={handleSelect} />
                </div>
              )}
              {researchLeads.length > 0 && (
                <div className="rounded-xl border border-sand bg-paper-2 px-4 py-3">
                  <div className="flex flex-wrap items-center justify-between gap-x-4">
                    <h3 className="font-display font-semibold text-ink">Worth researching</h3>
                    <button type="button" className="focus-signal inline-flex min-h-11 items-center rounded-md text-sm font-semibold text-signal underline-offset-4 hover:underline" onClick={() => changeResultMode('all')}>See ranked businesses</button>
                  </div>
                  <ul className="divide-y divide-sand">
                    {researchLeads.map((lead) => (
                      <li key={lead.id} className="py-2 text-sm">
                        <p className="font-semibold text-ink">{lead.businessName}</p>
                        <p className="text-ink-soft">{outreachByLeadId.get(lead.id)?.reason}</p>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </>
          )}

          {/* Loading skeletons */}
          {initialLoading && viewMode === 'card' && (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
              {Array.from({ length: 6 }).map((_, i) => (
                <SkeletonCard key={i} />
              ))}
            </div>
          )}

          {initialLoading && viewMode === 'table' && (
            <div className="space-y-2 rounded-2xl border border-sand bg-card p-4 shadow-card">
              {Array.from({ length: 6 }).map((_, i) => (
                <div key={i} className="flex gap-4">
                  <div className="h-4 w-4 motion-safe:animate-pulse rounded bg-sand" />
                  <div className="h-4 flex-1 motion-safe:animate-pulse rounded bg-sand" />
                  <div className="h-4 w-24 motion-safe:animate-pulse rounded bg-paper-2" />
                  <div className="h-4 w-20 motion-safe:animate-pulse rounded bg-paper-2" />
                  <div className="h-4 w-16 motion-safe:animate-pulse rounded bg-paper-2" />
                </div>
              ))}
            </div>
          )}

          {initialLoading && viewMode === 'map' && (
            <div className="h-96 motion-safe:animate-pulse rounded-2xl bg-sand" />
          )}

          {resultMode === 'all' && allLeads.length > 0 && (
            <details className="group rounded-xl border border-sand bg-card px-3 text-sm">
              <summary className="focus-signal flex min-h-11 cursor-pointer list-none flex-wrap items-center gap-x-2 rounded-lg py-2 [&::-webkit-details-marker]:hidden">
                <ChevronDown className="size-4 shrink-0 group-open:rotate-180" aria-hidden="true" />
                <span className="font-semibold text-ink">How ranking works</span>
                <span className="text-stone">Checked issues come first.</span>
              </summary>
              <dl className="space-y-1.5 pb-2 text-ink-soft sm:pl-6">
                <div><dt className="inline font-semibold text-ink">Verified opportunity.</dt>{' '}<dd className="inline">A recent website check found a specific issue.</dd></div>
                <div><dt className="inline font-semibold text-ink">Worth researching.</dt>{' '}<dd className="inline">The directory has no website listed. Confirm whether the business has one.</dd></div>
                <div><dt className="inline font-semibold text-ink">Directory match.</dt>{' '}<dd className="inline">A business in your search area with no confirmed website issue.</dd></div>
              </dl>
              <p className="pb-3 text-stone sm:pl-6">Ranks reflect the results you’ve loaded so far.</p>
            </details>
          )}

          {/* Results */}
          {resultMode === 'all' && leads.length > 0 && viewMode === 'card' && (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
              {sortedLeads.map((lead) => (
                <LeadCard
                  key={lead.id}
                  lead={lead}
                  outreach={outreachByLeadId.get(lead.id)}
                  onSave={handleSave}
                  onEmailFound={handleEmailFound}
                  onWebsiteCheck={handleWebsiteCheck}
                  isSaved={savedLeadIds.has(lead.id)}
                  isSelected={selectedIds.has(lead.id)}
                  onSelect={handleSelect}
                  distanceUnit={lastSearchParams?.radiusKm != null ? 'km' : 'mi'}
                />
              ))}
            </div>
          )}

          {resultMode === 'all' && leads.length > 0 && viewMode === 'table' && (
            <LeadTable
              leads={sortedLeads}
              opportunityOrder
              outreachByLeadId={outreachByLeadId}
              onSave={handleSave}
              onEmailFound={handleEmailFound}
              onWebsiteCheck={handleWebsiteCheck}
              savedIds={[...savedLeadIds]}
              selectedIds={selectedIds}
              onSelect={handleSelect}
              onSelectAll={handleSelectAllVisible}
            />
          )}

          {resultMode === 'all' && leads.length > 0 && viewMode === 'map' && (
            <LeadsMapWrapper
              leads={leads}
              outreachByLeadId={outreachByLeadId}
              centerLat={mapCenter?.lat ?? leads.find((l) => l.latitude != null)?.latitude ?? 39.5}
              centerLon={mapCenter?.lon ?? leads.find((l) => l.longitude != null)?.longitude ?? -98.35}
              distanceUnit={lastSearchParams?.radiusKm != null ? 'km' : 'mi'}
            />
          )}

          {nextOffset !== undefined && lastSearchParams && !showAlternatives && (
            <div className="flex justify-center">
              <button type="button" className={secondaryAction}
                onClick={() => void handleSearch(lastSearchParams, nextOffset)} disabled={isLoading || isLoadingMore}>
                {isLoadingMore ? 'Loading more…' : 'Load more businesses'}
              </button>
            </div>
          )}

          {hasSearched && !isLoading && !searchProblem && allLeads.length === 0 && (
            nextOffset !== undefined ? (
              <p className="text-sm text-stone" role="status">The loaded results are already saved. Load more businesses or change your filters.</p>
            ) : (
              <EmptyState coverage={pilotCoverage}
                action={(
                  <div className="flex flex-wrap justify-center gap-2">
                    {refinementActions}
                    {hasSearchFilters && <button type="button" onClick={broadenSearch} className={secondaryAction}>Search all business types</button>}
                    <button type="button" onClick={editSearch} className={secondaryAction}>Edit search</button>
                  </div>
                )}
              />
            )
          )}
      </section>

      {/* Floating bulk action bar */}
      {selectedCount > 0 && (
        <div
          role="status"
          aria-live="polite"
          className="fixed inset-x-3 bottom-3 z-50 sm:inset-x-auto sm:bottom-6 sm:left-1/2 sm:-translate-x-1/2"
        >
          <div className="flex flex-wrap items-center justify-center gap-2 rounded-2xl border border-sand bg-card px-3 py-3 shadow-xl sm:flex-nowrap sm:gap-3 sm:px-5">
            <div className="flex items-center gap-2 text-sm font-semibold text-ink">
              <CheckSquare className="h-4 w-4 text-signal shrink-0" />
              {selectedCount} {selectedCount === 1 ? 'lead' : 'leads'} selected
            </div>
            <div className="hidden h-4 w-px bg-sand sm:block" />
            {leadEntitlements.canBulkSave && (
              <button
                className="flex items-center gap-1.5 rounded-full bg-ink px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-ink-soft disabled:opacity-50"
                onClick={() => void handleBulkSave('selected')}
                disabled={bulkSaveProgress !== null}
              >
                {bulkSaveProgress ? <Loader2 className="h-3.5 w-3.5 motion-safe:animate-spin" /> : <Bookmark className="h-3.5 w-3.5 shrink-0" />}
                Save selected
              </button>
            )}
            <button
              className="flex items-center gap-1.5 rounded-full bg-signal px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-signal-600"
              onClick={() => void handleExportCsv('selected')}
              disabled={exporting}
            >
              {exporting ? <Loader2 className="h-3.5 w-3.5 motion-safe:animate-spin" /> : <Download className="h-3.5 w-3.5 shrink-0" />}
              Export CSV
            </button>
            {leadEntitlements.canExportAll && (
              <>
                <button
                  className="hidden items-center gap-1.5 rounded-full bg-forest px-3 py-1.5 text-xs font-semibold text-lime transition-colors hover:bg-forest-700 md:flex"
                  onClick={handleExportHubSpot}
                >
                  HubSpot
                </button>
                <button
                  className="hidden items-center gap-1.5 rounded-full border border-sand bg-card px-3 py-1.5 text-xs font-semibold text-ink-soft transition-colors hover:bg-paper-2 md:flex"
                  onClick={handleExportSalesforce}
                >
                  Salesforce
                </button>
              </>
            )}
            <button
              onClick={() => setSelectedIds(new Set())}
              aria-label="Clear selection"
              className="flex h-7 w-7 items-center justify-center rounded-full text-stone transition-colors hover:bg-paper-2 hover:text-ink"
            >
              <X className="h-4 w-4 shrink-0" />
            </button>
          </div>
        </div>
      )}

      {saveModalOpen && lastSearchParams && (
        <SaveSearchModal
          isOpen={saveModalOpen}
          onClose={() => setSaveModalOpen(false)}
          defaultName={`${lastSearchParams.category || 'Leads'} · ${lastSearchParams.location || lastSearchParams.zipCode}`}
          zip={lastSearchParams.location || lastSearchParams.zipCode}
          radius={
            lastSearchParams.radiusKm != null
              ? Math.max(1, Math.round(lastSearchParams.radiusKm * 0.621371))
              : lastSearchParams.radiusMiles ?? 25
          }
          category={lastSearchParams.category ?? ''}
          keyword={lastSearchParams.keyword}
          /* Worldwide only (both undefined on the US ZIP path). The country stops
             a saved "Cambridge" re-geocoding to Massachusetts on the nightly alert
             run, and the km radius avoids the lossy miles round-trip that re-keys
             1 km and 25 km off the shared cache pool. */
          countryCode={lastSearchParams.countryCode}
          radiusKm={lastSearchParams.radiusKm}
          searchOptions={{
            exactZip: lastSearchParams.exactZip,
            hasWebsite: lastSearchParams.hasWebsite,
            noWebsite: lastSearchParams.noWebsite,
            websiteUnlisted: lastSearchParams.websiteUnlisted,
            hasPhone: lastSearchParams.hasPhone,
            minRating: lastSearchParams.minRating,
            minReviews: lastSearchParams.minReviews,
          }}
          savedCount={savedSearchCount}
          isPaidUser={userPlan !== 'free'}
          onSaved={(search) => {
            setSavedSearches((prev) => [search, ...prev])
            setSavedSearchCount((prev) => prev + 1)
          }}
        />
      )}
    </div>
  )
}

export default function SearchPage() {
  return (
    <Suspense fallback={null}>
      <SearchPageInner />
    </Suspense>
  )
}
