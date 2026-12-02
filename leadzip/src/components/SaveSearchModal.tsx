// src/components/SaveSearchModal.tsx
'use client'

import { useState, useEffect, useRef } from 'react'
import { X } from 'lucide-react'
import type { SavedSearch, SavedSearchOptions } from '@/types/saved-search'

interface SaveSearchModalProps {
  isOpen: boolean
  onClose: () => void
  defaultName: string
  /** US ZIP, or the location text of a worldwide search ("Berlin, Germany"). */
  zip: string
  /** Radius in MILES — the legacy column the alert digest falls back to. */
  radius: number
  category: string
  keyword?: string
  /** ISO 3166-1 alpha-2 of a worldwide search. Without it a saved "Cambridge"
   *  re-geocodes to Cambridge, Massachusetts on the next alert run. */
  countryCode?: string
  /** Canonical radius in km for a worldwide search. Sent alongside `radius`
   *  because km -> integer miles -> km is lossy for 1 km and 25 km, which would
   *  otherwise re-key the saved search off the shared cache pool. */
  radiusKm?: number
  searchOptions?: SavedSearchOptions
  savedCount: number
  isPaidUser: boolean
  onSaved: (search: SavedSearch) => void
}

export function SaveSearchModal({
  isOpen,
  onClose,
  defaultName,
  zip,
  radius,
  category,
  keyword,
  countryCode,
  radiusKm,
  searchOptions,
  savedCount,
  isPaidUser,
  onSaved,
}: SaveSearchModalProps) {
  const [name, setName] = useState(defaultName)
  const [isSaving, setIsSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [prevDefaultName, setPrevDefaultName] = useState(defaultName)
  const dialogRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)

  // Focus the name input on open, and trap focus / close on Escape while open
  useEffect(() => {
    if (!isOpen) return
    const dialog = dialogRef.current
    inputRef.current?.focus()
    inputRef.current?.select()

    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        e.preventDefault()
        onClose()
        return
      }
      if (e.key === 'Tab' && dialog) {
        const focusable = dialog.querySelectorAll<HTMLElement>(
          'a[href], button:not([disabled]), input:not([disabled]), textarea:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])'
        )
        if (focusable.length === 0) return
        const first = focusable[0]
        const last = focusable[focusable.length - 1]
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault()
          last.focus()
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault()
          first.focus()
        }
      }
    }

    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [isOpen, onClose])

  // Sync name when defaultName changes (new search performed) — adjust state during render
  if (prevDefaultName !== defaultName) {
    setPrevDefaultName(defaultName)
    setName(defaultName)
    setError(null)
  }

  if (!isOpen) return null

  const atLimit = !isPaidUser && savedCount >= 3

  async function handleSave() {
    if (atLimit || !name.trim()) return
    setIsSaving(true)
    setError(null)
    try {
      const res = await fetch('/api/saved-searches', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        // countryCode / radiusKm are only sent for worldwide searches. The API
        // drops them silently if the columns have not been migrated in yet, so
        // saving keeps working either way.
        body: JSON.stringify({
          name: name.trim(),
          zip,
          radius,
          category,
          keyword,
          searchOptions,
          ...(countryCode ? { countryCode } : {}),
          ...(radiusKm != null ? { radiusKm } : {}),
        }),
      })
      const data = await res.json() as { search?: SavedSearch; error?: string; limitReached?: boolean; limit?: number }
      if (!res.ok) {
        if (data.limitReached) {
          setError(`You've reached your ${data.limit ?? 3} saved-search limit.`)
        } else {
          setError(data.error || 'Failed to save search. Please try again.')
        }
        return
      }
      onSaved(data.search!)
      onClose()
    } catch {
      setError('Failed to save search. Please try again.')
    } finally {
      setIsSaving(false)
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-ink/40 backdrop-blur-sm p-4"
      onClick={(e) => { if (e.target === e.currentTarget) onClose() }}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="save-search-title"
        className="w-full max-w-sm rounded-3xl border border-sand bg-card p-6 shadow-xl"
      >
        <div className="flex items-center justify-between mb-4">
          <h2 id="save-search-title" className="font-display text-base font-bold text-ink">Save this search</h2>
          <button
            onClick={onClose}
            aria-label="Close"
            className="flex h-7 w-7 items-center justify-center rounded-lg text-stone hover:bg-paper-2 hover:text-ink transition-colors"
          >
            <X className="h-4 w-4 shrink-0" />
          </button>
        </div>

        <div className="space-y-4">
          <div>
            <label
              htmlFor="save-search-name"
              className="block text-sm font-medium text-ink-soft mb-1.5"
            >
              Name
            </label>
            <input
              id="save-search-name"
              ref={inputRef}
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter') handleSave() }}
              className="w-full rounded-xl border border-sand bg-paper px-3 py-2 text-sm text-ink placeholder:text-stone focus:border-signal focus:outline-none focus:ring-2 focus:ring-signal/20"
              placeholder="e.g. HVAC contractors near 90210"
            />
          </div>

          {!isPaidUser && (
            <p className="text-xs text-stone">
              <span className="font-mono">{savedCount}</span> of <span className="font-mono">3</span> saved searches used on Free
            </p>
          )}

          {error && (
            <p className="text-xs text-red-600">{error}</p>
          )}

          <div className="flex gap-2 pt-1">
            <button
              onClick={onClose}
              className="flex-1 rounded-full border border-sand px-4 py-2 text-sm font-medium text-ink-soft hover:bg-paper-2 transition-colors"
            >
              Cancel
            </button>
            <button
              onClick={handleSave}
              disabled={isSaving || !name.trim() || atLimit}
              className="flex-1 rounded-full bg-signal px-4 py-2 text-sm font-semibold text-white hover:bg-signal-600 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {isSaving ? 'Saving…' : 'Save search'}
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
