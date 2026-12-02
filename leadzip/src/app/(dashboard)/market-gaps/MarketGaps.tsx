'use client'

import { useState, useEffect, type FormEvent } from 'react'
import Link from 'next/link'
import { BarChart3, AlertCircle, Loader2, ArrowRight } from 'lucide-react'
import type { Country } from '@/lib/countries'
import { cn } from '@/lib/utils'
import { OVERTURE_ATTRIBUTION_URL, OVERTURE_LICENSE_URL } from '@/lib/providers/overturePilotCoverage'
import type { CategoryGap } from '@/app/api/leads/market-gaps/route'

const HISTORY_KEY = 'leadzip_search_history'

interface GapResult {
  zipCode: string
  location?: string
  countryCode?: string
  locationLabel: string
  radiusMiles: number
  radiusKm?: number
  categories: CategoryGap[]
  limitedCoverage?: boolean
  coverageNote?: string
  partialData?: boolean
  rankedByOpportunity: boolean
  sourceLicenses?: Record<string, string>
}

interface MarketGapsProps {
  countries: Country[]
  initialLocation?: string
  initialCountryCode?: string
}

function leadSearchHref(result: GapResult, category?: string) {
  const query = new URLSearchParams({ radius: String(result.radiusMiles) })
  if (result.zipCode) query.set('zip', result.zipCode)
  else if (result.location) query.set('location', result.location)
  if (result.countryCode) query.set('country', result.countryCode)
  if (result.radiusKm) query.set('radiusKm', String(result.radiusKm))
  if (category) query.set('category', category)
  return `/search?${query.toString()}`
}

function OpportunityMeter({ value }: { value: number }) {
  const color = value >= 60 ? 'bg-signal' : value >= 35 ? 'bg-amber-500' : 'bg-stone/40'
  return (
    <div className="flex min-w-28 items-center gap-2" role="meter" aria-label="Opportunity score" aria-valuemin={0} aria-valuemax={100} aria-valuenow={value}>
      <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-sand" aria-hidden="true">
        <div className={cn('h-full rounded-full', color)} style={{ width: `${Math.min(value, 100)}%` }} />
      </div>
      <span className="w-8 text-right font-mono text-sm font-bold text-ink" aria-hidden="true">{value}</span>
    </div>
  )
}

export default function MarketGaps({ countries, initialLocation = '', initialCountryCode = '' }: MarketGapsProps) {
  const [query, setQuery] = useState({ location: initialLocation, countryCode: initialCountryCode })
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [result, setResult] = useState<GapResult | null>(null)

  useEffect(() => {
    if (initialLocation) return
    try {
      const history = JSON.parse(localStorage.getItem(HISTORY_KEY) ?? '[]') as { zipCode?: string; countryCode?: string }[]
      const last = history.find((entry) => entry.zipCode?.trim())
      if (last?.zipCode) {
        // eslint-disable-next-line react-hooks/set-state-in-effect
        setQuery({ location: last.zipCode, countryCode: last.countryCode ?? '' })
      }
    } catch { /* Ignore unavailable or invalid local history. */ }
  }, [initialLocation])

  async function analyze(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (loading) return
    const location = query.location.trim()
    if (location.length < 2) {
      setError('Enter a ZIP code, postal code, or city.')
      return
    }
    setLoading(true)
    setError(null)
    try {
      const response = await fetch('/api/leads/market-gaps', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ location, countryCode: query.countryCode || undefined }),
      })
      const data = await response.json().catch(() => null)
      if (!response.ok || !data) throw new Error(data?.error ?? 'The analysis did not complete. Try again in a moment.')
      setResult(data as GapResult)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'The analysis did not complete.')
    } finally {
      setLoading(false)
    }
  }

  const controlClass = 'focus-signal min-h-11 w-full rounded-xl border border-sand bg-paper-2 px-3 py-2 text-base text-ink sm:text-sm'
  const noMatches = result?.categories.every((category) => !category.error && category.total === 0)
  const hasListings = result?.categories.some((category) => !category.error && category.total > 0)
  const hasReviewMetrics = result?.categories.some((category) => category.weakRatingPct !== null)
  const radius = result?.radiusKm != null ? `${result.radiusKm} km` : `${result?.radiusMiles} miles`

  return (
    <div className="min-h-screen bg-paper">
      <div className="mx-auto max-w-[1100px] px-4 py-6 sm:px-6 sm:py-8">
        <div className="mb-6">
          <h1 className="font-display text-2xl font-extrabold tracking-tight text-ink">Market gaps</h1>
          <p className="mt-1.5 max-w-[65ch] text-sm leading-relaxed text-ink-soft">
            Compare six local business types by listing count and how often a website is on file. Use the comparison to choose a business type to research in Find Leads.
          </p>
        </div>

        <form
          onSubmit={analyze}
          aria-label="Compare local business types"
          className="mb-6 grid grid-cols-1 gap-3 rounded-2xl border border-sand bg-card p-4 sm:grid-cols-[minmax(0,1fr)_minmax(9rem,0.65fr)] sm:items-end lg:grid-cols-[minmax(0,1fr)_minmax(9rem,0.65fr)_auto]"
        >
          <div className="min-w-0">
            <label htmlFor="market-location" className="mb-1.5 block text-sm font-semibold text-ink">ZIP, postal code, or city</label>
            <input
              id="market-location"
              name="location"
              type="text"
              required
              maxLength={160}
              placeholder="e.g. 18901 or Toronto"
              aria-describedby="market-location-help"
              autoComplete="off"
              spellCheck={false}
              value={query.location}
              onChange={(event) => setQuery({ ...query, location: event.target.value })}
              className={controlClass}
            />
          </div>
          <div className="min-w-0">
            <label htmlFor="market-country" className="mb-1.5 block text-sm font-semibold text-ink">Country</label>
            <select
              id="market-country"
              name="country"
              autoComplete="off"
              value={query.countryCode}
              onChange={(event) => setQuery({ ...query, countryCode: event.target.value })}
              className={controlClass}
            >
              <option value="">Any country</option>
              {countries.map(({ code, name }) => <option key={code} value={code}>{name}</option>)}
            </select>
          </div>
          <button
            type="submit"
            disabled={loading}
            className="focus-signal inline-flex min-h-11 items-center justify-center gap-2 rounded-full bg-signal px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-signal-600 disabled:cursor-not-allowed disabled:opacity-65 motion-reduce:transition-none sm:justify-self-start"
          >
            {loading ? <Loader2 aria-hidden="true" className="size-4 motion-safe:animate-spin" /> : <BarChart3 aria-hidden="true" className="size-4" />}
            {loading ? 'Comparing…' : 'Compare business types'}
          </button>
          <p id="market-location-help" className="text-sm text-stone sm:col-span-2 lg:col-span-3">
            Select a country if multiple places share the same postal code or city name.
          </p>
        </form>

        {error && (
          <div role="alert" className="mb-6 flex items-start gap-2.5 rounded-2xl border border-sand bg-card px-4 py-3 text-ink">
            <AlertCircle aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-signal" />
            <p className="text-sm">{error}{result ? ' Your previous comparison is shown below.' : ''}</p>
          </div>
        )}

        {loading && (
          <p role="status" className="mb-3 text-sm text-stone">
            {result ? `Comparing the new area. Showing your previous results for ${result.locationLabel}.` : 'Counting available listings across six business types…'}
          </p>
        )}

        {loading && !result && (
          <div className="divide-y divide-sand rounded-2xl border border-sand bg-card" aria-hidden="true">
            {Array.from({ length: 6 }).map((_, index) => (
              <div key={index} className="flex items-center gap-4 px-5 py-5">
                <div className="h-3.5 w-36 rounded bg-paper-2 motion-safe:animate-pulse" />
                <div className="h-3 w-40 max-w-full rounded bg-paper-2 motion-safe:animate-pulse" />
              </div>
            ))}
          </div>
        )}

        {result && (
          <section aria-labelledby="market-results" className="space-y-3">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 id="market-results" className="min-w-0 break-words font-display text-lg font-bold text-ink">
                Business listings near {result.locationLabel}
              </h2>
              <p className="text-sm text-stone">
                {result.limitedCoverage ? `Requested radius ${radius}` : `Within ${radius}`}
              </p>
            </div>

            {(result.limitedCoverage || result.partialData) && (
              <div className="space-y-1 rounded-xl border border-sand bg-paper-2 px-4 py-3 text-sm text-ink-soft">
                {result.limitedCoverage && <p>{result.coverageNote ?? 'The directory covers part of the requested area.'}</p>}
                {result.partialData && <p>Some data could not be loaded. Use the available results or compare again.</p>}
              </div>
            )}

            {hasListings && (
              <div className="max-w-[65ch] space-y-1 text-sm text-ink-soft">
                <p>
                  {result.rankedByOpportunity ? 'Higher opportunity scores appear first.' : 'Business types with more listings appear first.'} Each link runs a Find Leads search for that business type and location.
                </p>
                <p>
                  A missing website link leaves website status unknown. Use listing counts to guide your research and check customer demand separately.
                </p>
              </div>
            )}

            {noMatches && (
              <div className="rounded-xl border border-sand bg-card p-4 text-sm text-ink-soft">
                <p>No listings matched the six business types in {result.limitedCoverage ? 'the area covered' : 'this area'}.</p>
                <Link href={leadSearchHref(result)} className="focus-signal mt-2 inline-flex min-h-11 items-center gap-1.5 font-semibold text-signal underline-offset-4 hover:underline">
                  Search all businesses nearby <ArrowRight aria-hidden="true" className="size-4" />
                </Link>
              </div>
            )}

            <ul className="divide-y divide-sand rounded-2xl border border-sand bg-card" aria-label="Business types compared">
              {result.categories.map((gap) => {
                const websiteListingsCounted = gap.websiteListingsCounted ?? gap.sampleSize
                const reviewDetailsSampled = gap.sampleSize < gap.total && gap.weakRatingPct !== null
                return (
                  <li key={gap.category} className="grid gap-x-5 gap-y-1 px-4 py-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center sm:px-5">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                        <h3 className="font-display text-base font-bold text-ink">{gap.category}</h3>
                        {!gap.error && gap.opportunityIndex !== null && <OpportunityMeter value={gap.opportunityIndex} />}
                      </div>
                      {gap.error ? (
                        <p className="mt-1 text-sm text-signal">{gap.error}</p>
                      ) : gap.total === 0 ? (
                        <p className="mt-1 text-sm text-stone">No listings found in the available data.</p>
                      ) : (
                        <>
                          <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-sm text-ink-soft">
                            <span><span className="font-mono font-semibold text-ink">{gap.total.toLocaleString()}</span> {gap.total === 1 ? 'listing' : 'listings'}</span>
                            {gap.websiteListedPct !== null && (
                              <span>
                                <span className="font-mono font-semibold text-ink">{gap.websiteListedPct}%</span>{' '}
                                {websiteListingsCounted < gap.total
                                  ? `of ${websiteListingsCounted.toLocaleString()} sampled listings have a website on file`
                                  : 'with a website on file'}
                              </span>
                            )}
                            {gap.weakRatingPct !== null && <span><span className="font-mono font-semibold text-ink">{gap.weakRatingPct}%</span> below 4 stars or 10 reviews, where listed</span>}
                            {gap.avgReviews !== null && <span><span className="font-mono font-semibold text-ink">{gap.avgReviews}</span> average reviews</span>}
                            {gap.avgRating != null && <span><span className="font-mono font-semibold text-ink">{gap.avgRating}</span> average rating</span>}
                          </div>
                          {reviewDetailsSampled && <p className="mt-1 text-sm text-stone">Review details come from up to {gap.sampleSize.toLocaleString()} sampled listings.</p>}
                        </>
                      )}
                    </div>
                    {!gap.error && gap.total > 0 && (
                      <Link
                        href={leadSearchHref(result, gap.category)}
                        className="focus-signal inline-flex min-h-11 w-fit items-center gap-1.5 text-sm font-semibold text-signal underline-offset-4 hover:underline"
                      >
                        Find leads for {gap.category.toLowerCase()} <ArrowRight aria-hidden="true" className="size-4 shrink-0" />
                      </Link>
                    )}
                  </li>
                )
              })}
            </ul>

            {hasListings && result.rankedByOpportunity && <p className="pt-1 text-sm text-stone">The opportunity score uses website, review, and listing details.</p>}
            {hasListings && !hasReviewMetrics && <p className="pt-1 text-sm text-stone">Ratings and reviews are unavailable in these results.</p>}
            {result.sourceLicenses && (
              <p className="pt-2 text-xs text-stone">
                <a href={OVERTURE_ATTRIBUTION_URL} className="focus-signal underline underline-offset-2">Overture Maps Places</a>{' · '}
                <a href={OVERTURE_LICENSE_URL} className="focus-signal underline underline-offset-2">Data license</a>
              </p>
            )}
          </section>
        )}

        {!result && !loading && !error && (
          <p className="max-w-[65ch] text-sm leading-relaxed text-ink-soft">
            Includes plumbers, dentists, salons, restaurants, contractors, and auto shops.
          </p>
        )}
      </div>
    </div>
  )
}
