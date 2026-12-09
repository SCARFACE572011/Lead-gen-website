'use client'

import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { ArrowRight, CalendarDays, MapPin } from 'lucide-react'
import FollowUpControl, { useLocalCalendarDate } from '@/components/leads/FollowUpControl'
import { WebsiteCheckSummary } from '@/components/leads/WebsiteCheckSummary'
import type { LeadFollowUp } from '@/lib/leadFollowUp'
import type { Lead } from '@/types/lead'

export interface DashboardFollowUp extends Pick<Lead, 'website' | 'opportunityEvidence'> {
  id: string
  businessName: string
  notes: string | null
  dueOn: string
  revision: string | null
}

const textLink = 'inline-flex min-h-11 items-center gap-2 rounded-sm text-sm font-semibold text-signal hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-signal'

function TerritoryPreview({ accountId }: { accountId?: string }) {
  const [summary, setSummary] = useState<{ count?: number; territoryCount: number }>()

  useEffect(() => {
    if (!accountId) return
    const controller = new AbortController()
    void fetch('/api/saved-searches', { cache: 'no-store', signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) return
        const data = await response.json() as { searches?: unknown[]; territoryUpdateCount?: number }
        if (!controller.signal.aborted && Array.isArray(data.searches)) {
          setSummary({ count: data.territoryUpdateCount, territoryCount: data.searches.length })
        }
      })
      .catch(() => {
        // The territory page can retry if a preview could not load.
      })
    return () => controller.abort()
  }, [accountId])

  const count = summary?.count

  return (
    <aside className="flex flex-col items-start gap-3 border-t border-sand bg-paper-2 p-4 sm:p-6 md:border-t-0 md:border-l">
      <div>
        <div className="flex items-center gap-2.5">
          <MapPin className="h-5 w-5 shrink-0 text-signal" aria-hidden="true" />
          <h2 className="font-display text-lg font-extrabold text-ink">Territory updates</h2>
        </div>
        <p className="mt-2 text-sm leading-relaxed text-ink-soft">
          {count != null && count > 0
            ? `${count.toLocaleString()} ${count === 1 ? 'update to review' : 'updates to review'} across your saved searches.`
            : summary?.territoryCount === 0
              ? 'Save a city and trade to keep track of new matches and website findings.'
              : count === 0
                ? 'You’re caught up on your saved territories.'
                : 'Review newly matched businesses and changed website findings in your saved territories.'}
        </p>
      </div>
      <Link href={summary?.territoryCount === 0 ? '/search' : '/saved-searches#territory-updates'} className={textLink}>
        {summary?.territoryCount === 0 ? 'Find a territory' : 'Open saved territories'}
        <ArrowRight className="h-4 w-4" aria-hidden="true" />
      </Link>
    </aside>
  )
}

export function ProspectingOverview({ accountId, followUps }: {
  accountId?: string
  followUps: DashboardFollowUp[] | null
}) {
  const router = useRouter()
  const today = useLocalCalendarDate()
  const titleRef = useRef<HTMLHeadingElement>(null)
  const [committed, setCommitted] = useState<{ source: typeof followUps; changes: Record<string, LeadFollowUp> }>({ source: followUps, changes: {} })
  const changes = committed.source === followUps ? committed.changes : {}
  const rows = (followUps ?? []).flatMap((lead) => {
    const change = changes[lead.id]
    if (change == null) return [lead]
    return change.dueOn == null ? [] : [{ ...lead, dueOn: change.dueOn, revision: change.revision }]
  }).sort((a, b) => a.dueOn.localeCompare(b.dueOn))
  const due = today ? rows.filter((lead) => lead.dueOn <= today) : []
  const upcoming = today ? rows.filter((lead) => lead.dueOn > today) : rows

  function applyFollowUp(change: LeadFollowUp) {
    const active = document.activeElement
    setCommitted((previous) => ({
      source: followUps,
      changes: { ...(previous.source === followUps ? previous.changes : {}), [change.id]: change },
    }))
    if (active instanceof HTMLElement && active.closest('[data-quick-follow-up]')) {
      requestAnimationFrame(() => {
        if (!active.isConnected && document.activeElement === document.body) titleRef.current?.focus()
      })
    }
    router.refresh()
  }

  function row(lead: DashboardFollowUp, urgent: boolean) {
    return (
      <li key={lead.id} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 py-3 last:pb-0" data-quick-follow-up={urgent ? '' : undefined}>
        <div className="min-w-0 flex-1 basis-44">
          <p className="break-words text-sm font-bold text-ink">{lead.businessName}</p>
          {lead.notes && <p className="mt-1 line-clamp-2 break-words text-sm text-ink-soft">{lead.notes}</p>}
          <WebsiteCheckSummary lead={lead} className="mt-1" />
        </div>
        {accountId && (
          <FollowUpControl
            leadId={lead.id}
            businessName={lead.businessName}
            dueOn={lead.dueOn}
            revision={lead.revision}
            accountId={accountId}
            quickActions={urgent}
            onChange={applyFollowUp}
          />
        )}
      </li>
    )
  }

  return (
    <div className="grid overflow-hidden rounded-2xl border border-sand bg-card md:grid-cols-[minmax(0,1fr)_minmax(12rem,0.42fr)]">
      <section aria-labelledby="dashboard-follow-ups" className="min-w-0">
        <div className="flex flex-wrap items-center justify-between gap-x-3 bg-forest px-4 py-3 text-white sm:px-6">
          <div className="flex items-center gap-2.5">
            <CalendarDays className="size-5 shrink-0 text-lime" aria-hidden="true" />
            <h2 id="dashboard-follow-ups" ref={titleRef} tabIndex={-1} className="font-display text-lg font-extrabold outline-offset-4">Follow-ups</h2>
          </div>
          <Link href="/saved" className="inline-flex min-h-11 items-center gap-1.5 rounded-sm text-xs font-semibold text-white hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-lime">
            Saved leads <ArrowRight className="size-3.5" aria-hidden="true" />
          </Link>
        </div>
        <div className="space-y-4 p-4 sm:p-6">
          {accountId && followUps === null ? (
            <p className="text-sm leading-relaxed text-ink-soft" role="status">Follow-ups couldn’t load. Try refreshing the dashboard.</p>
          ) : rows.length === 0 ? (
            <p className="text-sm leading-relaxed text-ink-soft" role="status">Set a follow-up date on a saved lead to see it here.</p>
          ) : (
            <>
              {today && (
                <div>
                  <h3 className="text-sm font-bold text-ink">Due today or overdue</h3>
                  {due.length > 0
                    ? <ul className="divide-y divide-sand">{due.map((lead) => row(lead, true))}</ul>
                    : <p className="mt-1 text-sm text-ink-soft" role="status">You’re caught up for today.</p>}
                </div>
              )}
              {upcoming.length > 0 && (
                <details className="border-t border-sand pt-1">
                  <summary className="focus-signal min-h-11 cursor-pointer rounded-sm py-3 text-sm font-semibold text-ink">Upcoming follow-ups</summary>
                  <ul className="divide-y divide-sand border-t border-sand">{upcoming.map((lead) => row(lead, false))}</ul>
                </details>
              )}
            </>
          )}
        </div>
      </section>
      <TerritoryPreview key={accountId ?? 'guest'} accountId={accountId} />
    </div>
  )
}
