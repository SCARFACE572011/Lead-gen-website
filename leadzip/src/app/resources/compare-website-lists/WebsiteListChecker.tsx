'use client'

import { useId, useRef, useState } from 'react'
import Link from 'next/link'
import { Copy, Link2, LockKeyhole, MapPin } from 'lucide-react'
import { createWebsiteCheckerTracker, hasAnalyticsConsent } from '@/lib/analytics'
import { compareWebsiteLists } from '@/lib/compareWebsiteLists'
import { cn } from '@/lib/utils'

const example = [
  'www.example.org/services\nstudio.example.com\nexample.net',
  'https://example.org\nroofing.example.net\nwww.example.net/jobs\ndental.example.org',
]
const groups = [
  { key: 'secondOnly', label: 'New in second', color: 'bg-lime' },
  { key: 'shared', label: 'In both', color: 'bg-[#ffe4a9]' },
  { key: 'firstOnly', label: 'First only', color: 'bg-[#91b6ae]' },
] as const
type Group = typeof groups[number]['key']
type Comparison = ReturnType<typeof compareWebsiteLists>

export function WebsiteListChecker({ toolUrl }: { toolUrl: string }) {
  const [inputs, setInputs] = useState(['', ''])
  const [comparison, setComparison] = useState<Comparison>()
  const [error, setError] = useState('')
  const [shareStatus, setShareStatus] = useState('')
  const [recordStep] = useState(createWebsiteCheckerTracker)
  const searchNote = useId()
  const firstInput = useRef<HTMLTextAreaElement>(null)
  const results = useRef<HTMLHeadingElement>(null)
  const blank = inputs.every(value => !value.trim())

  function update(next: string[]) {
    setShareStatus('')
    setInputs(next)
    setComparison(undefined)
    setError('')
  }

  function compare(lists: string[]) {
    if (lists.some(value => value.length > 150000)) {
      setError('Split your lists into smaller batches of up to 150,000 characters per box.')
      return
    }
    const counts = compareWebsiteLists(lists[0], lists[1])
    if (!counts.shared.length && (!counts.firstOnly.length || !counts.secondOnly.length)) {
      setError('Enter at least one valid website in each list, one per line. For a spreadsheet, paste just the website column.')
      return
    }
    setComparison(counts)
    setError('')
    // Only "Try an example" uses this array. Every edit creates a new one.
    recordStep('website_checker_compared', lists === example)
    requestAnimationFrame(() => {
      results.current?.focus({ preventScroll: true })
      if (results.current && results.current.getBoundingClientRect().top > window.innerHeight * 0.45) {
        results.current.scrollIntoView({ block: 'start' })
      }
    })
  }

  return (
    <section className="mt-6 overflow-hidden rounded-2xl border border-sand bg-card shadow-card" aria-label="Website list checker">
      <div className="p-4 sm:p-6">
        <div className="grid gap-4 sm:grid-cols-2">
          {['First list', 'Second list'].map((label, index) => (
            <label className="block min-w-0" key={label}>
              <span className="font-display text-lg font-bold">{label}</span>{' '}
              <span className="ml-2 text-sm text-stone">{index === 0 ? 'Already reviewed' : 'Latest search'}</span>
              <textarea ref={index === 0 ? firstInput : undefined} value={inputs[index]} rows={4}
                placeholder={index === 0 ? 'e.g. example.org/services' : 'e.g. www.example.org'} autoCapitalize="off" autoComplete="off" autoCorrect="off" spellCheck={false}
                onChange={event => update(inputs.map((value, i) => index === i ? event.target.value : value))}
                className="focus-signal mt-2 block min-h-24 w-full resize-y rounded-xl border border-sand bg-paper p-3 font-mono text-base leading-relaxed text-ink placeholder:text-stone sm:min-h-40 sm:text-sm" />
            </label>
          ))}
        </div>
        {error && <p role="alert" className="mt-3 text-sm font-semibold text-signal">{error}</p>}
        <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2">
          <button type="button" onClick={() => compare(inputs)} className="focus-signal min-h-11 rounded-lg bg-signal px-4 font-bold text-white hover:bg-signal-600">
            Compare lists
          </button>
          <button type="button" className="focus-signal min-h-11 rounded-sm text-sm font-semibold text-forest underline underline-offset-4"
            onClick={() => {
              if (blank) {
                update(example)
                compare(example)
              } else {
                update(['', ''])
                firstInput.current?.focus()
              }
            }}>
            {blank ? 'Try an example' : 'Clear both lists'}
          </button>
          <p className="flex items-center gap-1.5 text-sm text-ink-soft sm:ml-auto">
            <LockKeyhole className="size-4 shrink-0" aria-hidden="true" /> Your lists stay in this browser.
          </p>
        </div>
      </div>
      {comparison && (
        <div className="bg-forest p-4 text-white sm:p-6">
          <h2 ref={results} tabIndex={-1} className="scroll-mt-28 rounded-sm font-display text-2xl font-bold">
            {comparison.secondOnly.length} new {comparison.secondOnly.length === 1 ? 'domain' : 'domains'} in the second list
          </h2>
          <ComparisonResults comparison={comparison} onCopied={() => recordStep('website_checker_copied', inputs === example)} />
          <div className="mt-5 flex flex-wrap items-start gap-x-4 border-t border-white/20 pt-2 text-sm">
            <div>
              <button type="button" onClick={async () => {
                // Only the canonical link and fixed attribution are shared, never the pasted lists.
                try {
                  await navigator.clipboard.writeText(toolUrl + '?utm_source=share&utm_medium=referral&utm_campaign=website_checker')
                  setShareStatus('Link copied without your lists.')
                } catch {
                  setShareStatus('Copy the page address from your browser. Your lists are private.')
                }
              }} className="inline-flex min-h-11 items-center gap-2 font-semibold underline underline-offset-4">
                <Link2 className="size-4" aria-hidden="true" /> Copy a link to the empty tool
              </button>
              <p role="status">{shareStatus}</p>
            </div>
            <div className="max-w-sm sm:ml-auto">
              <Link href="/web-design-leads#search-my-area" prefetch={false} aria-describedby={searchNote}
                onClick={() => recordStep('website_checker_search_clicked', inputs === example)}
                className="inline-flex min-h-11 items-center gap-2 rounded-sm font-bold text-lime underline underline-offset-4 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-lime">
                <MapPin className="size-4 shrink-0" aria-hidden="true" /> Start a new local search
              </Link>
              <p id={searchNote} className="text-white/85">Your lists stay in this browser. The search won’t import them.</p>
            </div>
          </div>
        </div>
      )}
    </section>
  )
}

function ComparisonResults({ comparison, onCopied }: { comparison: Comparison; onCopied: () => void }) {
  const [selected, setSelected] = useState<Group>('secondOnly')
  const [feedback, setFeedback] = useState('')
  const output = useRef<HTMLTextAreaElement>(null)
  const domains = comparison[selected].join('\n')
  const total = groups.reduce((sum, { key }) => sum + comparison[key].length, 0)
  async function copy() {
    const consentAtClick = hasAnalyticsConsent()
    try {
      await navigator.clipboard.writeText(domains)
    } catch {
      output.current?.select()
      setFeedback('Select Copy from your device menu.')
      return
    }
    setFeedback('Copied')
    if (consentAtClick) onCopied()
  }

  return (
    <>
      <p className="mt-1 text-sm text-white/85">
        {total} distinct across both lists · {comparison.duplicates} {comparison.duplicates === 1 ? 'repeat' : 'repeats'} removed · {comparison.skipped} invalid {comparison.skipped === 1 ? 'row' : 'rows'} skipped
      </p>
      <div className="mt-5 flex h-2 overflow-hidden rounded-full" aria-hidden="true">
        {groups.map(({ key, color }) => (
          <span key={key} className={color} style={{ width: (comparison[key].length / total) * 100 + '%' }} />
        ))}
      </div>
      <div role="group" aria-label="Choose domains to copy" className="my-3 flex flex-wrap gap-x-3 sm:gap-x-6">
        {groups.map(({ key, label, color }) => (
          <button key={key} type="button" aria-pressed={key === selected} onClick={() => { setSelected(key); setFeedback('') }}
            className={cn('flex min-h-11 items-center gap-2 border-b-2 text-sm font-semibold', key === selected ? 'border-white' : 'border-transparent text-white/80 hover:text-white')}>
            <span className={cn('size-2.5 rounded-full', color)} aria-hidden="true" />
            {label} ({comparison[key].length})
          </button>
        ))}
      </div>
      {domains ? (
        <>
          <textarea ref={output} aria-label="Matching domains for the selected group" readOnly value={domains} rows={Math.min(comparison[selected].length, 6)}
            className="block w-full resize-y rounded-lg border border-white/25 bg-black/15 p-3 font-mono text-base leading-relaxed sm:text-sm" />
          <div className="mt-3 flex flex-wrap items-center gap-3">
            <button type="button" onClick={copy} className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-lime px-4 font-bold text-forest hover:bg-white">
              <Copy className="size-4" aria-hidden="true" /> Copy domains
            </button>
            <span role="status" className="text-sm">{feedback}</span>
          </div>
        </>
      ) : <p role="status" className="py-2 text-sm">No domains in this group. Choose another group above.</p>}
    </>
  )
}
