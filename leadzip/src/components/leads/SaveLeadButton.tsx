import Link from 'next/link'
import { toast } from 'sonner'
import { savedLeadHref } from '@/lib/savedLeadLink'
import { Bookmark, BookmarkCheck, Loader2 } from 'lucide-react'
import { cn } from '@/lib/utils'
import type { Lead } from '@/types/lead'

export type SaveAction = (lead: Lead, action: 'save' | 'remove') => Promise<void>

export function SaveLeadButton({ lead, saved, busy, onSave, primary = false }: {
  lead: Lead
  saved: boolean
  busy: boolean
  onSave: SaveAction
  primary?: boolean
}) {
  const base = 'focus-signal inline-flex min-h-11 shrink-0 items-center justify-center gap-1.5 rounded-lg px-3 text-sm font-semibold'
  if (saved && !busy) {
    return (
      <Link href={savedLeadHref(lead.id)} prefetch={false} onClick={() => toast.dismiss('saved-lead')}
        aria-label={`View lead · ${lead.businessName} in Saved leads`}
        className={cn(base, 'text-forest hover:underline underline-offset-4')}>
        <BookmarkCheck className="size-4" aria-hidden="true" />
        View lead
      </Link>
    )
  }
  return (
    <button type="button" disabled={busy} aria-busy={busy}
      aria-label={`${busy ? saved ? 'Removing' : 'Saving' : 'Save lead'} · ${lead.businessName}`}
      onClick={() => void onSave(lead, 'save')}
      className={cn(base, 'disabled:opacity-70', primary
        ? 'bg-signal text-white hover:bg-signal-600'
        : 'border border-sand bg-card text-forest hover:border-forest hover:bg-paper-2')}>
      {busy ? <Loader2 className="size-4 motion-safe:animate-spin" aria-hidden="true" />
        : <Bookmark className="size-4" aria-hidden="true" />}
      {busy ? saved ? 'Removing…' : 'Saving…' : 'Save lead'}
    </button>
  )
}
