export type LeadFollowUp = { id: string; dueOn: string | null; revision: string | null }

const CALENDAR_DAY = /^\d{4}-\d{2}-\d{2}$/
const REVISION = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export function isCalendarDate(value: unknown): value is string {
  if (typeof value !== 'string' || !CALENDAR_DAY.test(value) || value.startsWith('0000-')) return false
  const date = new Date(`${value}T00:00:00Z`)
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value
}

export function isFollowUpRevision(value: unknown): value is string {
  return typeof value === 'string' && REVISION.test(value)
}

export function localCalendarDate(date = new Date()): string {
  const year = String(date.getFullYear()).padStart(4, '0')
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

export function addCalendarDays(dueOn: string, days: number): string {
  const date = new Date(`${dueOn}T00:00:00Z`)
  date.setUTCDate(date.getUTCDate() + days)
  return date.toISOString().slice(0, 10)
}

export function classifyFollowUp(dueOn: string, today: string): 'overdue' | 'today' | 'upcoming' {
  if (dueOn === today) return 'today'
  return dueOn < today ? 'overdue' : 'upcoming'
}

export function formatFollowUpDate(dueOn: string, today?: string): string {
  const formatter = new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    ...(today?.slice(0, 4) !== dueOn.slice(0, 4) ? { year: 'numeric' } : {}),
    timeZone: 'UTC',
  })
  return formatter.format(new Date(`${dueOn}T00:00:00Z`))
}
