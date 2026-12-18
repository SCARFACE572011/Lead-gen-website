'use client'

import { useState, useCallback, useEffect, useEffectEvent, useMemo, useRef, Suspense } from 'react'
import Link from 'next/link'
import { toast } from 'sonner'
import { fetchSavedLeadIds } from '@/lib/savedLeadClient'
import { SaveLeadButton, type SaveAction } from '@/components/leads/SaveLeadButton'
import { savedLeadHref } from '@/lib/savedLeadLink'
import { previewFirst, takePreviewIds } from '@/lib/previewHandoff'
import { searchLoginHref } from '@/lib/authRedirect'
import { useSearchParams } from 'next/navigation'
import {
  LayoutGrid,
  List,
  Rows3,
  Map as MapIcon,
  Download,
  ArrowUpRight,
  CheckSquare,
  X,
  ChevronDown,
  SearchX,
  Loader2,
  Bell,
  Bookmark,
  Activity,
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

type ViewMode = 'list' | 'card' | 'table' | 'map'
type ResultMode = 'all' | 'prospects' | 'research'
type SortOption = 'preview' | 'outreach' | 'score_desc' | 'score_asc' | 'rating_desc' | 'name_asc'

const SORT_LABELS: Record<SortOption, string> = {
  preview: 'Preview first',
  outreach: 'Outreach priority',
  score_desc: 'Best match',
  score_asc: 'Lowest opportunity score',
  rating_desc: 'Rating: High to Low',
  name_asc: 'Name: A to Z',
}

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
  | { mode: 'single'; params: SearchParams; offset?: number; queuedUrl?: string; checkWebsites?: boolean }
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
  const requestedView = routeParams.get('view')
  const resultMode: ResultMode = requestedView === 'prospects' || requestedView === 'research' ? requestedView : 'all'
  // A different results view changes presentation only. Keep it out of the
  // search identity so switching views never runs the metered search again.
  const urlSearch = useMemo(() => {
    const params = new URLSearchParams(routeParams.toString())
    params.delete('view')
    return params.toString()
  }, [routeParams])
  const searchParams = useMemo(() => new URLSearchParams(urlSearch), [urlSearch])
  const setupOnly = searchParams.get('setup') === '1'
  const queuedLocation = !setupOnly && Boolean(searchParams.get('zip')?.trim() || searchParams.get('location')?.trim() || searchParams.get('postalCode')?.trim())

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
  const researchLeads = useMemo(() =>
    rankedLeads.filter(({ id }) => outreachByLeadId.get(id)?.priority === 'research'), [rankedLeads, outreachByLeadId])
  const leads = resultMode === 'prospects' ? prospects : resultMode === 'research' ? researchLeads : allLeads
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
  const [formOverride, setFormOverride] = useState<{ url: string; params: SearchParams }>()
  const resultsHeading = useRef<HTMLHeadingElement>(null)
  const problemHeading = useRef<HTMLHeadingElement>(null)
  const [viewMode, setViewMode] = useState<ViewMode>('list')
  const [sortOption, setSortOption] = useState<SortOption>('outreach')
  const [previewIds, setPreviewIds] = useState<string[]>([])
  const [savedLeadIds, setSavedLeadIds] = useState<Set<string>>(new Set())
  const [savingIds, setSavingIds] = useState<Set<string>>(new Set())
  const pendingSaves = useRef(new Set<string>())
  const savedRevision = useRef(0)
  const [savedReady, setSavedReady] = useState(false)
  const [firstSaveId, setFirstSaveId] = useState<string>()
  const [guideDismissed, setGuideDismissed] = useState(false)
  const [syncFailed, setSyncFailed] = useState(false)
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set())
  const [selectionMode, setSelectionMode] = useState(resultMode)
  const [selectionEnabled, setSelectionEnabled] = useState(false)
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
  const [fetchedAt, setFetchedAt] = useState<string | null>(null)
  const [fromCache, setFromCache] = useState(false)
  const [locationLabel, setLocationLabel] = useState<string | null>(null)
  const [bulkSaveProgress, setBulkSaveProgress] = useState<{ completed: number; total: number; saved: number } | null>(null)
  const [exporting, setExporting] = useState(false)
  const [actionNotice, setActionNotice] = useState<{ tone: 'success' | 'warning' | 'error'; message: string; leadId?: string; signIn?: boolean; limit?: 'saved' | 'export' } | null>(null)

  if (selectionMode !== resultMode) {
    setSelectionMode(resultMode)
    setSelectionEnabled(false)
    setSelectedIds(new Set())
  }

  useEffect(() => {
    if (resultMode !== 'prospects') {
      healthCheckAbortRef.current = true
      autoCheckScope.current = undefined
    }
  }, [resultMode])

  // An old browser badge should never turn a save into a delete. Ignore
  // reads that race a write or a more recent refresh from another tab.
  const refreshSaved = useCallback(async (signal?: AbortSignal) => {
    if (!isSupabaseConfigured()) return new Set<string>()
    const revision = ++savedRevision.current
    try {
      const { data: { user } } = await createClient().auth.getUser()
      if (!user) throw new Error('Sign in again to see your saved leads.')
      const ids = await fetchSavedLeadIds(user.id, signal)
      if (!signal?.aborted && revision === savedRevision.current && !pendingSaves.current.size) {
        setSavedLeadIds(ids)
        setSavedReady(true)
        setSyncFailed(false)
      }
      return ids
    } catch {
      if (!signal?.aborted && revision === savedRevision.current) setSyncFailed(true)
      return null
    }
  }, [])

  useEffect(() => {
    const controller = new AbortController()
    const refresh = () => { void refreshSaved(controller.signal) }
    refresh()
    window.addEventListener('focus', refresh)
    return () => {
      controller.abort()
      window.removeEventListener('focus', refresh)
    }
  }, [refreshSaved])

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
    const appending = offset !== undefined
    setLastAttempt({ mode: 'single', params, offset, queuedUrl, checkWebsites })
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
      setActionNotice(null)
      const excluded = params.excludeSaved ? await refreshSaved() : new Set<string>()
      if (!excluded) {
        setSearchProblem({ message: 'Could not check your saved leads. Retry or turn off “Hide leads already saved”.' })
        return
      }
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
      const filtered = params.excludeSaved ? incoming.filter((lead) => !excluded.has(lead.id)) : incoming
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
      const preview = pilot && queuedUrl && !alternatives && !result.degraded && !result.stale && result.source !== 'demo'
        ? await takePreviewIds(queuedUrl, filtered)
        : []
      setPreviewIds(preview)
      setSortOption(previous => preview.length ? 'preview' : previous === 'preview' ? 'outreach' : previous)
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
      setLocationLabel(result.locationLabel ?? params.location ?? params.zipCode)
      if (checkWebsites && !result.degraded && !result.stale && !alternatives && result.source !== 'demo') {
        autoCheckScope.current = healthCheckScopeRef.current
      }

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
  }, [restoreWebsiteChecks, refreshSaved])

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
      setActionNotice(null)
      const excluded = baseParams.excludeSaved ? await refreshSaved() : new Set<string>()
      if (!excluded) {
        setSearchProblem({ message: 'Could not check your saved leads. Retry or turn off “Hide leads already saved”.' })
        return
      }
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
        ? merged.filter((l) => !excluded.has(l.id))
        : merged

      const enrichedBulk = pilot ? filtered : computeCompetitorDensity(filtered)
      await restoreWebsiteChecks(enrichedBulk)
      setPreviewIds([])
      setSortOption(previous => previous === 'preview' ? 'outreach' : previous)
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
  }, [restoreWebsiteChecks, refreshSaved])

  const lastUrlSearch = useRef<string | null>(null)
  useEffect(() => {
    if (lastUrlSearch.current === urlSearch || searchInFlight.current) return
    lastUrlSearch.current = urlSearch
    if (!queuedLocation) return
    // Back from the plain Find Leads route can restore a queue whose results
    // are already loaded. A different search clears this match.
    if (lastSearchRequestUrl.current === urlSearch) return
    void handleSearch({
      ...initialValues,
      zipCode: initialValues.zipCode ?? '',
      radiusMiles: initialValues.radiusMiles ?? 25,
      category: initialValues.category ?? '',
    }, undefined, urlSearch)
  }, [handleSearch, initialValues, isLoading, isLoadingMore, queuedLocation, urlSearch])

  useEffect(() => {
    const heading = resultsHeading.current
    if (!lastSearchParams || !heading) return
    heading.focus({ preventScroll: true })
    // Keep the first result and its save action in view on a small screen.
    if (heading.getBoundingClientRect().top > window.innerHeight * 0.4) {
      heading.scrollIntoView({ block: 'start' })
    }
  }, [lastSearchParams])

  useEffect(() => {
    // A search started by the URL can fail below the fold on a phone.
    // Leave focus alone if the visitor has already started editing the form.
    if (!searchProblem || lastAttempt?.mode !== 'single' || !lastAttempt.queuedUrl) return
    const heading = problemHeading.current
    if (!heading || document.activeElement !== document.body) return
    heading.focus({ preventScroll: true })
    heading.closest('[role="alert"]')?.scrollIntoView({ block: 'nearest' })
  }, [searchProblem, lastAttempt])

  function editSearch() {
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
    const expired = searchProblem?.code === 'search_session_expired'
    if (expired) searchToken.current = undefined
    // Retry the original query so a matching guest preview still sorts first.
    void handleSearch(lastAttempt.params, expired ? undefined : lastAttempt.offset, lastAttempt.queuedUrl, checkWebsites)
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

  const handleSave = useCallback<SaveAction>(async (lead, action) => {
    const removing = action === 'remove'
    if (pendingSaves.current.has(lead.id) || removing !== savedLeadIds.has(lead.id)) return false
    pendingSaves.current.add(lead.id)
    savedRevision.current++
    setSavingIds(new Set(pendingSaves.current))
    setActionNotice(null)

    try {
      if (removing) {
        const response = await fetch('/api/leads/save', {
          method: 'DELETE',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ leadId: lead.id }),
        })
        const payload = await response.json().catch(() => null)
        if (!response.ok || !payload?.success || payload.id !== lead.id) {
          throw new Error(payload?.error || 'Could not remove this saved lead.')
        }

        toast.success('Removed from saved leads', { id: 'saved-lead', description: lead.businessName })
        setFirstSaveId(current => current === lead.id ? undefined : current)
        setSavedLeadIds((previous) => {
          const next = new Set(previous)
          next.delete(lead.id)
          return next
        })
        return true
      }

      const result = await saveReturnedLeads([{ ...lead, savedAt: new Date().toISOString() }])
      if (result.savedIds.includes(lead.id)) {
        if (savedReady && !savedLeadIds.size && result.insertedCount > 0) {
          setFirstSaveId(current => current ?? lead.id)
        }
        setSavedLeadIds((previous) => new Set([...previous, lead.id]))
        setSelectedIds(previous => {
          if (!previous.has(lead.id)) return previous
          const next = new Set(previous)
          next.delete(lead.id)
          return next
        })
        toast.success(result.insertedCount ? 'Lead saved' : 'Already saved', {
          id: 'saved-lead',
          description: lead.businessName,
        })
        if (result.insertedCount > 0 && hasFreshWebsiteCheck(lead) && getWebsiteCheck(lead)?.findings.length) {
          recordFirstVerifiedLeadSave()
        }
        return true
      } else if (result.limitReached) {
        const message = result.plan === 'free'
          ? `Your ${PLAN_POLICY.free.savedLeads} saved spots are full. Remove a lead to make room or keep up to ${PLAN_POLICY.pro.savedLeads.toLocaleString('en-US')} with Pro.`
          : 'Your saved leads list is full. Remove a lead to make room.'
        setActionNotice({ tone: 'warning', message, leadId: lead.id, limit: 'saved' })
        toast.error(message, { id: 'saved-lead', description: lead.businessName })
      } else {
        throw new Error('Save not confirmed. Check your saved leads and try again.')
      }
    } catch (error) {
      const signIn = error instanceof LeadBulkActionError && error.status === 401
      const message = signIn
        ? 'Sign in again to save leads.'
        : error instanceof TypeError ? 'Check your connection and try again.'
          : error instanceof Error ? error.message : 'Could not update this lead. Try again.'
      setActionNotice({ tone: 'error', message, leadId: lead.id, signIn })
      toast.error(message, { id: 'saved-lead', description: lead.businessName })
    } finally {
      savedRevision.current++
      pendingSaves.current.delete(lead.id)
      setSavingIds(new Set(pendingSaves.current))
    }
    return false
  }, [savedLeadIds, savedReady])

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

    if (pendingSaves.current.size) return
    for (const lead of candidates) pendingSaves.current.add(lead.id)
    savedRevision.current++
    setSavingIds(new Set(pendingSaves.current))
    setActionNotice(null)
    try {
      const result = await saveReturnedLeads(candidates, setBulkSaveProgress)
      setSavedLeadIds((previous) => new Set([...previous, ...result.savedIds]))
      const confirmed = new Set(result.savedIds)
      if (scope === 'selected') setSelectedIds((previous) => new Set([...previous].filter(id => !confirmed.has(id))))
      const missing = candidates.length - confirmed.size

      const detail = result.alreadySavedCount > 0 ? ` ${result.alreadySavedCount} were already in your list.` : ''
      setActionNotice({
        tone: missing ? 'warning' : 'success',
        message: result.limitReached
          ? `Saved ${result.insertedCount} leads before reaching your plan limit.${detail}`
          : missing ? `Saved ${result.insertedCount} leads. ${missing} could not be saved. Please retry.${detail}`
          : `Saved ${result.insertedCount} ${result.insertedCount === 1 ? 'lead' : 'leads'}.${detail}`,
      })
    } catch (error) {
      const message = error instanceof LeadBulkActionError && error.upgradeRequired
        ? 'Bulk saving is included with Pro and Agency.'
        : error instanceof Error ? error.message : 'Could not save these leads.'
      setActionNotice({ tone: 'error', message })
    } finally {
      savedRevision.current++
      for (const lead of candidates) pendingSaves.current.delete(lead.id)
      setSavingIds(new Set(pendingSaves.current))
      setBulkSaveProgress(null)
      void refreshSaved()
    }
  }, [leads, savedLeadIds, selectedIds, userPlan, refreshSaved])

  const sortedLeads = useMemo(() => {
    if (sortOption === 'preview') return previewFirst(rankedLeads, previewIds)
    if (sortOption === 'outreach') return rankedLeads
    return [...allLeads].sort((a, b) => {
      switch (sortOption) {
        case 'score_asc': return a.leadScore - b.leadScore
        case 'rating_desc': return (b.rating ?? 0) - (a.rating ?? 0)
        case 'name_asc': return a.businessName.localeCompare(b.businessName)
        default: return b.leadScore - a.leadScore
      }
    })
  }, [allLeads, rankedLeads, sortOption, previewIds])

  // The Free CSV limit applies to the first rows the user sees, including preview order.
  const displayedLeads = resultMode === 'all' ? sortedLeads : leads
  const selectedLeads = useMemo(() => displayedLeads.filter(lead => selectedIds.has(lead.id)), [displayedLeads, selectedIds])

  const handleExportCsv = useCallback(async (scope: 'selected' | 'all') => {
    const exportLeads = scope === 'selected' ? selectedLeads : displayedLeads
    if (exportLeads.length === 0) return

    setExporting(true)
    setActionNotice(null)
    try {
      const result = await exportReturnedLeadsCsv(exportLeads, { filename: `leadzipp-${Date.now()}` })
      if (scope === 'selected') setSelectedIds(new Set())
      setActionNotice({
        tone: result.planCapped ? 'warning' : 'success',
        limit: result.planCapped ? 'export' : undefined,
        message: result.planCapped
          ? `Exported the first ${result.exportedCount} leads on Free. Pro includes full CSV exports.`
          : `Exported ${result.exportedCount} ${result.exportedCount === 1 ? 'lead' : 'leads'} to CSV.`,
      })
    } catch (error) {
      setActionNotice({ tone: 'error', message: error instanceof Error ? error.message : 'Could not export these leads.' })
    } finally {
      setExporting(false)
    }
  }, [displayedLeads, selectedLeads])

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

  const selectedCount = selectedLeads.length
  const maxBulkZips = PLAN_POLICY[userPlan].bulkZipLimit
  const leadEntitlements = getLeadEntitlements(userPlan)
  // Free users can still save one new business in a mixed selection.
  // Keep the full selection for exports, including previously saved rows.
  const unsavedSelection = selectedLeads.filter(lead => !savedLeadIds.has(lead.id))
  const allVisibleSelected = leads.length > 0 && leads.every((lead) => selectedIds.has(lead.id))
  const unsavedVisibleCount = leads.filter((lead) => !savedLeadIds.has(lead.id)).length

  const showAlternatives = alternativeTotal !== undefined && allLeads.length > 0
  const initialLoading = allLeads.length === 0 && (isLoading || (queuedLocation && !hasSearched))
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
    if (mode !== 'prospects') {
      healthCheckAbortRef.current = true
      autoCheckScope.current = undefined
    }
    const url = new URL(window.location.href)
    if (mode === 'all') url.searchParams.delete('view')
    else url.searchParams.set('view', mode)
    window.history.replaceState(null, '', `${url.pathname}${url.search}${url.hash}`)
  }

  const resultArea = locationLabel || areaName
  const resultTrade = area.category && area.category !== 'Custom Keyword' ? area.category : area.keyword
  const resultsTitle = showAlternatives ? `Other businesses near ${resultArea ?? 'your search'}`
    : searchedZipCount > 1 ? `${resultTrade || 'Businesses'} across ${searchedZipCount} ZIP codes`
      : resultArea ? `${resultTrade || 'Businesses'} in ${resultArea}` : 'Search results'
  const resultCount = showAlternatives ? (alternativeTotal ?? 0) : totalFound
  const resultTabs = (
    <div className="flex min-w-0 flex-wrap border-b border-sand pl-1 sm:pl-2" role="group" aria-label="Filter results">
      {([
        ['prospects', 'Verified', prospects.length],
        ['research', 'Needs research', researchLeads.length],
        ['all', 'All leads', resultCount],
      ] as const).map(([mode, label, count]) => (
        <button key={mode} type="button" aria-pressed={resultMode === mode} onClick={() => changeResultMode(mode)}
          className={cn('focus-signal flex min-h-11 items-center gap-1 border-b-[3px] px-2 text-xs font-semibold sm:px-3',
            resultMode === mode ? 'border-signal text-forest' : 'border-transparent text-stone hover:text-forest')}>
          {label}
          <span className={cn('rounded-sm px-1.5 py-0.5 tabular-nums', resultMode === mode ? 'bg-emerald-50 text-forest' : 'bg-paper-2 text-stone')}>{count.toLocaleString()}</span>
        </button>
      ))}
    </div>
  )
  const sourceFooter = (
    <div className="space-y-1 border-t border-sand px-4 py-3 text-xs text-stone">
      <p><Link href="/lead-scoring-methodology" className="focus-signal rounded-sm underline underline-offset-2 hover:text-forest">How LeadZipp checks websites</Link></p>
      {pilotCoverage ? <p>
        <a className="rounded-sm underline underline-offset-2" href={OVERTURE_ATTRIBUTION_URL}>Overture Maps Places</a>
        {' · '}<a className="rounded-sm underline underline-offset-2" href={OVERTURE_LICENSE_URL}>Data license</a>.
        {coverageNote ? ` ${coverageNote}` : pilotCoverage === 'limited' ? ` ${OVERTURE_LIMITED_COVERAGE}` : ''}
        </p> : dataSource && dataSource !== 'demo' && <p>Listings from {sourceLabel(dataSource)}.</p>}
      {pilotCoverage && <p>Postal code data from <a className="underline underline-offset-2" href="https://www.geonames.org/">GeoNames</a> and <a className="underline underline-offset-2" href="https://postcodes.io/">Postcodes.io</a>.</p>}
    </div>
  )
  const showResults = allLeads.length > 0 || (hasSearched && !searchProblem && !isLoading)
  const signInLink = actionNotice?.signIn && (
    <a href={searchLoginHref(searchedZipCount > 1 ? undefined : lastSearchParams ?? undefined, resultMode === 'prospects')}
      className="focus-signal font-semibold underline underline-offset-4">Sign in</a>
  )
  const noticeLinks = (
    <>
      {signInLink}
      {actionNotice?.limit === 'saved' && (
        <Link href="/saved" className="focus-signal font-semibold underline underline-offset-2">Manage saved leads</Link>
      )}
      {actionNotice?.limit && userPlan === 'free' && (
        <Link href="/pricing" className="focus-signal ml-2 font-semibold underline underline-offset-2">Compare plans</Link>
      )}
    </>
  )
  const showGuide = savedReady && !syncFailed && !guideDismissed && !isLoading && !searchProblem &&
    !showAlternatives && dataSource !== 'demo' && leads.length > 0
  const promptSave = showGuide && savedLeadIds.size === 0
  const confirmedFirstSave = showGuide && firstSaveId && savedLeadIds.has(firstSaveId)
    ? leads.find(lead => lead.id === firstSaveId) : undefined
  const saveGuide = (promptSave || confirmedFirstSave) && (
    <div className="flex items-start gap-2 border-b border-sand bg-paper-2 pl-4 pr-1 text-sm leading-snug text-ink-soft">
      <p className="min-w-0 grow break-words py-3" role="status">
        {confirmedFirstSave ? (
          <><strong className="text-forest">Saved {confirmedFirstSave.businessName}.</strong>{' '}
            <Link href={savedLeadHref(confirmedFirstSave.id)} prefetch={false} onClick={() => toast.dismiss('saved-lead')} className="focus-signal rounded-sm font-semibold text-forest underline underline-offset-4">Add a note</Link> so you remember why you picked it.</>
        ) : (
          <><strong className="text-forest">{resultMode === 'all' && sortOption === 'preview'
            ? 'Your preview is first.' : 'Pick one business.'}</strong>{' '}
            Choose <strong>Save lead</strong> to keep a business and add a note about what to check next. No one is contacted.</>
        )}
      </p>
      <button type="button" aria-label="Dismiss shortlist tip" onClick={() => setGuideDismissed(true)}
        className="focus-signal grid size-11 shrink-0 place-items-center rounded-lg text-stone hover:text-ink">
        <X aria-hidden="true" className="size-4" />
      </button>
    </div>
  )

  const listResults = resultMode !== 'all' || viewMode === 'list'
  const emptyResultView = resultMode === 'research' ? 'None of the loaded listings need a website lookup.'
    : loadingWebsiteCache || healthCheckProgress ? 'Looking for verified website issues.'
      : candidateWebsites.length === 0 ? 'None of the loaded listings have a website to check.'
        : 'No verified website issues in the checks so far.'

  return (
    <div className={cn('mx-auto max-w-[1440px] space-y-4 sm:space-y-6', selectedCount > 0 && 'pb-44 sm:pb-28')}>
      <div className="flex flex-wrap items-center justify-between gap-x-3">
        <h1 className="font-display text-[2rem] font-bold leading-none tracking-[-0.045em] text-ink sm:text-[2.75rem]">Find leads</h1>
        <Link href={marketHref} className="focus-signal inline-flex min-h-10 items-center gap-1.5 rounded-sm text-xs font-semibold text-forest underline-offset-4 hover:underline">
          <TrendingUp className="size-3.5 shrink-0" aria-hidden="true" /> Market gaps
        </Link>
      </div>

      {setupOnly && !hasSearched && (
        <p role="status" className="text-sm text-ink-soft">Review your filters, then select Find leads to search again.</p>
      )}
      <SearchFilters
        key={currentFormOverride ? JSON.stringify(currentFormOverride) : urlSearch}
        onSearch={(params, checkWebsites) => {
          changeResultMode(checkWebsites ? 'prospects' : 'all')
          void handleSearch(params, undefined, undefined, checkWebsites)
        }}
        onBulkSearch={(params, zips) => {
          changeResultMode('all')
          void handleBulkSearch(params, zips)
        }}
        isLoading={isLoading || isLoadingMore}
        initialValues={currentFormOverride ?? initialValues}
        searchMode={searchMode}
        onSearchModeChange={setSearchMode}
        maxBulkZips={maxBulkZips}
        bulkEnabled={userPlan !== 'free'}
        initialWebsiteProspects={resultMode === 'prospects'}
        showExample={savedReady && !syncFailed && savedLeadIds.size === 0 && !hasSearched}
      />

      {pilot && !currentFormOverride && (Number(searchParams.get('minRating')) > 0 || Number(searchParams.get('minReviews')) > 0) && (
        <p className="text-sm text-stone" role="status">Ratings and reviews are unavailable in these listings. This search uses your other filters.</p>
      )}

      <section className="min-w-0 space-y-4" aria-label="Lead search results" aria-busy={initialLoading || isLoading || isLoadingMore}>
        {(initialLoading || isLoading) && (
          <p className="flex items-center gap-2 text-sm text-stone" role="status">
            <Loader2 className="h-4 w-4 shrink-0 text-signal motion-safe:animate-spin" aria-hidden="true" />
            {bulkProgress ? `Searching ${bulkProgress.total} ZIP codes (${bulkProgress.done} complete)…` : 'Searching for businesses…'}
          </p>
        )}
        {searchProblem && (
          <div role="alert" className="rounded-2xl border border-sand bg-paper-2 p-4 text-ink-soft">
            <h2 ref={problemHeading} tabIndex={-1} className="focus-signal rounded-sm font-display text-base font-semibold text-ink">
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
                <a href={searchLoginHref(lastAttempt?.mode === 'single' ? lastAttempt.params : undefined, resultMode === 'prospects')} className={secondaryAction}>Sign in</a>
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

        {showResults && (
          <div className="relative">
            <div className="min-w-0">
              <h2 ref={resultsHeading} tabIndex={-1} className="focus-signal scroll-mt-5 rounded-sm font-display text-2xl font-bold leading-tight tracking-[-0.035em] text-ink sm:text-[1.85rem] lg:pr-28">{resultsTitle}</h2>
              <p className="mt-1 pr-28 text-sm text-stone lg:pr-0" role="status">
                {resultCount.toLocaleString()} matching {resultCount === 1 ? 'business' : 'businesses'}
                {dataSource === 'demo' && ' · Sample data'}
                {nextOffset !== undefined && ` · ${allLeads.length.toLocaleString()} loaded`}
                {resultMode === 'prospects' && healthCheckProgress && ` · Checking sites (${healthCheckProgress.done}/${healthCheckProgress.total})`}
              </p>
              {fetchedAt && !stale && !pilotCoverage && (
                <p className="mt-1 text-xs text-stone">{fromCache ? 'Cached' : sourceLabel(dataSource)} · fetched {formatAge(fetchedAt)}</p>
              )}
              {noResultZips.length > 0 && <p className="mt-1 text-sm text-stone">No matching listings for {noResultZips.join(', ')}.</p>}
              {failedBulkZips.length > 0 && <p className="mt-1 text-sm text-stone">Could not search {failedBulkZips.join(', ')}.</p>}
            </div>
            {allLeads.length > 0 && <details className="absolute -bottom-2 right-0 z-10 lg:bottom-auto lg:top-0">
              <summary className="focus-signal flex min-h-10 cursor-pointer list-none items-center gap-1 rounded-md px-1 text-xs font-semibold text-forest [&::-webkit-details-marker]:hidden">
                Result actions <ChevronDown className="size-3.5" aria-hidden="true" />
              </summary>
              <div className="absolute right-0 top-full flex w-max max-w-[min(20rem,calc(100vw_-_2.5rem))] flex-wrap items-center gap-2 rounded-xl border border-sand bg-card p-3 shadow-lg">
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
                    disabled={savingIds.size > 0 || bulkSaveProgress !== null || unsavedVisibleCount === 0}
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
                {leads.length > 0 && !isLoading && !showAlternatives && lastSearchParams && (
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
                      {(Object.entries(SORT_LABELS) as [SortOption, string][]).filter(([key]) =>
                          key === 'preview' ? previewIds.length > 0 : !pilot || key === 'outreach' || key === 'name_asc')
                        .map(([key, label]) => <option key={key} value={key}>{label}</option>)}
                    </select>
                    <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-stone" aria-hidden="true" />
                  </div>
                )}

                {listResults && leads.length > 0 && (
                  <button type="button" aria-pressed={selectionEnabled} onClick={() => setSelectionEnabled((enabled) => !enabled)} className={secondaryAction}>
                    <CheckSquare className="size-3.5" aria-hidden="true" /> {selectionEnabled ? 'Hide row checkboxes' : 'Show row checkboxes'}
                  </button>
                )}

                {/* View toggle */}
                {resultMode === 'all' && <div className="flex rounded-full border border-sand bg-card p-0.5 shadow-card">
                  <button type="button" onClick={() => setViewMode('list')} aria-label="List view" aria-pressed={viewMode === 'list'}
                    className={cn('flex size-10 items-center justify-center rounded-full', viewMode === 'list' ? 'bg-signal text-white' : 'text-stone hover:text-ink-soft')}>
                    <Rows3 className="h-4 w-4" aria-hidden="true" />
                  </button>
                  <button
                    onClick={() => setViewMode('card')}
                    aria-label="Card view"
                    aria-pressed={viewMode === 'card'}
                    className={cn(
                      'flex h-10 w-10 items-center justify-center rounded-full transition-all',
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
                      'flex h-10 w-10 items-center justify-center rounded-full transition-all',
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
                      'flex h-10 w-10 items-center justify-center rounded-full transition-all',
                      viewMode === 'map'
                        ? 'bg-signal text-white shadow-sm'
                        : 'text-stone hover:text-ink-soft'
                    )}
                  >
                    <MapIcon className="h-3.5 w-3.5 shrink-0" />
                  </button>
                </div>}

              </div>
            </details>}
          </div>
        )}

          {syncFailed && (
            <p role="alert" className="text-sm text-amber-900">
              Saved lead status may be out of date.{' '}
              <button type="button" className="focus-signal font-semibold underline" onClick={() => void refreshSaved()}>Retry sync</button>
            </p>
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
                {actionNotice.message}{' '}{noticeLinks}
              </span>
              <button onClick={() => setActionNotice(null)} aria-label="Dismiss message" className="shrink-0 rounded-lg p-1 hover:bg-black/5">
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          )}

          {resultMode === 'prospects' && allLeads.length > 0 && !isLoading &&
            (prospects.length === 0 || loadingWebsiteCache || websiteCacheFailed || websiteCheckLimitReached ||
              healthCheckProgress || (prospects.length < WEBSITE_PROSPECT_LIMIT && websitesToCheck.length > 0)) && (
            <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-xs text-stone">
              <p role="status">
                {loadingWebsiteCache ? 'Looking up recent website checks…'
                  : websiteCheckLimitReached ? 'Website check allowance used'
                  : candidateWebsites.length === 0 ? 'The loaded listings have no website links'
                  : `${candidateWebsites.length - uncheckedWebsites.length} sites checked · ${unattemptedWebsites.length} unchecked${unavailableWebsiteCount ? ` · ${unavailableWebsiteCount} unavailable` : ''}`}
                {websiteCheckNotice && !healthCheckProgress && ` · ${websiteCheckNotice}`}
              </p>
              {healthCheckProgress ? (
                <button type="button" onClick={() => { healthCheckAbortRef.current = true }} className="focus-signal min-h-9 rounded-md font-semibold text-forest">Stop after current check</button>
              ) : websiteCacheFailed ? (
                <button type="button" onClick={() => setWebsiteCacheFailed(false)} className="focus-signal min-h-9 rounded-md font-semibold text-forest">Retry saved checks</button>
              ) : !websiteCheckLimitReached && prospects.length < WEBSITE_PROSPECT_LIMIT && websitesToCheck.length > 0 && !loadingWebsiteCache && (
                <button type="button" disabled={isLoadingMore} onClick={() => void handleBatchHealthCheck()} className="focus-signal inline-flex min-h-9 items-center gap-1 rounded-md font-semibold text-forest">
                  <Activity className="size-3.5" aria-hidden="true" />
                  {unattemptedWebsites.length ? 'Check' : 'Retry'} {websitesToCheck.length === 1 ? '1 website' : `up to ${websitesToCheck.length} websites`}
                </button>
              )}
            </div>
          )}

          {!listResults && confirmedFirstSave && saveGuide}
          {allLeads.length > 0 && (listResults ? (
            <WebsiteProspectList
              key={resultMode}
              leads={displayedLeads}
              opportunities={outreachByLeadId}
              savedIds={savedLeadIds}
              savingIds={savingIds}
              errorLeadId={actionNotice?.leadId}
              selectedIds={selectedIds}
              selectionEnabled={selectionEnabled || selectedCount > 0}
              actionError={actionNotice && actionNotice.tone !== 'success' ? <>{actionNotice.message} {noticeLinks}</> : undefined}
              emptyMessage={<>
                <p role="status">{emptyResultView}</p>
                {!loadingWebsiteCache && !healthCheckProgress && (
                  <button type="button" className="focus-signal mt-2 min-h-11 rounded-lg bg-forest px-4 font-semibold text-white"
                    onClick={() => changeResultMode('all')}>
                    Review {allLeads.length.toLocaleString()} loaded {allLeads.length === 1 ? 'business' : 'businesses'}
                  </button>
                )}
              </>}
              tabs={resultTabs}
              saveGuide={saveGuide}
              highlightSave={promptSave}
              firstSavedId={confirmedFirstSave?.id}
              footer={sourceFooter}
              onSave={handleSave}
              onSelect={handleSelect}
              renderTools={(lead) => <LeadCard
                inDetails
                lead={lead}
                outreach={outreachByLeadId.get(lead.id)}
                onSave={handleSave}
                onEmailFound={handleEmailFound}
                onWebsiteCheck={handleWebsiteCheck}
                isSaved={savedLeadIds.has(lead.id)} saving={savingIds.has(lead.id)}
                isSelected={selectedIds.has(lead.id)}
                onSelect={handleSelect}
                distanceUnit={lastSearchParams?.radiusKm != null ? 'km' : 'mi'}
              />}
            />
          ) : <div className="overflow-hidden rounded-xl border border-sand bg-card">{resultTabs}</div>)}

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
                  isSaved={savedLeadIds.has(lead.id)} saving={savingIds.has(lead.id)}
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
              savingIds={savingIds}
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

          {allLeads.length > 0 && !listResults && sourceFooter}

        {showFewMatches && (
          <div className="rounded-xl border border-sand bg-paper-2 px-4 py-3">
            <p className="text-sm font-semibold text-ink">Only {totalFound} {totalFound === 1 ? 'business matches' : 'businesses match'} this search</p>
            <div className="mt-2 flex flex-wrap gap-2">{refinementActions}</div>
          </div>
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

      {pilot && !hasSearched && searchProblem?.code !== 'outside_coverage' && (
        <div className="space-y-2">
          <SearchCoverage onSelect={searchExample} disabled={isLoading || isLoadingMore} />
          <p className="text-xs text-stone">Postal code data from <a className="underline underline-offset-2" href="https://www.geonames.org/">GeoNames</a> and <a className="underline underline-offset-2" href="https://postcodes.io/">Postcodes.io</a>.</p>
        </div>
      )}

      {/* Floating bulk action bar */}
      {selectedCount > 0 && (
        <div
          role="status"
          aria-live="polite"
          className="fixed inset-x-3 bottom-[calc(0.75rem+var(--consent-banner-h,0px))] z-[56] sm:inset-x-auto sm:left-1/2 sm:-translate-x-1/2 lg:bottom-6"
        >
          <div className="flex w-full flex-wrap items-center justify-center gap-2 rounded-2xl border border-sand bg-card px-1.5 py-2 shadow-xl sm:w-max sm:max-w-[92vw] sm:gap-3 sm:px-5">
            <div className="flex items-center gap-2 text-sm font-semibold text-ink">
              <CheckSquare className="hidden size-4 shrink-0 text-signal sm:block" aria-hidden="true" />
              <span>{selectedCount} <span className="sr-only sm:not-sr-only">{selectedCount === 1 ? 'lead' : 'leads'} </span>selected</span>
            </div>
            <div className="hidden h-4 w-px bg-sand sm:block" />
            {selectedCount === 1 ? (
              <SaveLeadButton lead={selectedLeads[0]} saved={savedLeadIds.has(selectedLeads[0].id)}
                busy={savingIds.has(selectedLeads[0].id) || bulkSaveProgress !== null} onSave={handleSave} primary />
            ) : leadEntitlements.canBulkSave ? (
              <button
                className="flex items-center gap-1.5 rounded-full bg-ink px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-ink-soft disabled:opacity-50"
                onClick={() => void handleBulkSave('selected')}
                disabled={savingIds.size > 0 || bulkSaveProgress !== null}
              >
                {bulkSaveProgress ? <Loader2 className="h-3.5 w-3.5 motion-safe:animate-spin" /> : <Bookmark className="h-3.5 w-3.5 shrink-0" />}
                Save selected
              </button>
            ) : !savedReady || syncFailed ? (
              <span className="text-xs text-ink-soft">Save one at a time on Free.</span>
            ) : unsavedSelection.length === 0 ? (
              <span className="text-xs text-ink-soft">All selected leads are saved.</span>
            ) : unsavedSelection.length === 1 ? (
              <>
                <span className="text-xs text-ink-soft">1 left to save</span>
                <SaveLeadButton lead={unsavedSelection[0]} saved={false}
                  busy={savingIds.has(unsavedSelection[0].id)} onSave={handleSave} primary />
              </>
            ) : (
              <span className="text-center text-xs text-ink-soft">
                Save one at a time on Free.{' '}
                <Link href="/pricing#plan-pro" prefetch={false} target="_blank" rel="noopener noreferrer"
                  className="focus-signal inline-flex min-h-11 items-center gap-1 font-semibold text-forest underline underline-offset-2">
                  See Pro for bulk saves
                  <ArrowUpRight className="size-3.5" aria-hidden="true" />
                  <span className="sr-only"> (opens in a new tab)</span>
                </Link>
              </span>
            )}
            <button
              className="focus-signal flex min-h-11 items-center gap-1.5 rounded-full px-2 text-xs font-semibold text-forest hover:underline"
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
              className="focus-signal flex size-11 items-center justify-center rounded-full text-stone transition-colors hover:bg-paper-2 hover:text-ink"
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
