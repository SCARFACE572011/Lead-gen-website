import 'server-only'
import { randomUUID } from 'node:crypto'
import type { SupabaseClient } from '@supabase/supabase-js'
import type { createLeadZippMailer } from '@/lib/leadZippMail'
import { readTerritoryFeed } from '@/lib/savedTerritories'
import { SITE_URL } from '@/lib/siteUrl'

export async function sendTerritoryWeeklyDigest(
  db: SupabaseClient,
  mailer: NonNullable<ReturnType<typeof createLeadZippMailer>>,
  searchId: string,
  userId: string,
  email: string,
  runAt: Date,
) {
  const [search, state] = await Promise.all([
    db.from('saved_searches').select('name, weekly_enabled_at')
      .eq('id', searchId).eq('user_id', userId).eq('alert_enabled', true).eq('alert_cadence', 'weekly').maybeSingle(),
    db.from('saved_territory_state').select('weekly_cursor_at').eq('search_id', searchId).maybeSingle(),
  ])
  if (search.error || state.error) throw search.error ?? state.error
  if (!search.data?.weekly_enabled_at || !state.data) return false

  const lastSent = state.data.weekly_cursor_at ?? ''
  const after = new Date(Math.max(Date.parse(search.data.weekly_enabled_at), Date.parse(lastSent) || 0)).toISOString()
  const { count, updates } = await readTerritoryFeed(db, userId, { searchId, after, limit: 10 })
  if (!updates.length) return false

  const weekStart = new Date(runAt)
  weekStart.setUTCDate(weekStart.getUTCDate() - ((weekStart.getUTCDay() + 6) % 7))
  weekStart.setUTCHours(0, 0, 0, 0)
  const weekStartIso = weekStart.toISOString()
  const claim = randomUUID()
  const claimed = await db.rpc('claim_saved_territory_weekly_email', {
    p_search_id: searchId,
    p_user_id: userId,
    p_claim: claim,
    p_week_start: weekStartIso,
  })
  if (claimed.error) throw claimed.error
  if (claimed.data !== true) return false

  // Only acknowledge the newest included observation after successful delivery.
  // A refresh while the message is in flight can then appear in a future digest.
  const latestIncluded = updates[0].observedAt
  const text = [
    `Your saved territory "${search.data.name}" has ${count} update${count === 1 ? '' : 's'}.`,
    '',
    ...updates.map((update) => {
      if (update.kind === 'new_match') return `${update.businessName} now matches your saved search.`
      const additions = update.added.map((finding) => `This check found ${finding.charAt(0).toLowerCase() + finding.slice(1)}.`)
      const cleared = update.cleared.map((finding) => `Earlier finding no longer observed (${finding}).`)
      return `${update.businessName} (${update.checkedAt.slice(0, 10)}): ${[...additions, ...cleared].join(' ')}`
    }),
    ...(count > updates.length ? ['', `See ${count - updates.length} more in your saved territory.`] : []),
    '',
    `Review updates or change your email preferences at ${SITE_URL}/saved-searches#territory-updates`,
  ].join('\n')

  try {
    const preferences = await db.from('notification_preferences').select('email_leads_found')
      .eq('user_id', userId).maybeSingle()
    if (preferences.error && !['PGRST205', '42P01'].includes(preferences.error.code)) throw preferences.error

    const active = await db.from('saved_searches').select('id').eq('id', searchId).eq('user_id', userId)
      .eq('alert_enabled', true).eq('alert_cadence', 'weekly').eq('weekly_enabled_at', search.data.weekly_enabled_at).maybeSingle()
    if (active.error) throw active.error
    if (active.data && preferences.data?.email_leads_found !== false) {
      await mailer.transporter.sendMail({
        from: mailer.from,
        to: email,
        subject: `Weekly LeadZipp updates for ${search.data.name}`,
        messageId: `<territory-${searchId}-${weekStartIso.slice(0, 10)}@leadzipp.com>`,
        text,
      })
    } else {
      await finishDigest(db, searchId, claim)
      return false
    }
  } catch (error) {
    await finishDigest(db, searchId, claim)
    throw error
  }
  await finishDigest(db, searchId, claim, latestIncluded)
  return true
}

async function finishDigest(db: SupabaseClient, searchId: string, claim: string, lastSent?: string) {
  const { error } = await db.from('saved_territory_state').update({
    weekly_claim: null,
    weekly_claim_until: null,
    ...(lastSent && { weekly_last_sent_at: new Date().toISOString(), weekly_cursor_at: lastSent }),
  }).eq('search_id', searchId).eq('weekly_claim', claim)
  if (error) throw error
}
