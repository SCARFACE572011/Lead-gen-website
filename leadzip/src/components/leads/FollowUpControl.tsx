'use client'

import { useId, useRef, useState, useSyncExternalStore, type FormEvent } from 'react'
import { Dialog } from '@base-ui/react/dialog'
import { CalendarClock, Check, X } from 'lucide-react'
import { track } from '@/lib/analytics'
import {
  addCalendarDays,
  classifyFollowUp,
  formatFollowUpDate,
  isCalendarDate,
  localCalendarDate,
  type LeadFollowUp,
} from '@/lib/leadFollowUp'
import { FollowUpUpdateError, updateLeadFollowUp } from '@/lib/leadFollowUpClient'
import { cn } from '@/lib/utils'

const QUICK_DATES = [
  { days: 1, label: 'Tomorrow' },
  { days: 3, label: 'In 3 days' },
  { days: 7, label: 'In a week' },
]

const ACTION = 'min-h-11 cursor-pointer rounded-full px-4 text-sm font-semibold focus-signal disabled:cursor-not-allowed disabled:opacity-55'
const GHOST = `${ACTION} border border-sand bg-card text-ink hover:border-signal/50`

type FollowUpControlProps = {
  leadId: string
  businessName: string
  dueOn: string | null | undefined
  revision: string | null | undefined
  accountId: string | null
  onChange: (followUp: LeadFollowUp) => void
  saveLocally?: (dueOn: string | null, revision: string | null) => LeadFollowUp
}

const dateListeners = new Set<() => void>()
let dateInterval: number | undefined

function subscribeToDate(onChange: () => void) {
  dateListeners.add(onChange)
  dateInterval ??= window.setInterval(() => dateListeners.forEach((listener) => listener()), 60_000)
  return () => {
    dateListeners.delete(onChange)
    if (dateListeners.size === 0) {
      window.clearInterval(dateInterval)
      dateInterval = undefined
    }
  }
}

function serverToday() { return null }

export default function FollowUpControl({
  leadId,
  businessName,
  dueOn,
  revision,
  accountId,
  onChange,
  saveLocally,
}: FollowUpControlProps) {
  const today = useSyncExternalStore(subscribeToDate, localCalendarDate, serverToday)
  const [open, setOpen] = useState(false)
  const [draft, setDraft] = useState('')
  const [editing, setEditing] = useState<LeadFollowUp | null>(null)
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const pending = useRef(false)
  const dateId = useId()

  if (!saveLocally && (!accountId || dueOn === undefined || revision === undefined)) return null

  const status = dueOn && today ? classifyFollowUp(dueOn, today) : undefined
  const dueLabel = status === 'overdue' ? 'Overdue' : status === 'today' ? 'Due today' : 'Due'
  const openDueOn = editing?.dueOn

  const persist = saveLocally ?? (accountId ? updateLeadFollowUp.bind(null, accountId, leadId) : null)
  async function save(nextDueOn: string | null) {
    if (pending.current || !editing || !persist || nextDueOn === editing.dueOn) return
    pending.current = true
    setSaving(true)
    setError('')
    try {
      const updated = await persist(nextDueOn, editing.revision)
      if (updated.dueOn === null && !saveLocally) track('follow_up_completed')
      onChange(updated)
      setOpen(false)
    } catch (saveError) {
      if (saveError instanceof FollowUpUpdateError) {
        if (saveError.latest) {
          setEditing(saveError.latest)
          setDraft(saveError.latest.dueOn ?? '')
          onChange(saveError.latest)
        }
        setError(saveError.message)
      } else {
        setError('Could not save the follow-up. Check your connection and try again.')
      }
    } finally {
      pending.current = false
      setSaving(false)
    }
  }

  function submitDate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (isCalendarDate(draft)) void save(draft)
  }

  return (
    <Dialog.Root open={open} onOpenChange={(nextOpen, event) => {
      if (pending.current) {
        event.cancel()
        return
      }
      if (nextOpen) {
        setEditing({ id: leadId, dueOn: dueOn ?? null, revision: revision ?? null })
        setDraft(dueOn ?? '')
        setError('')
      }
      setOpen(nextOpen)
    }}>
      <Dialog.Trigger
        className={cn(
          'inline-flex min-h-8 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-md px-1.5 text-left text-xs font-semibold focus-signal pointer-coarse:min-h-11',
          status === 'overdue' || status === 'today'
            ? 'bg-signal-50 text-signal-600 hover:bg-paper-2'
            : 'text-ink-soft hover:bg-paper-2 hover:text-ink'
        )}
        aria-label={dueOn
          ? `${dueLabel} ${formatFollowUpDate(dueOn, today ?? undefined)}. Edit follow-up for ${businessName}`
          : `Schedule follow-up for ${businessName}`}
      >
        <CalendarClock className="size-3.5 shrink-0" aria-hidden="true" />
        {dueOn ? (
          <span>{dueLabel}{status === 'today' ? '' : ' '}<time className={status === 'today' ? 'sr-only' : undefined} dateTime={dueOn}>{formatFollowUpDate(dueOn, today ?? undefined)}</time></span>
        ) : 'Schedule follow-up'}
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Backdrop className="fixed inset-0 z-50 bg-ink/40" />
        <Dialog.Popup className="fixed left-1/2 top-1/2 z-50 max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-sm -translate-x-1/2 -translate-y-1/2 overflow-y-auto overscroll-contain rounded-2xl border border-sand bg-card p-5 text-ink shadow-xl sm:p-6">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <Dialog.Title className="text-lg font-semibold leading-tight">
                {openDueOn ? 'Manage follow-up' : 'Schedule a follow-up'}
              </Dialog.Title>
              <Dialog.Description className="mt-1 break-words text-sm text-stone">{businessName}</Dialog.Description>
            </div>
            <Dialog.Close aria-label="Close follow-up editor" disabled={saving} className="-me-2 -mt-2 flex size-11 shrink-0 items-center justify-center rounded-full text-stone hover:bg-paper-2 focus-signal">
              <X className="size-4" aria-hidden="true" />
            </Dialog.Close>
          </div>

          <div className="mt-4 flex flex-wrap gap-2" role="group" aria-label={openDueOn ? 'Quick reschedule' : 'Quick schedule'}>
            {today && QUICK_DATES.map(({ days, label }) => {
              const date = addCalendarDays(today, days)
              return (
                <button type="button" key={days} disabled={saving || date === openDueOn} className={GHOST} onClick={() => void save(date)}>
                  {days === 1 && openDueOn && openDueOn <= today ? 'Snooze until tomorrow' : label}
                </button>
              )
            })}
          </div>

          <form onSubmit={submitDate} className="mt-5 border-t border-sand pt-4">
            <label htmlFor={dateId} className="block text-sm font-semibold">Follow-up date</label>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <input
                type="date"
                id={dateId}
                required
                disabled={saving}
                max="9999-12-31"
                value={draft}
                onChange={(event) => setDraft(event.target.value)}
                className="min-h-11 min-w-32 flex-1 rounded-lg border border-sand bg-paper px-3 text-base focus-signal"
              />
              <button type="submit" disabled={saving || !isCalendarDate(draft) || draft === openDueOn} className={`${ACTION} bg-signal text-white hover:bg-signal-600`}>
                Save date
              </button>
            </div>
          </form>

          {openDueOn && (
            <button type="button" disabled={saving} onClick={() => void save(null)} className={cn(GHOST, 'mt-4 inline-flex items-center gap-1.5')}>
              <Check className="size-4" aria-hidden="true" /> Mark complete
            </button>
          )}
          {saving && <p role="status" className="mt-3 text-sm text-stone">Saving follow-up…</p>}
          {error && <p role="alert" className="mt-3 text-sm font-medium text-signal-600">{error}</p>}
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
