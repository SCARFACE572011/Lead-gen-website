'use client'

import { useId, useRef, useState } from 'react'
import { MapPin, ArrowRight } from 'lucide-react'
import { track } from '@/lib/analytics'
import { LEAD_CATEGORIES } from '@/types/lead'

export function HeroSearchWidget({
  webDesignLanding = false,
  appearance = 'dark',
}: {
  webDesignLanding?: boolean
  appearance?: 'light' | 'dark'
}) {
  const light = appearance === 'light'
  const fieldId = useId()
  const locationInput = useRef<HTMLInputElement>(null)
  const [location, setLocation] = useState('')
  const [category, setCategory] = useState('')
  const [locationError, setLocationError] = useState('')

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    const query = location.trim()
    if (query.length < 2) {
      setLocationError('Enter a ZIP code, postal code, or city.')
      locationInput.current?.focus()
      return
    }
    setLocationError('')
    const field = /^\d{5}(-\d{4})?$/.test(query) ? 'zip' : 'location'
    const params = new URLSearchParams({ [field]: query })
    if (category) params.set('category', category)
    const signupParams = new URLSearchParams({ redirectTo: `/search?${params.toString()}` })
    track('territory_search_setup', {
      location_type: field === 'zip' ? 'us_zip' : 'city_or_postal',
      category_selected: Boolean(category),
      entry_page: webDesignLanding ? 'web_design_leads' : 'home',
    })
    // Let the server resolve the current session before routing to search.
    window.location.assign(`/signup?${signupParams.toString()}`)
  }

  return (
    <form onSubmit={handleSubmit} className="w-full" aria-label={webDesignLanding ? 'Search your own area' : 'Find local leads'}>
      <div className={light
        ? 'rounded-2xl border border-sand bg-white p-3 shadow-sm sm:p-4'
        : 'rounded-2xl bg-white p-2 shadow-[0_20px_50px_-24px_rgba(23,19,14,0.5)] ring-1 ring-black/5'}>
        <div className="grid items-end gap-2 sm:grid-cols-[minmax(0,1fr)_auto]">
          <div className="min-w-0 sm:col-span-2">
            {light && <label htmlFor={`${fieldId}-location`} className="mb-1 block pl-0.5 text-sm font-bold text-ink">ZIP code, postal code, or city</label>}
            <div className="relative">
              <MapPin className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-signal" aria-hidden="true" />
              <input
                id={`${fieldId}-location`}
                ref={locationInput}
                type="text"
                maxLength={80}
                value={location}
                onChange={(e) => { setLocation(e.target.value); setLocationError('') }}
                placeholder="90026 or London, UK"
                aria-label={light ? undefined : 'ZIP code, postal code, or city'}
                aria-invalid={locationError ? true : undefined}
                aria-describedby={locationError ? `${fieldId}-location-error` : undefined}
                className={`min-h-[52px] w-full rounded-xl bg-paper-2 pl-10 pr-3 text-base text-ink placeholder:text-stone focus:outline-none focus:ring-2 focus:ring-signal ${light ? 'border border-sand py-3' : 'border-0 py-3.5'}`}
              />
            </div>
          </div>

          <div className="min-w-0">
            {light && <label htmlFor={`${fieldId}-category`} className="mb-1 block pl-0.5 text-sm font-bold text-ink">Business type <span className="font-normal text-stone">(optional)</span></label>}
            <select
              id={`${fieldId}-category`}
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              aria-label={light ? undefined : 'Business category (optional)'}
              className={`min-h-[52px] w-full rounded-xl bg-paper-2 text-base text-ink focus:outline-none focus:ring-2 focus:ring-signal ${light ? 'border border-sand px-3 py-3' : 'border-0 px-4 py-3.5'}`}
            >
              <option value="">Any business</option>
              {LEAD_CATEGORIES.filter((c) => c !== 'Custom Keyword').map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
          </div>

          <button
            type="submit"
            className={`group flex min-h-[52px] items-center justify-center gap-2 rounded-xl bg-signal py-3.5 text-base text-white hover:bg-signal-600 motion-safe:transition-all motion-safe:active:scale-[0.98] ${light ? 'px-5 font-bold' : 'px-6 font-semibold'}`}
          >
            {webDesignLanding ? 'Search my area' : 'Find leads free'}
            <ArrowRight className="size-4 shrink-0 motion-safe:transition-transform motion-safe:group-hover:translate-x-0.5" aria-hidden="true" />
          </button>
        </div>
      </div>
      {locationError && (
        <p id={`${fieldId}-location-error`} role="alert" className="mt-2 inline-flex items-center rounded-lg bg-signal-50 px-3 py-1 text-sm font-medium text-signal-600">
          {locationError}
        </p>
      )}
      <p className={`mt-3 text-sm ${light ? 'text-stone' : 'text-center text-white/70 sm:pl-2 sm:text-left'}`}>
        Free account required. No card needed.
      </p>
    </form>
  )
}
