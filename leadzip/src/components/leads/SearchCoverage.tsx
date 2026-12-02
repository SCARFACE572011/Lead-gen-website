'use client'

import { useId, useRef, useState } from 'react'

interface SearchCoverageProps {
  onSelect: (zipCode: string) => void
  disabled?: boolean
}

type Coverage = { release: string; markets: { label: string; zipCodes: string[] }[] }
const ZIP_DISPLAY_LIMIT = 24

export function SearchCoverage({ onSelect, disabled }: SearchCoverageProps) {
  const marketId = useId()
  const filterId = useId()
  const disclosure = useRef<HTMLDetailsElement>(null)
  const inFlight = useRef(false)
  const [coverage, setCoverage] = useState<Coverage | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(false)
  const [market, setMarket] = useState('')
  const [filter, setFilter] = useState('')

  async function load() {
    if (inFlight.current) return
    inFlight.current = true
    setLoading(true)
    setError(false)
    try {
      const res = await fetch('/api/leads/search/coverage')
      if (!res.ok) throw new Error('Coverage unavailable')
      const next = await res.json() as Coverage
      if (!Array.isArray(next.markets)) throw new Error('Coverage unavailable')
      setCoverage(next)
    } catch {
      setError(true)
    } finally {
      inFlight.current = false
      setLoading(false)
    }
  }

  const matches = (coverage?.markets ?? [])
    .filter(({ label }) => !market || market === label)
    .flatMap(({ zipCodes }) => zipCodes.filter((zip) => zip.startsWith(filter)))
  const zips = [...new Set(matches)]

  return (
    <details
      ref={disclosure}
      onToggle={(event) => { if (event.currentTarget.open && !coverage) void load() }}
      className="rounded-xl border border-sand bg-card px-4"
    >
      <summary className="min-h-11 cursor-pointer py-2.5 text-sm font-semibold text-ink-soft focus-visible:outline-2 focus-visible:outline-signal">
        Browse U.S. catalog ZIP codes
      </summary>
      <div className="space-y-3 pb-4" aria-busy={loading}>
        {loading && <p className="text-sm text-stone" role="status">Loading catalog ZIP codes…</p>}
        {error && (
          <div className="flex flex-wrap items-center gap-3 text-sm text-ink-soft">
            <p role="status">The catalog ZIP list is temporarily unavailable.</p>
            <button type="button" onClick={() => void load()} className="min-h-11 font-semibold text-signal underline underline-offset-4">Try again</button>
          </div>
        )}
        {coverage && (
          <>
            <p className="text-sm text-stone">These ZIP codes are in the built-in catalog. Use the search form for other ZIP codes, postal codes, or cities.</p>
            <div className="flex flex-wrap gap-3">
              {coverage.markets.length > 1 && (
                <div className="min-w-0 flex-1 basis-40">
                  <label htmlFor={marketId} className="mb-1 block text-xs font-medium text-ink-soft">Catalog area</label>
                  <select id={marketId} value={market} onChange={(event) => setMarket(event.target.value)} className="min-h-11 w-full rounded-xl border border-sand bg-card px-3 text-sm text-ink focus-visible:outline-2 focus-visible:outline-signal">
                    <option value="">All areas</option>
                    {coverage.markets.map(({ label }) => <option key={label}>{label}</option>)}
                  </select>
                </div>
              )}
              <div className="min-w-0 flex-1 basis-32">
                <label htmlFor={filterId} className="mb-1 block text-xs font-medium text-ink-soft">Filter ZIP codes</label>
                <input id={filterId} type="text" inputMode="numeric" value={filter} maxLength={5} onChange={(event) => setFilter(event.target.value.replace(/\D/g, ''))}
                  className="min-h-11 w-full rounded-xl border border-sand bg-card px-3 text-sm text-ink focus-visible:outline-2 focus-visible:outline-signal" />
              </div>
            </div>
            <p className="text-sm text-stone" role="status">
              {zips.length === 0 ? 'No catalog ZIP codes match this filter.' : zips.length > ZIP_DISPLAY_LIMIT
                ? `Showing ${ZIP_DISPLAY_LIMIT} of ${zips.length.toLocaleString()} ZIP codes. Filter to find a ZIP.` : `${zips.length} catalog ZIP ${zips.length === 1 ? 'code' : 'codes'}.`}
            </p>
            <ul className="flex flex-wrap gap-2">
              {zips.slice(0, ZIP_DISPLAY_LIMIT).map((zip) => (
                <li key={zip}>
                  <button type="button" disabled={disabled} aria-label={`Search ZIP ${zip}`} onClick={() => {
                    if (disclosure.current) disclosure.current.open = false
                    onSelect(zip)
                  }} className="min-h-11 rounded-xl border border-sand bg-paper-2 px-3 font-mono text-sm font-semibold text-ink-soft hover:border-signal hover:text-signal focus-visible:outline-2 focus-visible:outline-signal disabled:opacity-60 sm:min-h-9">
                    {zip}
                  </button>
                </li>
              ))}
            </ul>
          </>
        )}
      </div>
    </details>
  )
}
