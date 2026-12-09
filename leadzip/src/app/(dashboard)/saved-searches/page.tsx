'use client'

import { useState, useEffect, useCallback } from 'react'
import Link from 'next/link'
import { AlertCircle, Bell, MapPin, RefreshCw, Search, Trash2 } from 'lucide-react'
import { savedSearchUrl, type SavedSearch, type SavedSearchAlertCadence } from '@/types/saved-search'
import type { TerritoryFeed } from '@/lib/savedTerritories'

const refreshMessages: Record<string, string> = {
  complete: 'Territory checked. See What’s new for any changes.',
  filters: 'This territory uses filters the directory cannot check. Run a new search with supported filters and save it.',
  outside: 'The directory could not resolve this saved area. Try a city or postal code and save that search.',
  partial: 'The directory checked only part of this area. Your last complete check is still saved. Try a smaller radius around a city or postal code.',
  too_broad: 'This territory has more than 300 matches. Previous updates are still available. Save a narrower search to track changes.',
  unavailable: 'The directory is temporarily unavailable. Previous updates are still available. Try again later.',
  unsupported_provider: 'Change tracking is unavailable for the current directory. Previous updates are still available.',
}

function shortDate(value: string) {
  return new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' })
    .format(new Date(value))
}

export default function SavedSearchesPage() {
  const [searches, setSearches] = useState<SavedSearch[]>([])
  const [territory, setTerritory] = useState<TerritoryFeed | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [loadError, setLoadError] = useState(false)
  const [isPaidUser, setIsPaidUser] = useState(false)
  const [pending, setPending] = useState<string | null>(null)
  const [confirmingDeleteId, setConfirmingDeleteId] = useState<string | null>(null)
  const [feedback, setFeedback] = useState<{ text: string; error?: boolean; searchId?: string } | null>(null)

  const load = useCallback(async () => {
    setIsLoading(true)
    setLoadError(false)
    try {
      const [res, usageRes] = await Promise.all([
        fetch('/api/saved-searches'),
        fetch('/api/usage', { cache: 'no-store' }),
      ])
      if (!res.ok) throw new Error('Failed to load saved searches')
      const data = await res.json() as { searches: SavedSearch[]; territory?: TerritoryFeed }
      setSearches(data.searches)
      setTerritory(data.territory ?? null)
      if (usageRes.ok) {
        const usage = await usageRes.json() as { plan?: string; isPlatformAdmin?: boolean }
        setIsPaidUser(usage.isPlatformAdmin === true || usage.plan === 'pro' || usage.plan === 'agency')
      }
    } catch {
      setLoadError(true)
    } finally {
      setIsLoading(false)
    }
  }, [])

  useEffect(() => {
    // Synchronize this dashboard with the authenticated saved-search API.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load()
  }, [load])

  async function changeAlert(searchId: string, cadence: 'off' | SavedSearchAlertCadence) {
    setPending(searchId)
    setFeedback(null)
    try {
      const res = await fetch(`/api/saved-searches/${searchId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          alertEnabled: cadence !== 'off',
          ...(cadence !== 'off' && searches.find((search) => search.id === searchId)?.alertCadence && { alertCadence: cadence }),
        }),
      })
      const data = await res.json() as { search?: SavedSearch; error?: string }
      if (!res.ok || !data.search) throw new Error(data.error || 'Could not update that alert.')
      const updated = data.search
      setSearches((current) => current.map((search) => search.id === searchId ? updated : search))
    } catch (error) {
      setFeedback({ text: error instanceof Error ? error.message : 'Could not update that alert.', error: true, searchId })
    } finally {
      setPending(null)
    }
  }

  async function updateTerritory(searchId: string, updateId?: string) {
    setPending(updateId ?? searchId)
    setFeedback(null)
    try {
      const res = await fetch(`/api/saved-searches/${searchId}/updates`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(updateId ? { action: 'dismiss', updateId } : { action: 'refresh' }),
      })
      const data = await res.json() as { territory?: TerritoryFeed; outcome?: string; error?: string }
      if (!res.ok || !data.territory) throw new Error(data.error || 'Could not update this territory.')
      setTerritory(data.territory)
      if (data.outcome) {
        setFeedback({ text: refreshMessages[data.outcome] ?? 'Territory checked.', error: data.outcome === 'unavailable', searchId })
      }
    } catch (error) {
      setFeedback({ text: error instanceof Error ? error.message : 'Could not update this territory.', error: true, searchId: updateId ? undefined : searchId })
    } finally {
      setPending(null)
    }
  }

  async function deleteSearch(id: string) {
    setPending(id)
    setFeedback(null)
    try {
      const res = await fetch(`/api/saved-searches/${id}`, { method: 'DELETE' })
      if (!res.ok) throw new Error('Could not remove that saved search.')
      await load()
    } catch {
      setFeedback({ text: 'Could not remove that saved search. Please try again.', error: true })
    } finally {
      setPending(null)
      setConfirmingDeleteId(null)
    }
  }

  const searchesById = new Map(searches.map((search) => [search.id, search]))
  const isWorking = pending !== null

  return (
    <div className="mx-auto max-w-6xl space-y-4 sm:space-y-6">
      <header className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3">
        <h1 className="font-display text-2xl font-extrabold tracking-tight text-ink sm:text-3xl">Saved searches</h1>
        {searches.length > 0 && (
          <Link href="/search" className="focus-signal inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-sand bg-card px-2.5 text-xs font-semibold text-ink hover:border-signal sm:gap-2 sm:px-3.5 sm:text-sm">
            <Search className="size-4 shrink-0" aria-hidden="true" /> Find leads
          </Link>
        )}
        <p className="col-span-full mt-0.5 text-sm text-ink-soft">Reopen a territory or check what’s changed.</p>
      </header>

      {feedback && !feedback.searchId && (
        <p role={feedback.error ? 'alert' : 'status'} className={`rounded-xl border px-4 py-3 text-sm ${feedback.error
          ? 'border-red-200 bg-red-50 text-red-700'
          : 'border-sand bg-paper-2 text-ink'}`}>
          {feedback.text}
        </p>
      )}

      {isLoading && <p role="status" className="text-sm text-stone">Loading saved searches…</p>}

      {loadError && (
        <div className="flex flex-col items-start gap-3 rounded-2xl border border-sand bg-card p-6">
          <p role="alert" className="flex items-center gap-2 font-semibold text-ink">
            <AlertCircle className="size-4 text-signal" aria-hidden="true" />
            Couldn’t load your saved searches.
          </p>
          <button type="button" onClick={load} className="focus-signal rounded-full border border-sand px-4 py-2 text-sm font-semibold hover:border-signal">
            Try again
          </button>
        </div>
      )}

      {!isLoading && !loadError && (
        <>
          {searches.length === 0 ? (
            <section id="territory-updates" className="scroll-mt-6 rounded-2xl border border-dashed border-sand bg-card p-6 sm:p-8">
              <MapPin className="size-5 text-signal" aria-hidden="true" />
              <h2 className="mt-3 font-display text-lg font-bold text-ink">No territories saved yet</h2>
              <p className="mt-1 text-sm text-ink-soft">Run a search for a location and business type, then select “Save search.”</p>
              <Link href="/search" className="focus-signal mt-4 inline-flex items-center gap-2 rounded-full bg-signal px-4 py-2 text-sm font-semibold text-white hover:bg-signal-600">
                <Search className="size-4" aria-hidden="true" /> Find leads
              </Link>
            </section>
          ) : (
            <div className="grid items-start gap-4 sm:gap-5 xl:grid-cols-[minmax(0,1.12fr)_minmax(0,1fr)]">
              <section id="territory-updates" className="min-w-0 scroll-mt-6 overflow-hidden rounded-2xl border border-sand bg-card" aria-labelledby="territory-heading">
                <div className="flex items-start justify-between gap-3 border-b border-sand bg-paper-2 px-4 py-3.5 sm:px-5 sm:py-4">
                  <div className="min-w-0">
                    <h2 id="territory-heading" className="font-display text-lg font-bold text-ink">What’s new</h2>
                    <p className="mt-0.5 text-sm text-ink-soft">New matches and verified website changes.</p>
                  </div>
                  {territory && territory.count > 0 && (
                    <span className="shrink-0 rounded-full bg-card px-2.5 py-1 text-xs font-semibold text-ink-soft">
                      {territory.count} {territory.count === 1 ? 'update' : 'updates'}
                    </span>
                  )}
                </div>
                {!territory ? (
                  <p className="p-5 text-sm text-stone sm:px-6">Territory updates are temporarily unavailable. You can still open saved searches.</p>
                ) : territory.updates.length === 0 ? (
                  <div className="px-4 py-4 text-sm sm:px-5">
                    <p className="font-semibold text-ink">No updates to review</p>
                    <p className="mt-1 text-ink-soft">
                      Select “Check for changes” on a saved territory. The first complete check gives us a starting point for comparisons.
                    </p>
                  </div>
                ) : (
                  <>
                    <ul className="divide-y divide-sand">
                      {territory.updates.map((update) => {
                        const search = searchesById.get(update.searchId)
                        if (!search) return null
                        const checked = update.kind === 'website_change'
                        return (
                          <li key={update.id} className="flex flex-wrap items-start justify-between gap-x-3 gap-y-2 px-4 py-3.5 sm:px-5 sm:py-4">
                            <div className="min-w-0 max-w-2xl">
                              <p className="text-xs font-semibold text-signal">{checked ? 'Website check changed' : 'New match'}</p>
                              <p className="mt-0.5 break-words font-semibold text-ink">{update.businessName}</p>
                              <p className="mt-0.5 break-words text-xs text-stone">
                                {update.territoryName} <span aria-hidden="true">·</span>{' '}
                                <time dateTime={checked ? update.checkedAt : update.observedAt}>
                                  {checked ? 'Checked' : 'Matched'} {shortDate(checked ? update.checkedAt : update.observedAt)}
                                </time>
                              </p>
                              {checked && (
                                <div className="mt-2 space-y-0.5 text-sm text-ink-soft">
                                  <p className="text-xs text-stone">Compared with <time dateTime={update.previouslyCheckedAt}>{shortDate(update.previouslyCheckedAt)}</time></p>
                                  {update.added.map((finding) => <p key={finding}>This check found {finding.charAt(0).toLowerCase() + finding.slice(1)}.</p>)}
                                  {update.cleared.map((finding) => <p key={finding}>Earlier finding no longer observed ({finding}).</p>)}
                                  <a href={update.checkedPage} target="_blank" rel="noreferrer" className="focus-signal inline-flex rounded-sm font-semibold text-signal underline underline-offset-2">
                                    Open checked page <span className="sr-only">(opens in a new tab)</span>
                                  </a>
                                </div>
                              )}
                            </div>
                            <div className="flex flex-wrap items-center gap-2">
                              <Link href={savedSearchUrl(search)} className="focus-signal inline-flex min-h-11 items-center rounded-lg border border-sand px-3 text-xs font-semibold text-ink hover:border-signal sm:min-h-9">Review search</Link>
                              <button type="button" disabled={isWorking} onClick={() => updateTerritory(search.id, update.id)}
                                aria-label={`Dismiss update for ${update.businessName}`}
                                className="focus-signal min-h-11 rounded-lg px-2.5 text-xs font-semibold text-stone hover:text-ink disabled:opacity-60 sm:min-h-9">
                                {pending === update.id ? 'Dismissing…' : 'Dismiss'}
                              </button>
                            </div>
                          </li>
                        )
                      })}
                    </ul>
                    {territory.count > territory.updates.length && (
                      <p className="border-t border-sand px-5 py-3 text-xs text-stone sm:px-6">
                        Showing the latest {territory.updates.length} of {territory.count} updates. Dismiss an update to see earlier ones.
                      </p>
                    )}
                  </>
                )}
              </section>

              <section aria-labelledby="your-searches" className="min-w-0 overflow-hidden rounded-2xl border border-sand bg-card">
                <div className="border-b border-sand bg-paper-2 px-4 py-3.5 sm:px-5 sm:py-4">
                  <h2 id="your-searches" className="font-display text-lg font-bold text-ink">Saved territories</h2>
                  <p className="mt-0.5 text-sm text-ink-soft">
                    {isPaidUser ? 'Choose weekly updates or daily new-match alerts.' : 'Email alerts are available with Pro and Agency.'}
                  </p>
                </div>
                <ul className="divide-y divide-sand">
                  {searches.map((search) => {
                    const completed = territory?.completedAt[search.id]
                    const radius = search.searchOptions?.exactZip ? 'ZIP only' : search.radiusKm != null ? `${search.radiusKm} km` : `${search.radius} mi`
                    return (
                      <li key={search.id} className="flex flex-col gap-2.5 px-4 py-3.5 sm:px-5 sm:py-4">
                        <div className="min-w-0">
                          <Link href={savedSearchUrl(search)} className="focus-signal break-words rounded-sm text-sm font-semibold text-ink underline decoration-sand underline-offset-4 hover:decoration-signal">
                            {search.name}
                          </Link>
                          <p className="mt-1 break-words text-xs text-ink-soft">
                            {search.zip} <span aria-hidden="true">·</span> {radius} <span aria-hidden="true">·</span> {search.category || 'All business types'}
                          </p>
                          {completed && <p className="mt-1 text-xs text-stone">Last complete check <time dateTime={completed}>{shortDate(completed)}</time></p>}
                          {!completed && search.alertEnabled && search.alertCadence !== 'weekly' && search.lastRunAt && (
                            <p className="mt-1 text-xs text-stone">Last daily alert check <time dateTime={search.lastRunAt}>{shortDate(search.lastRunAt)}</time></p>
                          )}
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          {territory && (
                            <button type="button" disabled={isWorking} onClick={() => updateTerritory(search.id)}
                              className="focus-signal inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-sand px-2.5 text-xs font-semibold text-ink hover:border-signal disabled:opacity-60 sm:min-h-9">
                              <RefreshCw className="size-3.5" aria-hidden="true" />
                              Check for changes
                            </button>
                          )}
                          {isPaidUser || search.alertEnabled ? (
                            <label className="flex items-center gap-1.5 text-xs font-semibold text-ink-soft">
                              <Bell className="size-3.5" aria-hidden="true" />
                              <span className="sr-only">Email updates for {search.name}</span>
                              <select aria-label={`Email updates for ${search.name}`}
                                value={search.alertEnabled ? search.alertCadence ?? 'daily' : 'off'}
                                disabled={isWorking} onChange={(event) => changeAlert(search.id, event.target.value as 'off' | SavedSearchAlertCadence)}
                                className="focus-signal min-h-11 rounded-lg border border-sand bg-card px-2 disabled:opacity-60 sm:min-h-9">
                                <option value="off">Email off</option>
                                <option value="daily" disabled={!isPaidUser}>Daily new matches</option>
                                {search.alertCadence && <option value="weekly" disabled={!isPaidUser}>Weekly changes</option>}
                              </select>
                            </label>
                          ) : null}
                          {confirmingDeleteId === search.id ? (
                            <div className="flex items-center gap-1.5">
                              <button type="button" disabled={isWorking} onClick={() => deleteSearch(search.id)}
                                className="focus-signal rounded-full bg-red-700 px-2.5 py-1.5 text-xs font-semibold text-white disabled:opacity-60">Remove search</button>
                              <button type="button" onClick={() => setConfirmingDeleteId(null)} className="focus-signal rounded-full px-2.5 py-1.5 text-xs font-semibold text-stone">Cancel</button>
                            </div>
                          ) : (
                            <button type="button" disabled={isWorking} onClick={() => setConfirmingDeleteId(search.id)}
                              aria-label={`Remove saved search ${search.name}`}
                              className="focus-signal flex size-11 shrink-0 items-center justify-center rounded-lg text-stone hover:bg-red-50 hover:text-red-700 disabled:opacity-60 sm:size-9">
                              <Trash2 className="size-3.5" aria-hidden="true" />
                            </button>
                          )}
                        </div>
                        {feedback?.searchId === search.id && (
                          <p role={feedback.error ? 'alert' : 'status'}
                            className={`w-full rounded-xl border px-3 py-2 text-xs ${feedback.error
                              ? 'border-red-200 bg-red-50 text-red-700'
                              : 'border-sand bg-paper-2 text-ink'}`}>
                            {feedback.text}
                          </p>
                        )}
                      </li>
                    )
                  })}
                </ul>
              </section>
            </div>
          )}
        </>
      )}
    </div>
  )
}
