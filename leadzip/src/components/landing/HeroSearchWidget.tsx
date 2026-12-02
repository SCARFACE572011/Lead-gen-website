'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { MapPin, ArrowRight } from 'lucide-react'
import { LEAD_CATEGORIES } from '@/types/lead'

export function HeroSearchWidget() {
  const router = useRouter()
  const [location, setLocation] = useState('')
  const [category, setCategory] = useState('')
  const [locationError, setLocationError] = useState('')

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    const query = location.trim()
    if (query.length < 2) {
      setLocationError('Enter a ZIP code, postal code, or city.')
      return
    }
    setLocationError('')
    const field = /^\d{5}(-\d{4})?$/.test(query) ? 'zip' : 'location'
    const params = new URLSearchParams({ [field]: query })
    if (category) params.set('category', category)
    router.push(`/search?${params.toString()}`)
  }

  return (
    <form onSubmit={handleSubmit} className="w-full">
      <div className="rounded-2xl bg-white p-2 shadow-[0_20px_50px_-24px_rgba(23,19,14,0.5)] ring-1 ring-black/5">
        <div className="flex flex-col gap-2 sm:flex-row">
          <div className="relative flex-1">
            <MapPin className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-signal" aria-hidden="true" />
            <input
              type="text"
              maxLength={80}
              value={location}
              onChange={(e) => { setLocation(e.target.value); setLocationError('') }}
              placeholder="90026 or London, UK"
              aria-label="ZIP code, postal code, or city"
              aria-invalid={locationError ? true : undefined}
              aria-describedby={locationError ? 'hero-location-error' : undefined}
              className="min-h-[52px] w-full rounded-xl border-0 bg-paper-2 py-3.5 pl-10 pr-3 text-base text-ink placeholder:text-stone focus:outline-none focus:ring-2 focus:ring-signal"
            />
          </div>

          <select
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            aria-label="Business category (optional)"
            className="rounded-xl border-0 bg-paper-2 px-4 py-3.5 text-[16px] text-ink focus:outline-none focus:ring-2 focus:ring-signal min-h-[52px] sm:max-w-[190px]"
          >
            <option value="">Any business</option>
            {LEAD_CATEGORIES.filter((c) => c !== 'Custom Keyword').map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>

          <button
            type="submit"
            className="group flex min-h-[52px] items-center justify-center gap-2 rounded-xl bg-signal px-6 py-3.5 text-base font-semibold text-white hover:bg-signal-600 motion-safe:transition-all motion-safe:active:scale-[0.98]"
          >
            Find leads
            <ArrowRight className="h-4 w-4 motion-safe:transition-transform motion-safe:group-hover:translate-x-0.5" aria-hidden="true" />
          </button>
        </div>
      </div>
      {/* Error renders as a light chip: signal-600 on signal-50 measures 7.11:1,
          where bare text-signal-600 on the dark forest hero was 1.88:1. */}
      {locationError && (
        <p id="hero-location-error" role="alert" className="mt-2 inline-flex items-center rounded-lg bg-signal-50 px-3 py-1 text-sm font-medium text-signal-600">
          {locationError}
        </p>
      )}
      <p className="mt-3 text-center text-sm text-white/70 sm:text-left sm:pl-2">
        Free account · No credit card required
      </p>
    </form>
  )
}
