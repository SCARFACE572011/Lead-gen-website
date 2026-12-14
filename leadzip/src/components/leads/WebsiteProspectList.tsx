'use client'

import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { ArrowUpRight, BookmarkCheck, X } from 'lucide-react'
import { SaveLeadButton, type SaveAction } from './SaveLeadButton'
import { getWebsiteCheck, websiteCheckHostname } from '@/lib/leadOpportunity'
import { firstLeadTask } from '@/lib/firstLeadTask'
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
  actionError?: ReactNode
  emptyMessage: ReactNode
  tabs: ReactNode
  saveGuide?: ReactNode
  highlightSave?: boolean
  firstSavedId?: string
  footer?: ReactNode
  renderTools: (lead: Lead) => ReactNode
  onSave: SaveAction
  savingIds: ReadonlySet<string>
  errorLeadId?: string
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
const desktopQuery = '(min-width: 1024px)'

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

function RemoveSavedLead({ lead, onSave }: { lead: Lead; onSave: SaveAction }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const title = useId()
  const description = useId()

  // A modal inside the desktop panel would keep the page inert if a resize
  // hid that panel while the confirmation was open.
  useEffect(() => {
    const desktop = window.matchMedia(desktopQuery)
    const close = () => dialog.current?.close()
    desktop.addEventListener('change', close)
    return () => desktop.removeEventListener('change', close)
  }, [])

  return (
    <>
      <button type="button" aria-haspopup="dialog" onClick={() => dialog.current?.showModal()}
        className="focus-signal min-h-11 rounded-md text-xs text-stone underline underline-offset-4 hover:text-red-700">
        Remove saved lead
      </button>
      <dialog ref={dialog} aria-labelledby={title} aria-describedby={description}
        className="fixed inset-0 m-auto w-[calc(100%-2rem)] max-w-sm overscroll-contain rounded-2xl border border-sand bg-card p-5 text-ink shadow-xl backdrop:bg-black/40">
        <h3 id={title} className="break-words font-display text-xl font-bold leading-tight">Remove {lead.businessName}?</h3>
        <p id={description} className="mt-2 text-sm text-ink-soft">
          You’ll lose any notes and follow-up saved for this business.
        </p>
        <div className="mt-5 flex flex-wrap gap-2">
          <button type="button" onClick={() => dialog.current?.close()}
            className="focus-signal min-h-11 rounded-lg bg-forest px-3 text-sm font-semibold text-white hover:underline">
            Keep lead
          </button>
          <button type="button" onClick={() => {
            dialog.current?.close()
            void onSave(lead, 'remove')
          }} className="focus-signal min-h-11 rounded-lg px-3 text-sm font-semibold text-red-700 hover:underline">
            Delete lead
          </button>
        </div>
      </dialog>
    </>
  )
}

function EvidenceDetail({ lead, opportunity, saved, saving, actionError, onSave, renderTools, guided, firstSaved, mobile = false }: {
  lead: Lead
  opportunity?: RankedOpportunity
  saved: boolean
  saving: boolean
  actionError?: ReactNode
  onSave: WebsiteProspectListProps['onSave']
  renderTools: WebsiteProspectListProps['renderTools']
  guided?: boolean
  firstSaved: boolean
  mobile?: boolean
}) {
  const [toolsOpen, setToolsOpen] = useState(false)
  const priority = opportunity?.priority ?? 'directory'
  const check = opportunity?.checkedAt ? getWebsiteCheck(lead) : undefined
  const email = lead.emailConfidence === 'verified' ? lead.email : undefined
  const listedWebsite = /^https?:\/\//i.test(lead.website) ? lead.website : undefined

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
          {(guided || firstSaved) && (
            <p className="mt-2 text-sm leading-relaxed text-ink-soft">
              <strong className="font-semibold text-forest">Try this first. </strong>
              {firstLeadTask(lead, priority)}
            </p>
          )}
          {check && check.findings.length > 0 && (
            <ul className="mt-1 space-y-1 text-sm leading-relaxed text-ink-soft">
              {check.findings.map((finding) => <li key={finding}>{findingDetails[finding]}</li>)}
            </ul>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          {firstSaved && !saving && (
            <span role="status" className="inline-flex items-center gap-1.5 text-sm font-semibold text-forest">
              <BookmarkCheck className="size-4" aria-hidden="true" />
              Saved<span className="sr-only"> {lead.businessName}</span>
            </span>
          )}
          <SaveLeadButton lead={lead} saved={saved} busy={saving} onSave={onSave} primary suggestNote={firstSaved} />
          {guided && !saving && <span className="text-xs text-stone">Add a note after saving.</span>}
          {saved && !saving && !firstSaved && <RemoveSavedLead lead={lead} onSave={onSave} />}
        </div>
        {actionError && <p role="alert" className="break-words text-sm text-red-700">{actionError}</p>}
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
          {lead.address?.trim() && (
            <div className="flex items-baseline justify-between gap-3">
              <dt className="shrink-0 text-stone">Address</dt>
              <dd className="min-w-0 break-words text-right text-ink">{lead.address}</dd>
            </div>
          )}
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
        {firstSaved && !saving && <RemoveSavedLead lead={lead} onSave={onSave} />}
        <details open={toolsOpen} onToggle={(event) => setToolsOpen(event.currentTarget.open)}>
          <summary className="focus-signal min-h-9 cursor-pointer rounded-md py-2 text-xs font-semibold text-forest">More lead tools</summary>
          {toolsOpen && renderTools(lead)}
        </details>
      </div>
    </>
  )
}

export function WebsiteProspectList({
  leads, opportunities, savedIds, savingIds, errorLeadId, selectedIds, selectionEnabled, actionError, emptyMessage, tabs, saveGuide, highlightSave, firstSavedId, footer, renderTools, onSave, onSelect,
}: WebsiteProspectListProps) {
  const [activeLeadId, setActiveLeadId] = useState<string>()
  const [dialogLeadId, setDialogLeadId] = useState<string>()
  const dialogRef = useRef<HTMLDialogElement>(null)
  const activeLead = leads.find(({ id }) => id === activeLeadId) ?? leads[0]
  const dialogLead = leads.find(({ id }) => id === dialogLeadId)

  function details(lead: Lead, mobile = false) {
    return <EvidenceDetail key={lead.id} lead={lead} opportunity={opportunities.get(lead.id)}
      saved={savedIds.has(lead.id)} saving={savingIds.has(lead.id)} guided={highlightSave}
      firstSaved={firstSavedId === lead.id && savedIds.has(lead.id)}
      actionError={errorLeadId === lead.id ? actionError : undefined}
      onSave={onSave} renderTools={renderTools} mobile={mobile} />
  }

  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog) return
    if (dialogLead && !dialog.open) dialog.showModal()
    if (!dialogLead && dialog.open) dialog.close()
  }, [dialogLead])

  useEffect(() => {
    const desktop = window.matchMedia(desktopQuery)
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
        {saveGuide}
        {leads.length > 0 ? (
          <ul className="divide-y divide-sand" aria-label="Matching businesses">
            {leads.map((lead) => {
              const opportunity = opportunities.get(lead.id)
              const priority = opportunity?.priority ?? 'directory'
              const active = activeLead?.id === lead.id
              const saved = savedIds.has(lead.id)
              const host = lead.website && websiteCheckHostname(lead.website)
              return (
                <li key={lead.id} className={cn('grid min-w-0 grid-cols-[auto_minmax(0,1fr)] border-l-[3px]', active ? 'border-l-emerald-700 bg-[#f0f6f0]' : 'border-l-transparent bg-card hover:bg-paper')}>
                  {selectionEnabled && (
                    <label className="flex size-11 shrink-0 cursor-pointer items-center justify-center">
                      <input type="checkbox" aria-label={`Select ${lead.businessName}`} checked={selectedIds.has(lead.id)}
                        onChange={event => {
                          if (event.target.checked) setActiveLeadId(lead.id)
                          onSelect(lead.id)
                        }} className="size-4 accent-signal" />
                    </label>
                  )}
                  <div className="relative col-start-2 min-w-0">
                    <button type="button" aria-pressed={active} onClick={() => {
                      setActiveLeadId(lead.id)
                      if (!window.matchMedia(desktopQuery).matches) setDialogLeadId(lead.id)
                    }} className={cn('focus-signal grid w-full min-w-0 gap-2 px-3.5 py-3.5 text-left sm:px-4 sm:py-4', selectionEnabled && 'pl-1')}>
                      <span className="flex min-w-0 flex-wrap items-start justify-between gap-x-2 gap-y-1 sm:flex-nowrap">
                        <span className="min-w-0 break-words">
                          <span className="block font-display text-base font-bold leading-tight text-ink">{lead.businessName}</span>
                          <span className="mt-0.5 block text-xs text-stone">{location(lead)}</span>
                        </span>
                        <Status priority={priority} />
                      </span>
                      <span className="break-words text-sm font-semibold leading-snug text-ink">
                        {priority === 'directory' && host && !opportunity?.checkedAt
                          ? host : opportunity?.reason || 'Listed in this search area.'}
                      </span>
                      <span className="flex min-h-11 flex-wrap items-center gap-x-1 pr-32 text-xs leading-snug text-stone">
                        {opportunity?.checkedAt && <>Checked <time dateTime={opportunity.checkedAt}>{dateFormat.format(new Date(opportunity.checkedAt))}</time> · </>}
                        {lead.phone?.trim() ? 'Phone listed' : lead.email && lead.emailConfidence === 'verified' ? 'Verified email' : 'No phone listed'}
                      </span>
                    </button>
                    <div className="absolute bottom-3.5 right-3.5 sm:bottom-4 sm:right-4">
                      <SaveLeadButton lead={lead} saved={saved} busy={savingIds.has(lead.id)} onSave={(target, action) => {
                        setActiveLeadId(target.id)
                        return onSave(target, action)
                      }} primary={highlightSave && active && !saved} suggestNote={firstSavedId === lead.id} />
                    </div>
                  </div>
                  {!dialogLead && errorLeadId === lead.id && actionError ? (
                    <p role="alert" className="col-span-full break-words px-3.5 pb-3.5 text-sm text-red-700 lg:hidden">{actionError}</p>
                  ) : highlightSave && active && (
                    <p className="col-start-2 px-3.5 pb-3.5 text-sm leading-snug text-ink-soft lg:hidden">{firstLeadTask(lead, priority)}</p>
                  )}
                </li>
              )
            })}
          </ul>
        ) : (
          <div className="p-4 text-sm text-stone">{emptyMessage}</div>
        )}
        {footer}
      </div>

      {activeLead && (
        <aside aria-label="Selected lead details" className="hidden min-w-0 rounded-2xl border border-sand bg-card lg:sticky lg:top-4 lg:block lg:max-h-[calc(100dvh-2rem)] lg:overflow-y-auto">
          {details(activeLead)}
        </aside>
      )}
      <dialog ref={dialogRef} aria-labelledby="search-lead-dialog-name" onClose={event => {
        // React also bubbles the nested removal dialog’s close event.
        if (event.target === event.currentTarget) setDialogLeadId(undefined)
      }} className="fixed inset-x-0 bottom-0 top-auto m-0 max-h-[88dvh] w-full max-w-none overflow-auto overscroll-contain rounded-t-2xl border-0 bg-card text-ink backdrop:bg-black/40">
        {dialogLead && <>
          <button type="button" aria-label="Close lead details" onClick={() => dialogRef.current?.close()}
            className="focus-signal absolute right-3 top-3 z-10 grid size-11 place-items-center rounded-full bg-white/15 text-white hover:bg-white/25">
            <X className="size-5" aria-hidden="true" />
          </button>
          {details(dialogLead, true)}
        </>}
      </dialog>
    </div>
  )
}
