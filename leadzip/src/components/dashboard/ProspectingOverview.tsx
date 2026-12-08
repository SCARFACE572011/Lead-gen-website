'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { ArrowRight, CalendarDays, MapPin } from 'lucide-react'
import FollowUpControl from '@/components/leads/FollowUpControl'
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
    <div className="flex flex-col justify-between gap-3 bg-paper-2 p-5 sm:p-6">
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
    </div>
  )
}

export function ProspectingOverview({ accountId, followUps }: {
  accountId?: string
  followUps: DashboardFollowUp[] | null
}) {
  const [changes, setChanges] = useState<Record<string, LeadFollowUp>>({})
  const rows = (followUps ?? []).flatMap((lead) => {
    const change = changes[lead.id]
    if (change == null) return [lead]
    return change.dueOn == null ? [] : [{ ...lead, dueOn: change.dueOn, revision: change.revision }]
  }).sort((a, b) => a.dueOn.localeCompare(b.dueOn))

  return (
    <div className="grid overflow-hidden rounded-2xl border border-sand bg-card lg:grid-cols-[3fr_2fr] lg:divide-x lg:divide-sand">
      <section aria-labelledby="dashboard-follow-ups" className="border-b border-sand p-5 sm:p-6 lg:border-b-0">
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-0">
          <div className="flex items-center gap-2.5">
            <CalendarDays className="h-5 w-5 shrink-0 text-signal" aria-hidden="true" />
            <h2 id="dashboard-follow-ups" className="font-display text-lg font-extrabold text-ink">Follow-ups</h2>
          </div>
          <Link href="/saved" className={textLink}>Saved leads</Link>
        </div>
        {rows.length === 0 ? (
          <p className="mt-1 text-sm leading-relaxed text-ink-soft" role="status">
            {accountId && followUps === null
              ? 'Follow-ups couldn’t load. Try refreshing the dashboard.'
              : 'Set a follow-up date on a saved lead to see it here.'}
          </p>
        ) : (
          <ul className="divide-y divide-sand border-t border-sand">
            {rows.map((lead) => (
              <li key={lead.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 py-3 last:pb-0">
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
                    onChange={(change) => setChanges((previous) => ({ ...previous, [change.id]: change }))}
                  />
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
      <TerritoryPreview key={accountId ?? 'guest'} accountId={accountId} />
    </div>
  )
}
