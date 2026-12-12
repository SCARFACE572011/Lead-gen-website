'use client'

import { useEffect, useId, useRef, useState } from 'react'
import { Loader2, X, ChevronDown, Check } from 'lucide-react'
import { cn } from '@/lib/utils'
import { SearchParams, LEAD_CATEGORIES } from '@/types/lead'
import { COUNTRIES, POPULAR_COUNTRIES, matchesCountry, countryName } from '@/lib/countries'
import { isOverturePilotUi } from '@/lib/providers/overturePilotCoverage'

interface SearchFiltersProps {
  onSearch: (params: SearchParams, checkWebsites: boolean) => void
  onBulkSearch?: (baseParams: Omit<SearchParams, 'zipCode'>, zips: string[]) => void
  isLoading: boolean
  initialValues?: Partial<SearchParams>
  searchMode: 'single' | 'bulk'
  onSearchModeChange: (mode: 'single' | 'bulk') => void
  maxBulkZips: number
  bulkEnabled: boolean
  initialWebsiteProspects?: boolean
  showExample?: boolean
}

const RADIUS_OPTIONS = [
  { value: 5, label: '5 miles' },
  { value: 10, label: '10 miles' },
  { value: 25, label: '25 miles' },
  { value: 50, label: '50 miles' },
  { value: 100, label: '100 miles' },
]

// International (km) radius options. 50 km is the Places API bias cap.
const RADIUS_KM_OPTIONS = [
  { value: 1, label: '1 km' },
  { value: 5, label: '5 km' },
  { value: 10, label: '10 km' },
  { value: 25, label: '25 km' },
  { value: 50, label: '50 km' },
]
const PILOT_RADIUS_KM_OPTIONS = [1, 2, 5, 10].map((value) => ({ value, label: `${value} km` }))

const COUNTRY_STORAGE_KEY = 'leadzip_country'
const US_ZIP_RE = /^\d{5}(-\d{4})?$/
const LOCATION_EXAMPLES: Record<string, string> = {
  AU: '2000 or Sydney',
  CA: 'M5V 2T6 or Toronto',
  DE: '10117 or Berlin',
  FR: '75001 or Paris',
  GB: 'SW1A 1AA or London',
  IN: '110001 or New Delhi',
  JP: '100-0001 or Tokyo',
  US: '90012 or Los Angeles',
}

const MIN_RATING_OPTIONS = [
  { value: 0, label: 'Any Rating' },
  { value: 3.0, label: '3.0+' },
  { value: 3.5, label: '3.5+' },
  { value: 4.0, label: '4.0+' },
  { value: 4.5, label: '4.5+' },
]

const MIN_REVIEWS_OPTIONS = [
  { value: 0, label: 'Any' },
  { value: 5, label: '5+' },
  { value: 10, label: '10+' },
  { value: 25, label: '25+' },
  { value: 50, label: '50+' },
  { value: 100, label: '100+' },
]

type WebsiteFilter = 'any' | 'has' | 'none' | 'unlisted'

const pilot = isOverturePilotUi()

interface Preset {
  id: string
  label: string
  description: string
  apply: () => Partial<FilterState>
}

interface FilterState {
  minRating: number
  minReviews: number
  websiteFilter: WebsiteFilter
  hasPhone: boolean
  excludeSaved: boolean
}

const PRESETS: Preset[] = [
  {
    id: 'no_website',
    label: 'No Website',
    description: 'Businesses with no online presence — ideal for web design agencies',
    apply: () => ({ websiteFilter: 'none' as WebsiteFilter, minRating: 0, minReviews: 0 }),
  },
  {
    id: 'needs_seo',
    label: 'Needs SEO',
    description: 'Has a website but needs search help — solid SEO agency targets',
    apply: () => ({ websiteFilter: 'has' as WebsiteFilter, minRating: 3.5, minReviews: 0 }),
  },
  {
    id: 'established',
    label: 'Established',
    description: 'Proven businesses with strong reviews — higher budgets',
    apply: () => ({ minRating: 4.0, minReviews: 25, websiteFilter: 'any' as WebsiteFilter }),
  },
  {
    id: 'high_volume',
    label: 'High Volume',
    description: 'Lots of reviews — busy, active businesses',
    apply: () => ({ minReviews: 50, minRating: 0, websiteFilter: 'any' as WebsiteFilter }),
  },
  {
    id: 'high_rated',
    label: 'Top Rated',
    description: '4.5+ stars — best-in-class local businesses',
    apply: () => ({ minRating: 4.5, minReviews: 0, websiteFilter: 'any' as WebsiteFilter }),
  },
]

const PILOT_PRESETS: Preset[] = [
  {
    id: 'unlisted',
    label: 'Website unlisted',
    description: 'Research businesses whose listing has no website link',
    apply: () => ({ websiteFilter: 'unlisted' }),
  },
  {
    id: 'has',
    label: 'Website listed',
    description: 'Find websites you can check for a redesign opportunity',
    apply: () => ({ websiteFilter: 'has' }),
  },
]

const FIRST_SEARCH_OPTIONS = [
  { value: 'any', label: 'Any business', hint: 'Pick one trade in an area you know and find a business worth saving.' },
  { value: 'unlisted', label: 'Website unlisted', hint: 'A listing can be missing a link. Check whether the business already has a site.' },
  { value: 'has', label: 'Website listed', hint: 'On your phone, see how easy it is to find a quote or booking link.' },
] as const

const inputClass =
  'w-full rounded-lg border border-sand bg-paper px-2.5 py-2 text-sm text-ink placeholder:text-stone focus:border-signal focus:outline-none focus:ring-2 focus:ring-signal/20 transition-all'

const selectClass =
  'w-full rounded-lg border border-sand bg-paper px-2.5 py-2 text-sm text-ink focus:border-signal focus:outline-none focus:ring-2 focus:ring-signal/20 transition-all appearance-none cursor-pointer'

const labelClass = 'mb-1 block text-xs font-semibold text-stone'

interface ToggleProps {
  checked: boolean
  onChange: (val: boolean) => void
  label: string
}

function Toggle({ checked, onChange, label }: ToggleProps) {
  return (
    <label className="flex cursor-pointer items-center justify-between gap-3 select-none">
      <span className="text-sm text-ink-soft">{label}</span>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className={cn(
          'relative inline-flex h-5 w-9 shrink-0 rounded-full border-2 border-transparent transition-colors duration-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-signal',
          checked ? 'bg-signal' : 'bg-sand'
        )}
      >
        <span
          className={cn(
            'pointer-events-none inline-block h-4 w-4 rounded-full bg-white shadow-sm transition-transform duration-200',
            checked ? 'translate-x-4' : 'translate-x-0'
          )}
        />
      </button>
    </label>
  )
}

// Compact searchable country dropdown. Popular markets pinned on top, then the
// full ISO list. Selection biases geocoding and persists in localStorage.
function CountrySelect({ value, onChange }: { value: string; onChange: (code: string) => void }) {
  const panelId = useId()
  const searchId = useId()
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const wrapRef = useRef<HTMLDivElement>(null)
  const buttonRef = useRef<HTMLButtonElement>(null)
  const searchRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (!open) return
    function onDocClick(e: MouseEvent) {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', onDocClick)
    searchRef.current?.focus()
    return () => document.removeEventListener('mousedown', onDocClick)
  }, [open])

  const q = query.trim()
  const popular = POPULAR_COUNTRIES.filter((c) => matchesCountry(c, q))
  const popularCodes = new Set(POPULAR_COUNTRIES.map((c) => c.code))
  const rest = COUNTRIES.filter((c) => !popularCodes.has(c.code) && matchesCountry(c, q))

  function select(code: string) {
    onChange(code)
    setOpen(false)
    setQuery('')
    buttonRef.current?.focus()
  }

  const optionClass = (code: string) =>
    cn(
      'flex min-h-11 w-full items-center justify-between gap-2 px-3 py-2 text-left text-sm transition-colors hover:bg-paper-2 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-signal',
      code === value ? 'font-semibold text-signal' : 'text-ink-soft'
    )
  const displayValue = value ? countryName(value) : 'Any country'

  return (
    <div ref={wrapRef} className="relative min-w-0" onBlur={(event) => {
      if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false)
    }} onKeyDown={(event) => {
      if (event.key !== 'Escape' || !open) return
      event.preventDefault()
      setOpen(false)
      buttonRef.current?.focus()
    }}>
      <span className={labelClass}>Country</span>
      <button
        ref={buttonRef}
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        aria-label={`Country, ${displayValue}`}
        className="flex min-h-11 w-full items-center justify-between gap-2 rounded-xl border border-sand bg-card px-3 py-2.5 text-left text-sm font-medium text-ink transition-colors hover:bg-paper-2 focus:border-signal focus:outline-none focus:ring-2 focus:ring-signal/20"
      >
        <span className="truncate">{displayValue}</span>
        <ChevronDown className={cn('h-3.5 w-3.5 shrink-0 text-stone motion-safe:transition-transform', open && 'rotate-180')} aria-hidden="true" />
      </button>

      {open && (
        <div
          id={panelId}
          className="absolute right-0 top-full z-30 mt-1 w-64 max-w-[calc(100vw-4rem)] rounded-xl border border-sand bg-card shadow-lg"
        >
          <div className="border-b border-sand p-2">
            <label htmlFor={searchId} className="sr-only">Search countries</label>
            <input
              id={searchId}
              ref={searchRef}
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(event) => {
                if (event.key !== 'Enter') return
                event.preventDefault()
                const onlyMatch = [...popular, ...rest]
                if (onlyMatch.length === 1) select(onlyMatch[0].code)
              }}
              placeholder="Search countries"
              className="min-h-11 w-full rounded-lg border border-sand bg-card px-2.5 py-1.5 text-base text-ink placeholder:text-stone focus:border-signal focus:outline-none focus:ring-2 focus:ring-signal/20 sm:text-sm"
            />
          </div>
          <div className="max-h-64 overflow-y-auto py-1">
            {!q && (
              <button type="button" aria-pressed={!value} onClick={() => select('')} className={optionClass('')}>
                Any country
                {!value && <Check className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />}
              </button>
            )}
            {popular.length > 0 && (
              <>
                <p className="px-3 pb-1 pt-1.5 text-xs font-semibold uppercase tracking-wide text-stone">
                  Popular
                </p>
                {popular.map((c) => (
                  <button key={c.code} type="button" aria-pressed={c.code === value} onClick={() => select(c.code)} className={optionClass(c.code)}>
                    <span>{c.name}</span>
                    {c.code === value && <Check className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />}
                  </button>
                ))}
              </>
            )}
            {rest.length > 0 && (
              <>
                <p className="px-3 pb-1 pt-2 text-xs font-semibold uppercase tracking-wide text-stone">
                  All countries
                </p>
                {rest.map((c) => (
                  <button key={c.code} type="button" aria-pressed={c.code === value} onClick={() => select(c.code)} className={optionClass(c.code)}>
                    <span>{c.name}</span>
                    {c.code === value && <Check className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />}
                  </button>
                ))}
              </>
            )}
            {popular.length === 0 && rest.length === 0 && (
              <p className="px-3 py-2 text-sm text-stone">No countries match</p>
            )}
          </div>
        </div>
      )}
    </div>
  )
}

export function SearchFilters({
  onSearch,
  onBulkSearch,
  isLoading,
  initialValues,
  searchMode,
  onSearchModeChange,
  maxBulkZips,
  bulkEnabled,
  initialWebsiteProspects = false,
  showExample = false,
}: SearchFiltersProps) {
  const [locationInput, setLocationInput] = useState(
    initialValues?.location ?? initialValues?.zipCode ?? ''
  )
  const [locationError, setLocationError] = useState('')
  const [country, setCountry] = useState(initialValues?.countryCode?.toUpperCase() ?? (initialValues?.location || (pilot && !initialValues?.zipCode) ? '' : 'US'))
  const [bulkZips, setBulkZips] = useState<string[]>([])
  const [bulkInput, setBulkInput] = useState('')
  const [bulkZipError, setBulkZipError] = useState('')

  const [radiusMiles, setRadiusMiles] = useState(initialValues?.radiusMiles ?? 25)
  const [exactZip, setExactZip] = useState(initialValues?.exactZip ?? pilot)
  const [radiusKm, setRadiusKm] = useState(initialValues?.radiusKm ?? (pilot ? 2 : 10))
  const [category, setCategory] = useState(initialValues?.category ?? '')
  const [websiteProspects, setWebsiteProspects] = useState(initialWebsiteProspects && !initialValues?.websiteUnlisted && !initialValues?.noWebsite)
  const [keyword, setKeyword] = useState(initialValues?.keyword ?? '')
  const [keywordError, setKeywordError] = useState('')
  const [minRating, setMinRating] = useState(pilot ? 0 : initialValues?.minRating ?? 0)
  const [minReviews, setMinReviews] = useState(pilot ? 0 : initialValues?.minReviews ?? 0)
  const [websiteFilter, setWebsiteFilter] = useState<WebsiteFilter>(() => {
    if (initialValues?.hasWebsite) return 'has'
    if (pilot && (initialValues?.websiteUnlisted || initialValues?.noWebsite)) return 'unlisted'
    if (initialValues?.noWebsite) return 'none'
    return 'any'
  })
  const [hasPhone, setHasPhone] = useState(initialValues?.hasPhone ?? false)
  const [excludeSaved, setExcludeSaved] = useState(initialValues?.excludeSaved ?? false)
  const [activePreset, setActivePreset] = useState<string | null>(null)
  const [advancedOpen, setAdvancedOpen] = useState(initialValues?.category === 'Custom Keyword')

  // An explicit search link takes precedence over the last-used country.
  useEffect(() => {
    if (initialValues?.countryCode || initialValues?.zipCode || initialValues?.location) return
    try {
      const stored = localStorage.getItem(COUNTRY_STORAGE_KEY)
      if (stored !== null && /^(?:[A-Z]{2})?$/.test(stored)) {
        // eslint-disable-next-line react-hooks/set-state-in-effect
        setCountry(stored)
      }
    } catch { /* ignore */ }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  function handleCountryChange(code: string) {
    setCountry(code)
    setLocationError('')
    try { localStorage.setItem(COUNTRY_STORAGE_KEY, code) } catch { /* ignore */ }
  }

  const trimmedLocation = locationInput.trim()
  const isUSZip = (country === 'US' || !country) && US_ZIP_RE.test(trimmedLocation)
  const zipStyle = isUSZip || (country === 'US' && /^[\d-]*$/.test(trimmedLocation))
  const locationExample = LOCATION_EXAMPLES[country] ?? (!country ? 'SW1A 1AA or London' : '')
  const radiusKmOptions = pilot ? PILOT_RADIUS_KM_OPTIONS : RADIUS_KM_OPTIONS
  const showWebsiteChoice = showExample && pilot && searchMode === 'single' && !websiteProspects
  const websiteChoiceId = useId()
  const offerUnlisted = !websiteProspects
  const presets = (pilot ? PILOT_PRESETS : PRESETS).filter(
    ({ id }) => offerUnlisted || (id !== 'unlisted' && id !== 'no_website')
  )
  const websiteOptions: WebsiteFilter[] = ['any', 'has']
  if (offerUnlisted) websiteOptions.push(pilot ? 'unlisted' : 'none')

  function applyPreset(preset: Preset) {
    if (pilot ? websiteFilter === preset.id : activePreset === preset.id) {
      // Deselect
      setActivePreset(null)
      setMinRating(0)
      setMinReviews(0)
      setWebsiteFilter('any')
      return
    }
    setActivePreset(preset.id)
    const state = preset.apply()
    if (state.minRating !== undefined) setMinRating(state.minRating)
    if (state.minReviews !== undefined) setMinReviews(state.minReviews)
    if (state.websiteFilter !== undefined) setWebsiteFilter(state.websiteFilter)
  }

  function buildFilterParams(): Partial<SearchParams> {
    return {
      minRating: !pilot && minRating > 0 ? minRating : undefined,
      minReviews: !pilot && minReviews > 0 ? minReviews : undefined,
      hasWebsite: websiteFilter === 'has' ? true : undefined,
      noWebsite: !pilot && websiteFilter === 'none' ? true : undefined,
      websiteUnlisted: websiteFilter === 'unlisted' ? true : undefined,
      hasPhone: hasPhone || undefined,
      excludeSaved: excludeSaved || undefined,
    }
  }

  function addBulkZip() {
    const zip = bulkInput.trim()
    if (!zip) return
    if (!/^\d{5}$/.test(zip)) { setBulkZipError('Enter a valid 5-digit ZIP code'); return }
    if (bulkZips.includes(zip)) { setBulkZipError('ZIP already added'); return }
    if (bulkZips.length >= maxBulkZips) { setBulkZipError(`Your plan allows up to ${maxBulkZips} ZIPs`); return }
    setBulkZips((prev) => [...prev, zip])
    setBulkInput('')
    setBulkZipError('')
  }

  function removeBulkZip(zip: string) {
    setBulkZips((prev) => prev.filter((z) => z !== zip))
  }

  function handleBulkKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'Enter' || e.key === ',') { e.preventDefault(); addBulkZip() }
    else if (e.key === 'Backspace' && bulkInput === '' && bulkZips.length > 0) removeBulkZip(bulkZips[bulkZips.length - 1])
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    const filters = buildFilterParams()
    if (category === 'Custom Keyword' && !keyword.trim()) {
      setAdvancedOpen(true)
      setKeywordError('Enter a business name or service to search for.')
      return
    }

    if (searchMode === 'bulk') {
      if (bulkZips.length === 0) { setBulkZipError('Add at least one ZIP code'); return }
      onBulkSearch?.({ radiusMiles, exactZip: pilot && exactZip || undefined, category, keyword: keyword.trim() || undefined, ...filters }, bulkZips)
      return
    }

    const input = trimmedLocation
    if (!input) { setLocationError('Enter a postal code or a city'); return }
    const checkWebsites = websiteProspects

    // US ZIP fast path — identical params to the original ZIP-only search
    if (isUSZip) {
      setLocationError('')
      onSearch({ zipCode: input.slice(0, 5), radiusMiles, exactZip: pilot && exactZip || undefined, category, keyword: keyword.trim() || undefined, ...filters }, checkWebsites)
      return
    }

    if (country === 'US' && /^[\d-]+$/.test(input)) {
      setLocationError('Enter a valid 5-digit ZIP code or a city name')
      return
    }
    if (input.length < 2) { setLocationError('Enter a postal code or a city, such as Berlin'); return }

    setLocationError('')
    onSearch({
      zipCode: '',
      location: input,
      countryCode: country || undefined,
      radiusKm,
      radiusMiles: Math.round(radiusKm * 0.621371 * 100) / 100,
      category,
      keyword: keyword.trim() || undefined,
      ...filters,
    }, checkWebsites)
  }

  const advancedFilterCount = [
    keyword.trim().length > 0,
    minRating > 0,
    minReviews > 0,
    !showWebsiteChoice && websiteFilter !== 'any',
    hasPhone,
    excludeSaved,
  ].filter(Boolean).length

  return (
    <form onSubmit={handleSubmit} noValidate>
      <div className="rounded-2xl border border-sand bg-card p-3.5 sm:p-4">
          <div className="grid items-end gap-2.5 min-[360px]:grid-cols-[minmax(0,0.95fr)_minmax(0,1.05fr)] lg:grid-cols-[minmax(0,1.45fr)_minmax(0,0.85fr)_minmax(0,1.15fr)_auto]">
            {searchMode === 'single' ? (
              <div className="col-span-full min-w-0 lg:col-span-1">
                <div className="min-w-0">
                  <label htmlFor="locationInput" className={labelClass}>
                    Location
                  </label>
                  <input
                    id="locationInput"
                    type="text"
                    required
                    aria-invalid={Boolean(locationError)}
                    aria-describedby={locationError ? 'location-input-error' : undefined}
                    value={locationInput}
                    onChange={(e) => { setLocationInput(e.target.value); if (locationError) setLocationError('') }}
                    placeholder={locationExample ? `e.g. ${locationExample}` : "ZIP, postal code or city"}
                    maxLength={80}
                    className={cn(inputClass, 'min-h-11 min-w-0 py-2.5 text-base font-semibold sm:text-sm', locationError && 'border-red-400 ring-2 ring-red-400/20')}
                  />
                </div>
                {locationError && <p id="location-input-error" role="alert" className="text-sm text-red-700 md:col-span-2">{locationError}</p>}
              </div>
            ) : (
              <div className="col-span-full lg:col-span-1">
                <label htmlFor="bulkZipInput" className={labelClass}>
                  U.S. ZIP codes <span className="text-signal">*</span>
                </label>
                <div
                  className={cn(
                    'flex min-h-[42px] cursor-text flex-wrap items-center gap-1.5 rounded-xl border bg-card px-2 py-1.5 focus-within:border-signal focus-within:ring-2 focus-within:ring-signal/20',
                    bulkZipError ? 'border-red-400' : 'border-sand'
                  )}
                  onClick={() => (document.getElementById('bulkZipInput') as HTMLInputElement)?.focus()}
                >
                  {bulkZips.map((zip) => (
                    <span key={zip} className="inline-flex items-center gap-1 rounded-full bg-signal-50 px-2 py-0.5 font-mono text-xs font-medium text-signal-600">
                      {zip}
                      <button type="button" onClick={() => removeBulkZip(zip)} aria-label={`Remove ZIP ${zip}`}>
                        <X className="h-3 w-3" aria-hidden="true" />
                      </button>
                    </span>
                  ))}
                  <input
                    id="bulkZipInput"
                    type="text"
                    inputMode="numeric"
                    value={bulkInput}
                    onChange={(e) => { setBulkInput(e.target.value.replace(/[^\d]/g, '').slice(0, 5)); if (bulkZipError) setBulkZipError('') }}
                    onKeyDown={handleBulkKeyDown}
                    onBlur={() => { if (bulkInput.length === 5) addBulkZip() }}
                    placeholder={bulkZips.length === 0 ? 'Type ZIP, press Enter' : ''}
                    className="min-w-[140px] flex-1 border-none bg-transparent text-sm font-mono text-ink outline-none placeholder:font-sans placeholder:text-stone"
                  />
                  <span className="ml-auto shrink-0 px-1 font-mono text-xs text-stone">{bulkZips.length}/{maxBulkZips}</span>
                </div>
                {bulkZipError && <p role="alert" className="mt-1 text-xs text-red-600">{bulkZipError}</p>}
              </div>
            )}

            <div className="min-w-0">
              <label htmlFor="category" className={labelClass}>Business type</label>
              <div className="relative">
                <select id="category" value={category} onChange={(e) => {
                  setCategory(e.target.value)
                  if (e.target.value === 'Custom Keyword') setAdvancedOpen(true)
                }} className={cn(selectClass, 'h-11 px-2.5 pr-6 text-[13px] font-semibold sm:text-sm')}>
                  <option value="">All businesses</option>
                  {LEAD_CATEGORIES.map((cat) => <option key={cat} value={cat}>{cat}</option>)}
                </select>
                <ChevronIcon />
              </div>
            </div>

            <div className="min-w-0">
              <label htmlFor="search-goal" className={labelClass}>Search for</label>
              <div className="relative">
                <select id="search-goal" value={searchMode === 'single' && websiteProspects ? 'websites' : 'all'}
                  disabled={searchMode === 'bulk'} onChange={(event) => {
                    const checks = event.target.value === 'websites'
                    if (checks && (websiteFilter === 'unlisted' || websiteFilter === 'none')) {
                      setWebsiteFilter('any')
                      setActivePreset(null)
                    }
                    setWebsiteProspects(checks)
                  }}
                  className={cn(selectClass, 'h-11 px-2 pr-5 text-xs font-semibold disabled:opacity-70 sm:px-2.5 sm:pr-6 sm:text-sm')}>
                  <option value="websites">Website checks</option>
                  <option value="all">All leads</option>
                </select>
                <ChevronIcon />
              </div>
            </div>

            {showWebsiteChoice && (
              <fieldset className="col-span-full min-w-0 lg:order-last" aria-describedby={websiteChoiceId}>
                <legend className="sr-only">Website filter (optional)</legend>
                <div className="grid min-w-0 gap-2 lg:grid-cols-[auto_minmax(0,1fr)] lg:items-center lg:gap-4">
                  <div className="grid min-w-0 grid-cols-3 gap-1 rounded-xl bg-paper-2 p-1">
                    {FIRST_SEARCH_OPTIONS.map(({ value, label }) => (
                      <label key={value} className="relative min-w-0 cursor-pointer">
                        <input
                          className="peer absolute inset-0 size-full cursor-pointer opacity-0"
                          name="listing-website"
                          type="radio"
                          value={value}
                          checked={websiteFilter === value}
                          onChange={() => { setWebsiteFilter(value); setActivePreset(null) }}
                        />
                        <span className="flex h-full min-h-11 items-center justify-center rounded-lg px-1 text-center text-xs font-semibold leading-tight text-ink-soft peer-hover:underline peer-checked:bg-forest peer-checked:text-white peer-focus-visible:outline-3 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-signal sm:px-3">
                          {label}
                        </span>
                      </label>
                    ))}
                  </div>
                  <p id={websiteChoiceId} role="status" className="text-sm leading-snug text-ink-soft">
                    {FIRST_SEARCH_OPTIONS.find(({ value }) => value === websiteFilter)?.hint}
                  </p>
                </div>
              </fieldset>
            )}

            <button
              type="submit"
              disabled={isLoading}
              className="col-span-full flex min-h-11 items-center justify-center gap-2 rounded-lg bg-signal px-3.5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-signal-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-signal focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60 lg:col-span-1"
            >
              {isLoading ? (
                <><Loader2 className="h-4 w-4 shrink-0 motion-safe:animate-spin" aria-hidden="true" />Searching…</>
              ) : (
                searchMode === 'bulk' ? `Search ${bulkZips.length || ''} ZIP${bulkZips.length === 1 ? '' : 's'}` : 'Find leads'
              )}
            </button>
          </div>

          <div className="mt-1 flex items-center justify-between gap-2">
            <p className="text-xs text-stone">
              {searchMode === 'bulk' ? `${bulkZips.length} of ${maxBulkZips} ZIPs`
                : zipStyle ? pilot && exactZip ? 'ZIP code only' : `${radiusMiles} miles`
                : `${radiusKm} km`}{searchMode === 'single' && country && country !== 'US' ? ` · ${countryName(country)}` : ''}
            </p>
            <button type="button" onClick={() => setAdvancedOpen((open) => !open)} aria-expanded={advancedOpen} aria-controls="advanced-lead-filters"
              className="focus-signal inline-flex min-h-11 items-center gap-1.5 rounded-md px-1 text-xs font-semibold text-forest">
              <ChevronDown className={cn('size-3', !advancedOpen && '-rotate-90')} aria-hidden="true" />
              More filters{advancedFilterCount > 0 && ` (${advancedFilterCount})`}
            </button>
          </div>
          {showExample && pilot && searchMode === 'single' && !trimmedLocation && !category && !advancedFilterCount && (
            <div className="border-t border-sand text-sm text-ink-soft">
              Need a starting point?{' '}
              <button type="button" className="focus-signal min-h-11 rounded-sm font-semibold text-forest underline underline-offset-4"
                onClick={() => {
                  setCountry('US')
                  setLocationInput('18901')
                  setLocationError('')
                  setExactZip(true)
                  setCategory('Roofing')
                  document.getElementById('locationInput')?.focus()
                }}>
                Fill in Roofing, ZIP 18901
              </button>
            </div>
          )}
          {advancedOpen && (
            <div id="advanced-lead-filters" className="grid gap-4 border-t border-sand pt-4 sm:grid-cols-2 lg:grid-cols-4">
              <div className="flex flex-wrap items-center gap-2 sm:col-span-2 lg:col-span-4">
                <span className="text-xs font-semibold text-stone">Territories</span>
          <div className="inline-flex items-center rounded-xl border border-sand bg-paper-2 p-1" aria-label="Search mode">
            <button
              type="button"
              onClick={() => onSearchModeChange('single')}
              aria-pressed={searchMode === 'single'}
              className={cn(
                'min-h-10 rounded-lg px-3 py-1.5 text-xs font-semibold transition-all',
                searchMode === 'single' ? 'bg-card text-ink shadow-sm' : 'text-stone hover:text-ink'
              )}
            >
              One territory
            </button>
            <button
              type="button"
              onClick={() => {
                if (bulkEnabled) onSearchModeChange('bulk')
                else window.location.href = '/pricing'
              }}
              aria-pressed={searchMode === 'bulk'}
              title={bulkEnabled ? `Search up to ${maxBulkZips} ZIPs at once` : 'Bulk ZIP search is included with Pro and Agency'}
              className={cn(
                'min-h-10 rounded-lg px-3 py-1.5 text-xs font-semibold transition-all',
                searchMode === 'bulk' ? 'bg-card text-ink shadow-sm' : 'text-stone hover:text-ink',
                !bulkEnabled && 'text-signal'
              )}
            >
              {bulkEnabled ? 'Multiple ZIPs' : 'Bulk · Pro'}
            </button>
          </div>
              </div>
              {searchMode === 'single' && <CountrySelect value={country} onChange={handleCountryChange} />}
            <div className="min-w-0">
              <label htmlFor="radius" className={labelClass}>{pilot && (zipStyle || searchMode === 'bulk') ? 'Search area' : 'Radius'}</label>
              <div className="relative">
                {zipStyle || searchMode === 'bulk' ? (
                  <select id="radius" value={pilot && exactZip ? 'zip' : radiusMiles} onChange={(e) => {
                    const selected = e.target.value
                    setExactZip(selected === 'zip')
                    if (selected !== 'zip') setRadiusMiles(Number(selected))
                  }} className={cn(selectClass, 'min-h-11 py-2.5')}>
                    {pilot && <option value="zip">ZIP code only</option>}
                    {RADIUS_OPTIONS.map((opt) => <option key={opt.value} value={opt.value}>{opt.label}</option>)}
                    {!RADIUS_OPTIONS.some((opt) => opt.value === radiusMiles) && <option value={radiusMiles}>{radiusMiles} miles</option>}
                  </select>
                ) : (
                  <select id="radius" value={radiusKm} onChange={(e) => setRadiusKm(Number(e.target.value))} className={cn(selectClass, 'min-h-11 py-2.5')}>
                    {radiusKmOptions.map((opt) => <option key={opt.value} value={opt.value}>{opt.label}</option>)}
                    {!radiusKmOptions.some((opt) => opt.value === radiusKm) && <option value={radiusKm}>{radiusKm} km</option>}
                  </select>
                )}
                <ChevronIcon />
              </div>
            </div>

              <div>
                <label htmlFor="keyword" className={labelClass}>Keyword <span className="font-normal normal-case text-stone">(optional)</span></label>
                <input id="keyword" type="text" value={keyword} onChange={(e) => { setKeyword(e.target.value); setKeywordError('') }} placeholder="e.g. business name or service" className={inputClass} aria-invalid={Boolean(keywordError)} aria-describedby={keywordError ? 'lead-keyword-error' : undefined} />
                {keywordError && <p id="lead-keyword-error" role="alert" className="mt-1 text-sm text-red-700">{keywordError}</p>}
              </div>
              {!pilot && <><div>
                <label htmlFor="minRating" className={labelClass}>Minimum rating</label>
                <div className="relative">
                  <select id="minRating" value={minRating} onChange={(e) => { setMinRating(Number(e.target.value)); setActivePreset(null) }} className={selectClass}>
                    {MIN_RATING_OPTIONS.map((opt) => <option key={opt.value} value={opt.value}>{opt.label}</option>)}
                  </select>
                  <ChevronIcon />
                </div>
              </div>
              <div>
                <label htmlFor="minReviews" className={labelClass}>Minimum reviews</label>
                <div className="relative">
                  <select id="minReviews" value={minReviews} onChange={(e) => { setMinReviews(Number(e.target.value)); setActivePreset(null) }} className={selectClass}>
                    {MIN_REVIEWS_OPTIONS.map((opt) => <option key={opt.value} value={opt.value}>{opt.label}</option>)}
                  </select>
                  <ChevronIcon />
                </div>
              </div></>}
              {!showWebsiteChoice && <>
              <div>
                <p className={labelClass}>Website</p>
                <div className="flex overflow-hidden rounded-xl border border-sand bg-card text-xs font-medium">
                  {websiteOptions.map((opt) => (
                    <button
                      key={opt}
                      type="button"
                      aria-pressed={websiteFilter === opt}
                      onClick={() => { setWebsiteFilter(opt); setActivePreset(null) }}
                      className={cn(
                        'flex-1 px-2 py-2 transition-colors',
                        websiteFilter === opt ? 'bg-signal text-white' : 'text-stone hover:bg-paper'
                      )}
                    >
                      {opt === 'any' ? 'Any' : opt === 'has' ? 'Listed' : opt === 'unlisted' ? 'Unlisted' : 'No site'}
                    </button>
                  ))}
                </div>
              </div>
              <div className="flex flex-wrap gap-2 sm:col-span-2 lg:col-span-4">
            {presets.map((preset) => (
              <button
                key={preset.id}
                type="button"
                title={preset.description}
                  aria-pressed={pilot ? websiteFilter === preset.id : activePreset === preset.id}
                onClick={() => applyPreset(preset)}
                className={cn(
                  'min-h-11 rounded-full border px-3 text-xs font-medium transition-colors sm:min-h-9',
                  (pilot ? websiteFilter === preset.id : activePreset === preset.id)
                    ? 'border-signal bg-signal text-white'
                    : 'border-sand bg-card text-ink-soft hover:border-signal hover:text-signal'
                )}
              >
                {preset.label}
              </button>
            ))}
              </div>
              </>}
              <div className="space-y-3 sm:col-span-2 lg:col-span-4 lg:flex lg:items-center lg:gap-8 lg:space-y-0">
                <Toggle checked={hasPhone} onChange={setHasPhone} label="Only leads with a phone" />
                <Toggle checked={excludeSaved} onChange={setExcludeSaved} label="Hide leads already saved" />
              </div>
            </div>
          )}
      </div>
    </form>
  )
}

function ChevronIcon() {
  return (
    <div className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2">
      <svg className="h-4 w-4 text-stone" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
      </svg>
    </div>
  )
}
