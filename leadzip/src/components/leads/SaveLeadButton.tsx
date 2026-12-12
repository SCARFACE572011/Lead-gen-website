import Link from 'next/link'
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
      <Link href="/saved" prefetch={false} aria-label={`View saved leads including ${lead.businessName}`}
        className={cn(base, 'text-forest hover:underline underline-offset-4')}>
        <BookmarkCheck className="size-4" aria-hidden="true" />
        {primary ? 'View saved leads' : 'Saved'}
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
