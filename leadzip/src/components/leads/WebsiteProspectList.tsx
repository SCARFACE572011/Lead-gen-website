import { Bookmark, BookmarkCheck, ExternalLink, Globe, Mail, Phone } from 'lucide-react'
import { getWebsiteCheck } from '@/lib/leadOpportunity'
import type { Lead } from '@/types/lead'
import { WebsiteCheckSummary } from './WebsiteCheckSummary'

interface WebsiteProspectListProps {
  leads: Lead[]
  savedIds: Set<string>
  selectedIds: Set<string>
  onSave: (lead: Lead) => void
  onSelect: (id: string) => void
}

const contactClass = 'inline-flex min-h-11 max-w-full items-center gap-2 rounded-lg px-2.5 text-sm font-medium text-ink-soft hover:bg-paper-2 hover:text-ink'

export function WebsiteProspectList({ leads, savedIds, selectedIds, onSave, onSelect }: WebsiteProspectListProps) {
  return (
    <ul className="divide-y divide-sand rounded-2xl border border-sand bg-card" aria-label="Website prospect shortlist">
      {leads.map((lead) => {
        const check = getWebsiteCheck(lead)
        if (!check) return null
        const saved = savedIds.has(lead.id)
        const email = lead.emailConfidence === 'verified' ? lead.email : undefined
        const location = [lead.city, lead.countryCode === 'US' ? lead.state : undefined].filter(Boolean).join(', ')
        return (
          <li key={lead.id} className="grid min-w-0 gap-3 p-4 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] sm:gap-4 sm:p-5 xl:grid-cols-[minmax(0,0.75fr)_minmax(0,1fr)_minmax(0,1fr)]">
            <div className="flex min-w-0 items-start gap-3">
              <label className="flex size-11 shrink-0 cursor-pointer items-center justify-center">
                <input type="checkbox" checked={selectedIds.has(lead.id)} onChange={() => onSelect(lead.id)}
                  aria-label={`Select ${lead.businessName}`} className="h-4 w-4 cursor-pointer accent-signal" />
              </label>
              <div className="min-w-0 break-words">
                <h3 className="font-display text-base font-bold text-ink">{lead.businessName}</h3>
                <p className="mt-0.5 text-sm text-stone">{[lead.category, location].filter(Boolean).join(' · ')}</p>
              </div>
            </div>

            <div className="flex min-w-0 items-start gap-2 rounded-xl bg-paper-2 px-3 py-2.5">
              <Globe className="mt-0.5 h-4 w-4 shrink-0 text-signal" aria-hidden="true" />
              <div className="min-w-0 break-words"><WebsiteCheckSummary lead={lead} className="text-sm" /></div>
            </div>

            <div className="flex flex-wrap items-center gap-1 sm:col-span-2 xl:col-span-1">
              <a href={check.checkedPage} target="_blank" rel="noopener noreferrer" aria-label={`Checked page for ${lead.businessName}`} className={contactClass}>
                <ExternalLink className="h-4 w-4 shrink-0" aria-hidden="true" /> Checked page
              </a>
              {lead.phone && <a href={`tel:${lead.phone}`} className={contactClass}>
                <Phone className="h-4 w-4 shrink-0" aria-hidden="true" /> <span className="break-all">{lead.phone}</span>
              </a>}
              {email && <a href={`mailto:${email}`} className={contactClass}>
                <Mail className="h-4 w-4 shrink-0" aria-hidden="true" /> <span className="break-all">{email}</span>
              </a>}
              <button type="button" onClick={() => onSave(lead)} aria-pressed={saved}
                aria-label={`${saved ? 'Saved' : 'Save'} ${lead.businessName}`}
                className="inline-flex min-h-11 items-center gap-2 rounded-full border border-sand bg-card px-3 text-sm font-semibold text-ink hover:bg-paper-2">
                {saved ? <BookmarkCheck className="h-4 w-4" aria-hidden="true" /> : <Bookmark className="h-4 w-4" aria-hidden="true" />}
                {saved ? 'Saved' : 'Save prospect'}
              </button>
            </div>
          </li>
        )
      })}
    </ul>
  )
}
