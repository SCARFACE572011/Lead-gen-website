'use client'

import { useEffect, useId, useRef, useState } from 'react'
import { MapPin, ArrowRight } from 'lucide-react'
import { track } from '@/lib/analytics'
import { rememberPreview } from '@/lib/previewHandoff'
import { OVERTURE_ATTRIBUTION_URL } from '@/lib/providers/overturePilotCoverage'
import { LEAD_CATEGORIES } from '@/types/lead'
import backdrop from '@/components/marketing/SeasonalBackdrop.module.css'

type SearchPreview = {
  locationLabel: string
  leads: { businessName: string; category: string; websiteListed: boolean }[]
}

type SearchOutcome =
  | { kind: 'preview'; destination: string; preview: SearchPreview }
  | { kind: 'signup_required'; destination: string }

function accountLink(page: 'signup' | 'login', destination: string) {
  return `/${page}?${new URLSearchParams({ redirectTo: destination })}`
}

export function HeroSearchWidget({
  webDesignLanding = false,
  initialWebsiteUnlisted = false,
  variant = 'compact',
}: {
  webDesignLanding?: boolean
  initialWebsiteUnlisted?: boolean
  variant?: 'panel' | 'compact'
}) {
  const hasLabels = variant === 'panel'
  const fieldId = useId()
  const locationInput = useRef<HTMLInputElement>(null)
  const outcomeHeading = useRef<HTMLHeadingElement>(null)
  const pendingSearch = useRef(false)
  const [location, setLocation] = useState('')
  const [category, setCategory] = useState('')
  const [websiteUnlisted, setWebsiteUnlisted] = useState(webDesignLanding && initialWebsiteUnlisted)
  const [locationError, setLocationError] = useState('')
  const [searchError, setSearchError] = useState<{ message: string; destination?: string } | null>(null)
  const [pending, setPending] = useState(false)
  const [outcome, setOutcome] = useState<SearchOutcome | null>(null)
  const needsEdit = searchError !== null && !searchError.destination
  const entryPage = webDesignLanding ? 'web_design_leads' : 'home'

  useEffect(() => {
    if (outcome) outcomeHeading.current?.focus()
  }, [outcome])

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (pendingSearch.current || needsEdit) return
    const query = location.trim()
    if (query.length < 2) {
      setLocationError('Enter a ZIP code, postal code, or city.')
      locationInput.current?.focus()
      return
    }
    setLocationError('')
    setSearchError(null)
    const field = /^\d{5}(-\d{4})?$/.test(query) ? 'zip' : 'location'
    const params = new URLSearchParams({ [field]: query })
    if (category) params.set('category', category)
    if (websiteUnlisted) params.set('websiteUnlisted', 'true')
    const destination = `/search?${params}`
    track('territory_search_setup', {
      location_type: field === 'zip' ? 'us_zip' : 'city_or_postal',
      category_selected: Boolean(category),
      entry_page: entryPage,
    })
    pendingSearch.current = true
    setPending(true)
    try {
      const response = await fetch('/api/leads/search/preview', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ location: query, category, websiteUnlisted: websiteUnlisted || undefined }),
      })
      const data = await response.json()
      if (response.ok) {
        const preview: SearchPreview = data
        track('territory_preview_completed', { entry_page: entryPage, found: preview.leads.length > 0 })
        if (preview.leads.length === 0) {
          const suggestion = websiteUnlisted
            ? 'Uncheck “Website unlisted” or try another area.'
            : category
              ? 'Choose “Any business” or try another area.'
              : 'Try a nearby ZIP code, postal code or city.'
          setSearchError({ message: `No matches here. ${suggestion} Your free preview is still available.` })
        } else {
          await rememberPreview(params.toString(), preview.leads)
          setOutcome({ kind: 'preview', destination, preview })
        }
      } else if (data.code === 'authenticated') {
        window.location.assign(destination)
      } else if (data.code === 'signup_required') {
        setOutcome({ kind: 'signup_required', destination })
      } else if (data.code === 'invalid_location') {
        setLocationError('We couldn’t find that area. Try a postal code or include the country.')
        locationInput.current?.focus()
      } else {
        const message = data.code === 'preview_in_progress'
          ? 'Your first search is already running. Give it a moment, then try again.'
          : 'Guest search is temporarily unavailable. Try again in a moment or continue with a free account.'
        setSearchError({ message, destination })
      }
    } catch {
      setSearchError({
        message: 'We couldn’t connect. Try again in a moment or continue with a free account.',
        destination,
      })
    } finally {
      pendingSearch.current = false
      setPending(false)
    }
  }

  if (outcome) {
    const preview = outcome.kind === 'preview' ? outcome.preview : null
    return (
      <section aria-labelledby={`${fieldId}-results`} className="overflow-hidden rounded-2xl border border-sand bg-paper text-ink shadow-card">
        <div className="flex items-start gap-3 border-b border-sand bg-paper-2 px-4 py-3 sm:px-5">
          <MapPin className="mt-1 size-4 shrink-0 text-signal" aria-hidden="true" />
          <h2 id={`${fieldId}-results`} ref={outcomeHeading} tabIndex={-1} className="min-w-0 scroll-mt-24 break-words font-display text-xl font-extrabold leading-snug">
            {preview ? `Search preview for ${preview.locationLabel}` : 'Continue with a free account'}
          </h2>
        </div>
        {preview && (
          <>
            <ul className="divide-y divide-sand px-4 sm:px-5">
              {preview.leads.map((lead, index) => (
                <li key={`${index}-${lead.businessName}`} className="grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-x-3 py-3">
                  <div className="min-w-0">
                    <p className="break-words font-semibold leading-snug">{lead.businessName}</p>
                    {lead.category && <p className="text-sm text-stone">{lead.category}</p>}
                  </div>
                  <span className="text-sm text-ink-soft">{lead.websiteListed ? 'Website listed' : 'Website unlisted'}</span>
                </li>
              ))}
            </ul>
            <p className="mx-4 pb-3 text-xs text-stone sm:mx-5">
              Listings from{' '}
              <a href={OVERTURE_ATTRIBUTION_URL} className="underline underline-offset-2">Overture Maps Foundation</a>.
              Website status reflects the directory listing.
            </p>
          </>
        )}
        <div className="border-t border-sand bg-paper-2 px-4 py-4 sm:px-5">
          <p className="mb-3 text-sm text-ink-soft">
            {preview?.leads.length
              ? 'Create an account to open these leads, save prospects, and run your next search.'
              : 'Create an account to keep searching. No credit card needed.'}
          </p>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
            <a
              href={accountLink('signup', outcome.destination)}
              onClick={() => track('territory_preview_signup_clicked', { entry_page: entryPage, preview_shown: Boolean(preview) })}
              className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-signal px-4 py-2 font-bold text-white hover:bg-signal-600"
            >
              Create free account <ArrowRight className="size-4 shrink-0" aria-hidden="true" />
            </a>
            <a href={accountLink('login', outcome.destination)} className="inline-flex min-h-11 items-center text-sm font-semibold text-signal underline underline-offset-4">Log in</a>
          </div>
        </div>
      </section>
    )
  }

  return (
    <form onSubmit={handleSubmit} className="w-full" aria-label={webDesignLanding ? 'Search your own area' : 'Find local leads'} aria-busy={pending}>
      <div className={hasLabels
        ? `${backdrop.searchSurface} rounded-2xl border border-sand bg-white p-3 sm:p-4`
        : 'rounded-2xl bg-white p-2 shadow-[0_20px_50px_-24px_rgba(23,19,14,0.5)] ring-1 ring-black/5'}>
        <div className="grid items-end gap-2 sm:grid-cols-[minmax(0,1fr)_auto]">
          <div className="min-w-0 sm:col-span-2">
            {hasLabels && <label htmlFor={`${fieldId}-location`} className="mb-1 block pl-0.5 text-sm font-bold text-ink">ZIP code, postal code, or city</label>}
            <div className="relative">
              <MapPin className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-signal" aria-hidden="true" />
              <input
                id={`${fieldId}-location`}
                ref={locationInput}
                type="text"
                maxLength={80}
                value={location}
                readOnly={pending}
                onChange={(e) => { setLocation(e.target.value); setLocationError(''); setSearchError(null) }}
                placeholder="90026 or London, UK"
                aria-label={hasLabels ? undefined : 'ZIP code, postal code, or city'}
                aria-invalid={locationError ? true : undefined}
                aria-describedby={locationError ? `${fieldId}-location-error` : undefined}
                className={`min-h-[52px] w-full rounded-xl bg-paper-2 pl-10 pr-3 text-base text-ink placeholder:text-stone focus:outline-none focus:ring-2 focus:ring-signal ${hasLabels ? 'border border-sand py-3' : 'border-0 py-3.5'}`}
              />
            </div>
          </div>

          {webDesignLanding && (
            <div className="sm:col-span-2">
              <label className="flex min-h-11 cursor-pointer items-center gap-2.5 rounded-xl bg-paper-2 px-3 py-2 text-ink has-checked:bg-signal-50">
                <input
                  type="checkbox"
                  checked={websiteUnlisted}
                  disabled={pending}
                  aria-labelledby={`${fieldId}-website-unlisted`}
                  aria-describedby={`${fieldId}-website-unlisted-help`}
                  onChange={(e) => { setWebsiteUnlisted(e.target.checked); setSearchError(null) }}
                  className="size-4 shrink-0 accent-signal"
                />
                <span className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                  <span id={`${fieldId}-website-unlisted`} className="text-sm font-semibold">Website unlisted</span>
                  <span id={`${fieldId}-website-unlisted-help`} className="text-xs text-ink-soft">Only listings without a website link</span>
                </span>
              </label>
            </div>
          )}

          <div className="min-w-0">
            {hasLabels && <label htmlFor={`${fieldId}-category`} className="mb-1 block pl-0.5 text-sm font-bold text-ink">Business type <span className="font-normal text-stone">(optional)</span></label>}
            <select
              id={`${fieldId}-category`}
              value={category}
              disabled={pending}
              onChange={(e) => { setCategory(e.target.value); setSearchError(null) }}
              aria-label={hasLabels ? undefined : 'Business category (optional)'}
              className={`min-h-[52px] w-full rounded-xl bg-paper-2 text-base text-ink focus:outline-none focus:ring-2 focus:ring-signal ${hasLabels ? 'border border-sand px-3 py-3' : 'border-0 px-4 py-3.5'}`}
            >
              <option value="">Any business</option>
              {LEAD_CATEGORIES.filter((c) => c !== 'Custom Keyword').map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
          </div>

          <button
            type="submit"
            disabled={pending || needsEdit}
            className={`group flex min-h-[52px] items-center justify-center gap-2 rounded-xl bg-signal py-3.5 text-base text-white hover:bg-signal-600 disabled:opacity-70 motion-safe:transition-all motion-safe:active:scale-[0.98] ${pending ? 'cursor-wait' : ''} ${hasLabels ? 'px-5 font-bold' : 'px-6 font-semibold'}`}
          >
            {pending ? 'Searching…' : 'Search my area'}
            <ArrowRight className="size-4 shrink-0 motion-safe:transition-transform motion-safe:group-hover:translate-x-0.5" aria-hidden="true" />
          </button>
        </div>
      </div>
      {locationError && (
        <p id={`${fieldId}-location-error`} role="alert" className="mt-2 inline-flex items-center rounded-lg bg-signal-50 px-3 py-1 text-sm font-medium text-signal-600">
          {locationError}
        </p>
      )}
      {searchError && (
        <div className="mt-2 rounded-lg bg-paper px-3 py-2 text-sm text-ink">
          <p role="alert">{searchError.message}</p>
          {searchError.destination && (
            <div className="flex flex-wrap gap-x-4">
              <a href={accountLink('signup', searchError.destination)} className="inline-flex min-h-11 items-center font-semibold text-signal underline underline-offset-4">Create free account</a>
              {webDesignLanding && <a href={accountLink('login', searchError.destination)} className="inline-flex min-h-11 items-center font-semibold text-signal underline underline-offset-4">Log in</a>}
            </div>
          )}
        </div>
      )}
      <p className={`mt-3 text-sm text-white/80 ${hasLabels ? '' : 'text-center sm:pl-2 sm:text-left'}`}>
        One free search preview without an account.
      </p>
    </form>
  )
}
