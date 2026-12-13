'use client'

import { useId, useState, type ReactNode, type RefObject } from 'react'
import { ExternalLink, Phone, Trash2, Wand2, X } from 'lucide-react'
import { Sheet, SheetClose, SheetContent, SheetDescription, SheetTitle } from '@/components/ui/sheet'
import { LeadStageSelect } from '@/components/leads/PipelineBoard'
import { WebsiteCheckSummary } from '@/components/leads/WebsiteCheckSummary'
import { firstLeadTask } from '@/lib/firstLeadTask'
import { getOutreachOpportunity } from '@/lib/outreachOpportunity'
import type { SavedNoteDraft } from '@/lib/savedLeadClient'
import { STATUS_LABELS, type Lead, type LeadStatus, type PipelineStage } from '@/types/lead'

const secondaryAction = 'focus-signal inline-flex min-h-11 items-center gap-2 rounded-full border border-sand px-3 text-sm font-semibold text-ink hover:bg-paper-2'

type SavedLeadDetailsProps = {
  lead: Lead
  noteDraft?: SavedNoteDraft
  onClose: () => void
  returnToList?: RefObject<HTMLElement | null>
  onStageChange: (id: string, stage: PipelineStage) => void
  onStatusChange: (id: string, status: LeadStatus) => void
  onNotesChange: (id: string, notes: string) => Promise<void>
  onGenerate: (lead: Lead) => void
  onDelete: (id: string) => void
  followUp: ReactNode
}

export function SavedLeadDetails({ lead, noteDraft, onClose, returnToList, onStageChange, onStatusChange, onNotesChange, onGenerate, onDelete, followUp }: SavedLeadDetailsProps) {
  const [notes, setNotes] = useState(noteDraft?.notes ?? lead.notes)
  const saving = noteDraft?.state === 'saving'
  const failed = noteDraft?.state === 'failed'
  const noteId = useId()
  const statusId = useId()
  const location = [lead.city, lead.state].filter(Boolean).join(', ')
  const descriptor = [lead.category, location].filter(Boolean).join(' · ')

  // The first-save link leads straight to a place to record why the business
  // stood out. Keep the regular pipeline workflow unchanged for list clicks.
  const notesForm = (
    <form className={returnToList ? 'space-y-2' : 'space-y-2 border-t border-sand pt-4'} onSubmit={async (event) => {
      event.preventDefault()
      if (saving || notes === lead.notes) return
      await onNotesChange(lead.id, notes)
    }}>
      <label htmlFor={noteId} className="font-display text-base font-bold">Notes</label>
      {returnToList && !lead.notes && (
        <p id={noteId + '-hint'} className="text-sm text-ink-soft">
          {firstLeadTask(lead, getOutreachOpportunity(lead).priority)}
        </p>
      )}
      <textarea id={noteId} value={notes} readOnly={saving} onChange={(event) => setNotes(event.target.value)}
        aria-describedby={failed ? noteId + '-error' : returnToList && !lead.notes ? noteId + '-hint' : undefined}
        rows={returnToList ? 3 : 4} className="focus-signal block w-full rounded-lg border border-sand bg-paper px-3 py-2 text-base"
        placeholder={returnToList ? 'What did you notice? What would you check next?' : 'Add a note for your next follow-up'} />
      {failed && (
        <p id={noteId + '-error'} role="alert" className="text-sm text-signal-600">
          We couldn’t confirm the save. Try again or copy your note before refreshing.
        </p>
      )}
      <button type="submit" disabled={saving || notes === lead.notes} className={`${secondaryAction} disabled:opacity-50`}>
        {saving ? 'Saving…' : failed ? 'Retry save' : 'Save note'}
      </button>
    </form>
  )

  return (
    <Sheet open onOpenChange={(open) => { if (!open) onClose() }}>
      <SheetContent finalFocus={returnToList} showCloseButton={false} className="z-[60] gap-0 overflow-y-auto overscroll-contain bg-card text-ink data-[side=right]:w-full data-[side=right]:sm:max-w-lg motion-reduce:transition-none">
        <div className="flex items-start justify-between gap-3 border-b border-sand bg-paper-2 p-4 sm:p-6">
          <div className="min-w-0">
            <SheetTitle className="break-words font-display text-xl font-extrabold text-ink">{lead.businessName}</SheetTitle>
            <SheetDescription className="mt-1 break-words text-sm text-ink-soft">{descriptor || 'Saved lead'}</SheetDescription>
          </div>
          <SheetClose className="focus-signal inline-flex size-11 shrink-0 items-center justify-center rounded-full border border-sand bg-card hover:bg-paper" aria-label="Close lead details">
            <X className="size-4" aria-hidden="true" />
          </SheetClose>
        </div>

        <div className="space-y-5 p-4 sm:space-y-6 sm:p-6">
          {returnToList && notesForm}
          <section aria-label="Pipeline and follow-up" className={returnToList ? 'space-y-2 border-t border-sand pt-4' : 'space-y-2'}>
            <h3 className="font-display text-base font-bold">Pipeline stage</h3>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <LeadStageSelect lead={lead} onChange={onStageChange} />
              {followUp}
            </div>
          </section>

          <div className="space-y-3 border-t border-sand pt-4">
            <h3 className="font-display text-base font-bold">Contact and outreach</h3>
            <div className="flex flex-wrap gap-2">
              {lead.phone && <a href={`tel:${lead.phone}`} className={secondaryAction}><Phone className="size-4" aria-hidden="true" /> {lead.phone}</a>}
              {lead.website && (
                <a href={lead.website.startsWith('http') ? lead.website : `https://${lead.website}`} target="_blank" rel="noopener noreferrer" className={secondaryAction}>
                  <ExternalLink className="size-4" aria-hidden="true" /> Open website
                </a>
              )}
              <button type="button" className={`${secondaryAction} border-signal/20 bg-signal-50 text-signal-600`} onClick={() => { onClose(); onGenerate(lead) }}>
                <Wand2 className="size-4" aria-hidden="true" /> Generate outreach
              </button>
            </div>
            <WebsiteCheckSummary lead={lead} />
            {!lead.website && <p className="text-sm text-stone">{lead.websiteStatus === 'unknown' ? 'Website unlisted' : 'No website saved'}</p>}
            {(lead.address || lead.rating != null || lead.savedAt) && (
              <dl className="grid gap-2 text-sm text-ink-soft sm:grid-cols-2">
                {lead.address && <div><dt className="font-semibold text-ink">Address</dt><dd className="break-words">{lead.address}</dd></div>}
                {lead.rating != null && <div><dt className="font-semibold text-ink">Rating</dt><dd>{lead.rating} / 5{lead.reviewCount != null && ` (${lead.reviewCount.toLocaleString()} reviews)`}</dd></div>}
                {lead.savedAt && <div><dt className="font-semibold text-ink">Saved</dt><dd>{new Date(lead.savedAt).toLocaleDateString()}</dd></div>}
              </dl>
            )}
          </div>

          {!returnToList && notesForm}

          <div className="flex flex-wrap items-end justify-between gap-3 border-t border-sand pt-4">
            <div>
              <label htmlFor={statusId} className="mb-1 block text-sm font-semibold">Contact status</label>
              <select id={statusId} value={lead.status} onChange={(event) => onStatusChange(lead.id, event.target.value as LeadStatus)} className="focus-signal min-h-11 rounded-lg border border-sand bg-paper-2 px-2 text-base sm:text-sm">
                {Object.entries(STATUS_LABELS).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
              </select>
            </div>
            <button type="button" onClick={() => { onClose(); onDelete(lead.id) }} className="focus-signal inline-flex min-h-11 items-center gap-1.5 rounded-md px-2 text-sm font-semibold text-signal-600 hover:bg-signal-50">
              <Trash2 className="size-4" aria-hidden="true" /> Delete lead
            </button>
          </div>
        </div>
      </SheetContent>
    </Sheet>
  )
}
