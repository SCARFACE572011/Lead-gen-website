import { isCalendarDate, isFollowUpRevision, type LeadFollowUp } from '@/lib/leadFollowUp'

function readFollowUp(value: unknown, leadId: string): LeadFollowUp | undefined {
  if (!value || typeof value !== 'object') return
  const { id, dueOn, revision } = value as Record<string, unknown>
  if (id === leadId && (dueOn === null || isCalendarDate(dueOn)) &&
    (revision === null || isFollowUpRevision(revision))) {
    return { id, dueOn, revision }
  }
}

export class FollowUpUpdateError extends Error {
  constructor(message: string, readonly latest?: LeadFollowUp) {
    super(message)
  }
}

export async function updateLeadFollowUp(
  accountId: string,
  leadId: string,
  dueOn: string | null,
  revision: string | null
): Promise<LeadFollowUp> {
  const response = await fetch('/api/leads/follow-up', {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ accountId, leadId, dueOn, revision }),
  })
  const data = await response.json().catch(() => null)
  if (!response.ok) {
    const latest = response.status === 409 ? readFollowUp(data?.followUp, leadId) : undefined
    throw new FollowUpUpdateError(
      typeof data?.error === 'string' ? data.error : 'Could not save the follow-up. Try again.',
      latest
    )
  }
  const updated = readFollowUp(data, leadId)
  if (!updated) throw new FollowUpUpdateError('Could not confirm the change. Reload and check the date.')
  return updated
}
