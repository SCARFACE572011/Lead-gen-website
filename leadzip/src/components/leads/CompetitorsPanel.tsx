'use client'

import { useEffect, useState } from 'react'
import { Loader2, Lightbulb } from 'lucide-react'
import { cn } from '@/lib/utils'
import type { Lead } from '@/types/lead'
import type { CompetitorComparison } from '@/lib/competitorAnalysis'
import { OVERTURE_ATTRIBUTION_URL, OVERTURE_LICENSE_TEXT_PATH } from '@/lib/providers/overturePilotCoverage'

/**
 * Lazy-loaded competitor comparison for a lead. Mounted only when the user
 * expands the Competitors section (each request is a billable Places call), and
 * results are cached per lead for the session so re-expanding is free.
 */

const sessionCache = new Map<string, CompetitorComparison>()

type PanelState = 'loading' | 'loaded' | 'error'

export function CompetitorsPanel({ lead }: { lead: Lead }) {
  const [state, setState] = useState<PanelState>(() =>
    sessionCache.has(lead.id) ? 'loaded' : 'loading'
  )
  const [data, setData] = useState<CompetitorComparison | null>(
    () => sessionCache.get(lead.id) ?? null
  )
  const [error, setError] = useState('')

  useEffect(() => {
    if (sessionCache.has(lead.id)) return
    let cancelled = false
    async function load() {
      try {
        const res = await fetch('/api/leads/competitors', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            lead: {
              businessName: lead.businessName,
              category: lead.category,
              latitude: lead.latitude,
              longitude: lead.longitude,
              zipCode: lead.zipCode || lead.sourceZip,
              // Without the country a 5-digit postal code is read as a US ZIP, so
              // a Berlin lead with no coordinates resolved to a US location and
              // came back with competitors from the wrong continent.
              countryCode: lead.countryCode,
              website: lead.website,
              rating: lead.rating,
              reviewCount: lead.reviewCount,
            },
          }),
        })
        const json = await res.json()
        if (cancelled) return
        if (res.ok && Array.isArray(json.competitors)) {
          sessionCache.set(lead.id, json)
          setData(json)
          setState('loaded')
        } else {
          setError(
            res.status === 401
              ? 'Sign in to run competitor analysis.'
              : res.status === 429
                ? 'Rate limit reached. Try again in a minute.'
                : json.error || 'Could not load competitors.'
          )
          setState('error')
        }
      } catch {
        if (!cancelled) {
          setError('Could not load competitors.')
          setState('error')
        }
      }
    }
    load()
    return () => {
      cancelled = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lead.id])

  if (state === 'loading') {
    return (
      <div className="flex items-center gap-2 rounded-lg bg-paper-2 p-3 text-xs text-stone">
        <Loader2 className="h-3.5 w-3.5 animate-spin" />
        Analyzing nearby competitors…
      </div>
    )
  }

  if (state === 'error') {
    return <p className="rounded-lg bg-paper-2 p-3 text-xs text-stone">{error}</p>
  }

  if (!data || data.competitors.length === 0) {
    return (
      <p className="rounded-lg bg-paper-2 p-3 text-xs text-stone">
        {data?.source === 'overture_places'
          ? 'No same-category competitors found within the pilot area.'
          : 'No same-category competitors found nearby.'}
      </p>
    )
  }

  const leadHasWebsite = Boolean(lead.website && lead.website.trim())
  const pilot = data.source === 'overture_places'

  return (
    <div className="rounded-lg border border-sand bg-paper-2 p-2.5">
      <p className="px-1 pb-1.5 text-[11px] font-semibold uppercase tracking-wide text-stone">
        Top {data.competitors.length} nearby competitors
      </p>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[380px] text-xs">
          <thead>
            <tr className="border-b border-sand text-left text-[10px] uppercase tracking-wide text-stone">
              <th className="px-1.5 py-1 font-medium">Business</th>
              <th className="px-1.5 py-1 text-right font-medium">Rating</th>
              <th className="px-1.5 py-1 text-right font-medium">Reviews</th>
              <th className="px-1.5 py-1 text-center font-medium">Website</th>
              <th className="px-1.5 py-1 text-right font-medium">Dist.</th>
            </tr>
          </thead>
          <tbody>
            {/* The lead itself, highlighted */}
            <tr className="border-b border-sand bg-signal-50">
              <td className="max-w-[160px] truncate px-1.5 py-1.5 font-semibold text-signal-600">
                {lead.businessName}
              </td>
              <td className="px-1.5 py-1.5 text-right font-mono tabular-nums text-ink-soft">
                {lead.rating != null ? lead.rating.toFixed(1) : '–'}
              </td>
              <td className="px-1.5 py-1.5 text-right font-mono tabular-nums text-ink-soft">
                {lead.reviewCount ?? '–'}
              </td>
              <td
                className={cn(
                  'px-1.5 py-1.5 text-center font-bold',
                  leadHasWebsite ? 'text-green-600' : pilot ? 'text-stone' : 'text-red-500'
                )}
              >
                {leadHasWebsite ? '✓' : pilot ? 'Unlisted' : '✗'}
              </td>
              <td className="px-1.5 py-1.5 text-right font-mono tabular-nums text-stone">0.0</td>
            </tr>
            {data.competitors.map((c) => (
              <tr key={c.name + c.address} className="border-b border-sand last:border-0">
                <td className="max-w-[160px] truncate px-1.5 py-1.5 text-ink-soft" title={c.name}>
                  {c.name}
                </td>
                <td className="px-1.5 py-1.5 text-right font-mono tabular-nums text-ink-soft">
                  {c.rating != null ? c.rating.toFixed(1) : '–'}
                </td>
                <td className="px-1.5 py-1.5 text-right font-mono tabular-nums text-ink-soft">
                  {c.reviewCount ?? '–'}
                </td>
                <td
                  className={cn(
                    'px-1.5 py-1.5 text-center font-bold',
                    c.hasWebsite ? 'text-green-600' : c.websiteStatus === 'unknown' ? 'text-stone' : 'text-red-500'
                  )}
                >
                  {c.hasWebsite ? '✓' : c.websiteStatus === 'unknown' ? 'Unlisted' : '✗'}
                </td>
                <td className="px-1.5 py-1.5 text-right font-mono tabular-nums text-stone">
                  {c.distanceMiles != null ? c.distanceMiles.toFixed(1) : '–'}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {data.insights.length > 0 && (
        <ul className="mt-2 space-y-1.5 px-1">
          {data.insights.map((insight, i) => (
            <li key={i} className="flex items-start gap-1.5 text-xs text-ink-soft">
              <Lightbulb className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-500" />
              <span className="leading-relaxed">{insight}</span>
            </li>
          ))}
        </ul>
      )}
      {pilot && (
        <p className="mt-2 px-1 text-xs text-stone">
          <a className="underline underline-offset-2" href={OVERTURE_ATTRIBUTION_URL}>Overture Maps Places</a>{' · '}
          <a className="underline underline-offset-2" href={OVERTURE_LICENSE_TEXT_PATH}>Data license</a>
        </p>
      )}
    </div>
  )
}
