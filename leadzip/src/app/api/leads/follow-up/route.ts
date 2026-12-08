import { NextResponse } from 'next/server'
import { isCalendarDate, isFollowUpRevision, type LeadFollowUp } from '@/lib/leadFollowUp'
import { checkRateLimit, pipelineLimiter } from '@/lib/ratelimit'
import { requireActiveUser } from '@/lib/requireActiveUser'
import { createClient } from '@/lib/supabase/server'

const COLUMNS = 'id,follow_up_due_on,follow_up_revision'

type FollowUpRow = { id: string; follow_up_due_on: string | null; follow_up_revision: string | null }

function asFollowUp(row: FollowUpRow): LeadFollowUp {
  return { id: row.id, dueOn: row.follow_up_due_on, revision: row.follow_up_revision }
}

function storageError(error: { code: string; message: string }) {
  if (error.code === '42703' || error.code === 'PGRST204') {
    return NextResponse.json(
      { error: 'Follow-ups are temporarily unavailable.', migrationRequired: true },
      { status: 409 }
    )
  }
  console.error('Follow-up storage error:', error.message)
  return NextResponse.json({ error: 'Could not save the follow-up. Try again.' }, { status: 500 })
}

export async function PATCH(request: Request) {
  const body: unknown = await request.json().catch(() => null)
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return NextResponse.json({ error: 'Invalid follow-up request.' }, { status: 400 })
  }
  const { leadId, dueOn, revision, accountId } = body as Record<string, unknown>
  if (typeof leadId !== 'string' || !leadId.trim() || leadId.length > 256 ||
    typeof accountId !== 'string' || !accountId ||
    (revision !== null && !isFollowUpRevision(revision))) {
    return NextResponse.json({ error: 'Invalid follow-up request.' }, { status: 400 })
  }
  if (dueOn !== null && !isCalendarDate(dueOn)) {
    return NextResponse.json({ error: 'Choose a valid follow-up date.' }, { status: 400 })
  }

  try {
    const supabase = await createClient()
    const auth = await requireActiveUser(supabase)
    if (!auth.ok) return auth.response
    if (accountId !== auth.user.id) {
      return NextResponse.json({ error: 'Your account changed. Reload and try again.' }, { status: 409 })
    }

    const limit = await checkRateLimit(pipelineLimiter, auth.user.id).catch(() => null)
    if (limit && !limit.success) {
      return NextResponse.json(
        { error: 'Too many updates. Try again in a moment.' },
        { status: 429, headers: { 'Retry-After': String(limit.retryAfter) } }
      )
    }

    const update = supabase
      .from('leads')
      .update({ follow_up_due_on: dueOn, follow_up_revision: crypto.randomUUID() })
      .eq('user_id', auth.user.id)
      .eq('id', leadId)
    const updateAtRevision = revision === null
      ? update.is('follow_up_revision', null)
      : update.eq('follow_up_revision', revision)
    const { data, error } = await updateAtRevision.select(COLUMNS).maybeSingle()

    if (error) return storageError(error)
    if (data) return NextResponse.json(asFollowUp(data))

    const latest = await supabase
      .from('leads')
      .select(COLUMNS)
      .eq('user_id', auth.user.id)
      .eq('id', leadId)
      .maybeSingle()
    if (latest.error) return storageError(latest.error)
    if (!latest.data) return NextResponse.json({ error: 'Lead not found.' }, { status: 404 })

    return NextResponse.json({
      error: 'This follow-up changed. Review the current date and try again.',
      followUp: asFollowUp(latest.data),
    }, { status: 409 })
  } catch (error) {
    console.error('Follow-up update error:', error)
    return NextResponse.json({ error: 'Could not save the follow-up. Try again.' }, { status: 500 })
  }
}
