'use client'

import { useEffect, useRef, useState, type ReactNode } from 'react'
import { ArrowUpRight, Bookmark, BookmarkCheck, Loader2, X } from 'lucide-react'
import { getWebsiteCheck } from '@/lib/leadOpportunity'
import type { OutreachOpportunity, OutreachPriority } from '@/lib/outreachOpportunity'
import { cn } from '@/lib/utils'
import type { Lead } from '@/types/lead'

type RankedOpportunity = OutreachOpportunity & { rank: number }

interface WebsiteProspectListProps {
  leads: Lead[]
  opportunities: ReadonlyMap<string, RankedOpportunity>
  savedIds: ReadonlySet<string>
  selectedIds: ReadonlySet<string>
  selectionEnabled: boolean
  actionError?: string
  emptyMessage: string
  tabs: ReactNode
  footer?: ReactNode
  renderTools: (lead: Lead) => ReactNode
  onSave: (lead: Lead) => Promise<void>
  onSelect: (id: string) => void
}

const statusLabels: Record<OutreachPriority, string> = {
  verified: 'Verified',
  research: 'Needs research',
  directory: 'Directory match',
}

const dateFormat = new Intl.DateTimeFormat('en', { month: 'short', day: 'numeric', timeZone: 'UTC' })
const fullDateFormat = new Intl.DateTimeFormat('en', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' })

const findingDetails = {
  missing_viewport: 'The page was missing the tag that tells a mobile browser how to size the page for the screen.',
  missing_page_title: 'The page source did not include a title for browser tabs and search engines.',
  http_connection: 'The checked page loaded over HTTP, which does not encrypt the connection.',
}

const proofLink = 'focus-signal inline-flex items-center gap-1 break-all rounded-sm font-semibold text-forest underline decoration-sand underline-offset-2 hover:decoration-forest'

function Status({ priority, inverted = false }: { priority: OutreachPriority; inverted?: boolean }) {
  return (
    <span className={cn(
      'inline-flex shrink-0 rounded-md px-2 py-1 text-xs font-semibold leading-tight',
      inverted ? (priority === 'verified' ? 'bg-lime text-forest' : 'bg-white/15 text-white')
        : priority === 'verified' ? 'bg-emerald-100 text-emerald-950'
          : priority === 'research' ? 'bg-amber-100 text-amber-950' : 'bg-paper-2 text-ink-soft',
    )}>{statusLabels[priority]}</span>
  )
}

function location(lead: Lead) {
  return [lead.city, lead.state].filter(Boolean).join(', ') || lead.zipCode
}

function EvidenceDetail({ lead, opportunity, saved, actionError, onSave, renderTools, mobile = false }: {
  lead: Lead
  opportunity?: RankedOpportunity
  saved: boolean
  actionError?: string
  onSave: WebsiteProspectListProps['onSave']
  renderTools: WebsiteProspectListProps['renderTools']
  mobile?: boolean
}) {
  const [saving, setSaving] = useState(false)
  const [toolsOpen, setToolsOpen] = useState(false)
  const priority = opportunity?.priority ?? 'directory'
  const check = opportunity?.checkedAt ? getWebsiteCheck(lead) : undefined
  const email = lead.emailConfidence === 'verified' ? lead.email : undefined
  const listedWebsite = /^https?:\/\//i.test(lead.website) ? lead.website : undefined

  async function save() {
    setSaving(true)
    try { await onSave(lead) } finally { setSaving(false) }
  }

  return (
    <>
      <header className={cn('bg-forest px-5 py-5 text-white', mobile && 'pr-14')}>
        <Status priority={priority} inverted />
        <h3 id={mobile ? 'search-lead-dialog-name' : undefined} className="mt-2 break-words font-display text-2xl font-bold leading-tight tracking-tight">{lead.businessName}</h3>
        <p className="mt-1 text-sm text-white/80">{[lead.category, location(lead)].filter(Boolean).join(' · ')}</p>
      </header>
      <div className="space-y-4 p-5">
        <div>
          <p className="font-display text-base font-bold text-ink">{opportunity?.reason || 'Listed in this search area.'}</p>
          {check && check.findings.length > 0 && (
            <ul className="mt-1 space-y-1 text-sm leading-relaxed text-ink-soft">
              {check.findings.map((finding) => <li key={finding}>{findingDetails[finding]}</li>)}
            </ul>
          )}
        </div>
        <dl className="space-y-2 border-y border-sand py-3 text-xs">
          {check && <>
            <div className="flex justify-between gap-3">
              <dt className="text-stone">Last checked</dt>
              <dd className="text-right font-semibold text-forest"><time dateTime={check.checkedAt}>{fullDateFormat.format(new Date(check.checkedAt))}</time></dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="shrink-0 text-stone">Evidence</dt>
              <dd className="min-w-0 text-right"><a href={check.checkedPage} target="_blank" rel="noopener noreferrer" className={proofLink}>View checked page <ArrowUpRight className="size-3 shrink-0" aria-hidden="true" /></a></dd>
            </div>
          </>}
          {listedWebsite && (
            <div className="flex items-baseline justify-between gap-3">
              <dt className="shrink-0 text-stone">Website</dt>
              <dd className="min-w-0 text-right"><a href={listedWebsite} target="_blank" rel="noopener noreferrer" className={proofLink}>{listedWebsite.replace(/^https?:\/\//i, '').replace(/\/$/, '')}</a></dd>
            </div>
          )}
          <div className="flex items-baseline justify-between gap-3">
            <dt className="shrink-0 text-stone">Contact</dt>
            <dd className="grid min-w-0 justify-items-end gap-1 text-right">
              {lead.phone?.trim() && <a href={`tel:${lead.phone}`} className={proofLink}>{lead.phone}</a>}
              {email && <a href={`mailto:${email}`} className={proofLink}>{email}</a>}
              {!lead.phone?.trim() && !email && <span className="font-medium text-ink-soft">No phone or verified email listed</span>}
            </dd>
          </div>
          {lead.listingSource === 'overture_places' && (
            <div className="flex justify-between gap-3">
              <dt className="shrink-0 text-stone">Listing source</dt>
              <dd className="min-w-0 text-right"><a href="https://docs.overturemaps.org/attribution/" target="_blank" rel="noopener noreferrer" className={proofLink}>Overture Maps Places</a></dd>
            </div>
          )}
        </dl>
        <div className="flex flex-wrap items-center gap-3">
          <button type="button" disabled={saving} onClick={() => void save()}
            className={cn('focus-signal inline-flex min-h-11 items-center gap-2 rounded-lg px-3.5 text-sm font-bold disabled:opacity-60',
              saved ? 'border border-sand bg-paper text-forest hover:bg-paper-2' : 'bg-signal text-white hover:bg-signal-600')}>
            {saving ? <Loader2 className="size-4 motion-safe:animate-spin" aria-hidden="true" />
              : saved ? <BookmarkCheck className="size-4" aria-hidden="true" /> : <Bookmark className="size-4" aria-hidden="true" />}
            {saved ? 'Remove saved lead' : 'Save lead'}
          </button>
          {saved && <span role="status" className="text-xs font-medium text-forest">In your saved leads</span>}
        </div>
        {mobile && actionError && <p role="alert" className="text-sm text-red-700">{actionError}</p>}
        <details open={toolsOpen} onToggle={(event) => setToolsOpen(event.currentTarget.open)}>
          <summary className="focus-signal min-h-9 cursor-pointer rounded-md py-2 text-xs font-semibold text-forest">More lead tools</summary>
          {toolsOpen && renderTools(lead)}
        </details>
      </div>
    </>
  )
}

export function WebsiteProspectList({
  leads, opportunities, savedIds, selectedIds, selectionEnabled, actionError, emptyMessage, tabs, footer, renderTools, onSave, onSelect,
}: WebsiteProspectListProps) {
  const [activeLeadId, setActiveLeadId] = useState<string>()
  const [dialogLeadId, setDialogLeadId] = useState<string>()
  const dialogRef = useRef<HTMLDialogElement>(null)
  const activeLead = leads.find(({ id }) => id === activeLeadId) ?? leads[0]
  const dialogLead = leads.find(({ id }) => id === dialogLeadId)

  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog) return
    if (dialogLead && !dialog.open) dialog.showModal()
    if (!dialogLead && dialog.open) dialog.close()
  }, [dialogLead])

  useEffect(() => {
    const desktop = window.matchMedia('(min-width: 1024px)')
    function closeMobileSheet(event: MediaQueryListEvent) {
      if (event.matches) setDialogLeadId(undefined)
    }
    desktop.addEventListener('change', closeMobileSheet)
    return () => desktop.removeEventListener('change', closeMobileSheet)
  }, [])

  return (
    <div className={cn('grid min-w-0 items-start gap-4', activeLead && 'lg:grid-cols-[minmax(0,1.75fr)_minmax(16rem,1fr)]')}>
      <div className="min-w-0 overflow-hidden rounded-2xl border border-sand bg-card">
        {tabs}
        {leads.length > 0 ? (
          <ul className="divide-y divide-sand" aria-label="Matching businesses">
            {leads.map((lead) => {
              const opportunity = opportunities.get(lead.id)
              const priority = opportunity?.priority ?? 'directory'
              const active = activeLead?.id === lead.id
              const saved = savedIds.has(lead.id)
              return (
                <li key={lead.id} className={cn('flex min-w-0 border-l-[3px]', active ? 'border-l-emerald-700 bg-[#f0f6f0]' : 'border-l-transparent bg-card hover:bg-paper')}>
                  {selectionEnabled && (
                    <label className="flex size-11 shrink-0 cursor-pointer items-center justify-center">
                      <input type="checkbox" aria-label={`Select ${lead.businessName}`} checked={selectedIds.has(lead.id)}
                        onChange={() => onSelect(lead.id)} className="size-4 accent-signal" />
                    </label>
                  )}
                  <button type="button" aria-pressed={active} onClick={() => {
                    setActiveLeadId(lead.id)
                    if (!window.matchMedia('(min-width: 1024px)').matches) setDialogLeadId(lead.id)
                  }} className={cn('focus-signal grid min-w-0 grow gap-2 px-3.5 py-3.5 text-left sm:px-4 sm:py-4', selectionEnabled && 'pl-1')}>
                    <span className="flex min-w-0 flex-wrap items-start justify-between gap-x-2 gap-y-1 sm:flex-nowrap">
                      <span className="min-w-0 break-words">
                        <span className="block font-display text-base font-bold leading-tight text-ink">{lead.businessName}</span>
                        <span className="mt-0.5 block text-xs text-stone">{[location(lead), saved ? 'Saved' : ''].filter(Boolean).join(' · ')}</span>
                      </span>
                      <Status priority={priority} />
                    </span>
                    <span className="text-sm font-semibold leading-snug text-ink">{opportunity?.reason || 'Listed in this search area.'}</span>
                    <span className="text-xs leading-snug text-stone">
                      {opportunity?.checkedAt && <>Checked <time dateTime={opportunity.checkedAt}>{dateFormat.format(new Date(opportunity.checkedAt))}</time> · </>}
                      {lead.phone?.trim() ? 'Phone listed' : lead.email && lead.emailConfidence === 'verified' ? 'Verified email' : 'No phone listed'}
                    </span>
                  </button>
                </li>
              )
            })}
          </ul>
        ) : (
          <p role="status" className="p-4 text-sm text-stone">{emptyMessage}</p>
        )}
        {footer}
      </div>

      {activeLead && (
        <aside aria-label="Selected lead details" className="hidden min-w-0 overflow-hidden rounded-2xl border border-sand bg-card lg:block">
          <EvidenceDetail key={activeLead.id} lead={activeLead} opportunity={opportunities.get(activeLead.id)} saved={savedIds.has(activeLead.id)} onSave={onSave} renderTools={renderTools} />
        </aside>
      )}
      <dialog ref={dialogRef} aria-labelledby="search-lead-dialog-name" onClose={() => setDialogLeadId(undefined)}
        className="fixed inset-x-0 bottom-0 top-auto m-0 max-h-[88dvh] w-full max-w-none overflow-auto rounded-t-2xl border-0 bg-card text-ink backdrop:bg-black/40">
        {dialogLead && <>
          <button type="button" aria-label="Close lead details" onClick={() => dialogRef.current?.close()}
            className="focus-signal absolute right-3 top-3 z-10 grid size-11 place-items-center rounded-full bg-white/15 text-white hover:bg-white/25">
            <X className="size-5" aria-hidden="true" />
          </button>
          <EvidenceDetail key={dialogLead.id} lead={dialogLead} opportunity={opportunities.get(dialogLead.id)} saved={savedIds.has(dialogLead.id)}
            actionError={actionError} onSave={onSave} renderTools={renderTools} mobile />
        </>}
      </dialog>
    </div>
  )
}
