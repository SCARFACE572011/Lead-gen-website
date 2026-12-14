import Link from 'next/link'
import { useRef } from 'react'
import { toast } from 'sonner'
import { savedLeadHref } from '@/lib/savedLeadLink'
import { Bookmark, BookmarkCheck, Loader2, NotebookPen } from 'lucide-react'
import { cn } from '@/lib/utils'
import type { Lead } from '@/types/lead'

// A resolved request can still mean a full list, a duplicate click or a
// failed save. Only return true for a confirmed action on the requested ID.
export type SaveAction = (lead: Lead, action: 'save' | 'remove') => Promise<boolean>

export function SaveLeadButton({ lead, saved, busy, onSave, primary = false, suggestNote = false }: {
  lead: Lead
  saved: boolean
  busy: boolean
  onSave: SaveAction
  primary?: boolean
  suggestNote?: boolean
}) {
  const followSave = useRef(false)
  const base = 'focus-signal inline-flex min-h-11 shrink-0 items-center justify-center gap-1.5 rounded-lg px-3 text-sm font-semibold'
  if (saved && !busy) {
    const label = suggestNote ? 'Add a note' : 'View lead'
    const Icon = suggestNote ? NotebookPen : BookmarkCheck
    return (
      <Link href={savedLeadHref(lead.id)} prefetch={false} onClick={() => toast.dismiss('saved-lead')}
        ref={link => {
          if (link && followSave.current) {
            followSave.current = false
            link.focus({ preventScroll: true })
          }
        }}
        aria-label={`${label} · ${lead.businessName} in Saved leads`}
        className={cn(base, suggestNote ? 'bg-forest text-white hover:underline' : 'text-forest hover:underline underline-offset-4')}>
        <Icon className="size-4" aria-hidden="true" />
        {label}
      </Link>
    )
  }
  return (
    <button type="button" aria-disabled={busy} aria-busy={busy}
      aria-label={`${busy ? saved ? 'Removing' : 'Saving' : 'Save lead'} · ${lead.businessName}`}
      onBlur={() => { followSave.current = false }}
      onClick={event => {
        if (busy) return
        // Keep the keyboard user's place when the button becomes a link.
        followSave.current = event.detail === 0
        void onSave(lead, 'save')
      }}
      className={cn(base, 'aria-disabled:opacity-70', primary
        ? 'bg-signal text-white hover:bg-signal-600'
        : 'border border-sand bg-card text-forest hover:border-forest hover:bg-paper-2')}>
      {busy ? <Loader2 className="size-4 motion-safe:animate-spin" aria-hidden="true" />
        : <Bookmark className="size-4" aria-hidden="true" />}
      {busy ? saved ? 'Removing…' : 'Saving…' : 'Save lead'}
    </button>
  )
}
