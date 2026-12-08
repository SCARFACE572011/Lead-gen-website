import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'
import { createLeadZippMailer } from '@/lib/leadZippMail'
import { searchLeadsCombined } from '@/lib/providers/combinedProvider'
import { buildCacheKey, CACHE_TTL_MS } from '@/lib/leadsCache'
import type { SearchResult, Lead } from '@/types/lead'
import { SITE_URL } from '@/lib/siteUrl'
import { resolveProductAccess } from '@/lib/productAccess'
import { getPlanPolicy } from '@/lib/planPolicy'
import { isOvertureLeadId, isOverturePilot, OVERTURE_SOURCE } from '@/lib/providers/overturePilotCoverage'
import { readSavedSearchOptions, savedSearchUrl } from '@/types/saved-search'
import { filterTerritoryMatches, paramsForSavedSearch, recordTerritorySnapshot, territorySnapshotOutcome } from '@/lib/savedTerritories'
import { sendTerritoryWeeklyDigest } from '@/lib/territoryWeeklyDigest'

const siteUrl = SITE_URL

// ── How an alert refresh is accounted for ───────────────────────────────────
// Saved-search alerts are a BACKGROUND feature with their own published
// entitlement (activeAlerts per plan), so this digest must NOT spend the
// interactive live-search allowance the customer bought to use themselves.
// Charging it there is self-defeating: a Pro account with 10 active alerts
// would burn ~300 live searches a month against a 100-search allowance, so the
// alerts alone would exhaust the plan inside two weeks and the customer could
// never run a search of their own. Alerts would also silently die the moment
// the interactive allowance ran out, which is the opposite of what the feature
// promises.
//
// Alerts get their OWN cap instead, and it is the one already published:
// at most ONE billable provider refresh per active alert per nightly run.
// Warm-cache alert checks cost nothing upstream and are not counted. That
// ceiling is exactly the plan's active-alert entitlement (Free 0, Pro 10,
// Agency 50 shared by the workspace), which the loop below already enforces
// when deciding which saved searches run at all, so upstream spend stays
// bounded at 10 or 50 provider calls per subject per night.
//
// Platform admins have no active-alert cap, so they get an absolute per-run
// ceiling rather than an unbounded one.
const ADMIN_ALERT_REFRESH_CAP_PER_RUN = 50

// Cache key + TTL come from src/lib/leadsCache.ts. Every cache MISS bills the paid
// Google Places API, so alert diffs must reuse the same leads_cache pool the search
// route warms instead of re-billing on every run.

export async function GET(request: NextRequest) {
  const authHeader = request.headers.get('authorization')
  const cronSecret = process.env.CRON_SECRET
  if (!cronSecret || authHeader !== `Bearer ${cronSecret}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const mailer = createLeadZippMailer()
  if (!mailer) {
    console.error('alert-digest: LeadZipp mail is not configured')
    return NextResponse.json({ error: 'Email not configured' }, { status: 503 })
  }

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!supabaseUrl || !serviceRoleKey) {
    console.error('alert-digest: Supabase URL/service role key not configured')
    return NextResponse.json({ error: 'Supabase not configured' }, { status: 503 })
  }

  const supabase = createClient(supabaseUrl, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  })

  const { data: savedSearches, error: fetchError } = await supabase
    .from('saved_searches')
    .select('*')
    .eq('alert_enabled', true)
    .order('created_at', { ascending: true })

  if (fetchError) {
    console.error('alert-digest: failed to fetch saved searches', fetchError)
    return NextResponse.json({ error: 'Failed to fetch saved searches' }, { status: 500 })
  }

  if (!savedSearches || savedSearches.length === 0) {
    return NextResponse.json({ processed: 0, emailed: 0 })
  }

  const candidateIds = [...new Set(savedSearches.map((s) => s.user_id as string))]
  const { data: preferences, error: preferencesError } = await supabase
    .from('notification_preferences')
    .select('user_id')
    .eq('email_leads_found', false)
    .in('user_id', candidateIds)
  // During rollout an unmigrated project still honors the existing per-search
  // opt-in. A failed lookup on a migrated project cannot override an opt-out.
  if (preferencesError && !['PGRST205', '42P01'].includes(preferencesError.code)) {
    console.error('alert-digest: preference lookup failed', preferencesError.code)
    return NextResponse.json({ error: 'Alert preferences are unavailable' }, { status: 503 })
  }
  const optedOut = new Set((preferences ?? []).map((row) => row.user_id as string))
  const userIds = candidateIds.filter((id) => !optedOut.has(id))
  if (userIds.length === 0) return NextResponse.json({ processed: 0, emailed: 0 })

  const { data: profiles, error: profilesError } = await supabase
    .from('users_profile')
    .select('id, email, full_name')
    .in('id', userIds)

  if (profilesError) {
    console.error('alert-digest: failed to fetch profiles', profilesError)
  }

  const profileMap = new Map<string, { email: string; full_name?: string }>(
    (profiles ?? []).map((p) => [p.id as string, { email: p.email as string, full_name: p.full_name as string | undefined }])
  )

  const runAt = new Date()
  const weeklyDay = runAt.getUTCDay() === 1
  const alertAccess = new Map<
    string,
    { subjectUserId: string; limit: number | null }
  >()
  for (const userId of userIds) {
    const access = await resolveProductAccess(supabase, userId)
    if (!access) {
      // Deactivated, or the profile read failed. Either way we cannot tell what
      // this account is entitled to, so we do not spend on its behalf.
      console.error(`alert-digest: no product access resolved for user ${userId}, skipping`)
      continue
    }
    alertAccess.set(userId, {
      subjectUserId: access.quotaSubjectUserId,
      limit: access.role === 'admin' ? null : getPlanPolicy(access.plan).activeAlerts,
    })
  }

  let processed = 0
  let emailed = 0
  let quotaSkipped = 0
  let entitlementSkipped = 0
  let providerSkipped = 0
  let coverageSkipped = 0
  let weeklyEmailed = 0
  const processedBySubject = new Map<string, number>()
  const refreshedBySubject = new Map<string, number>()

  for (const row of savedSearches) {
    if (optedOut.has(row.user_id as string)) continue
    const access = alertAccess.get(row.user_id as string)
    const alreadyProcessed = access
      ? processedBySubject.get(access.subjectUserId) ?? 0
      : 0
    if (!access || (access.limit !== null && alreadyProcessed >= access.limit)) {
      entitlementSkipped++
      continue
    }
    processedBySubject.set(access.subjectUserId, alreadyProcessed + 1)
    const weekly = row.alert_cadence === 'weekly'
    if (weekly && !weeklyDay) continue

    try {
      const params = paramsForSavedSearch(row as Record<string, unknown>)
      const pilot = isOverturePilot()
      if (weekly && !pilot) {
        coverageSkipped++
        continue
      }
      const canTrackSource = 'last_result_source' in row
      if (pilot && !canTrackSource) {
        // A pilot alert needs a durable seed marker to stop it comparing
        // unrelated provider snapshots. Legacy alerts can use the old shape.
        providerSkipped++
        continue
      }
      // Keep the previous snapshot when changing sources makes the saved
      // criteria unavailable. A broader substitute would generate false alerts.
      if (pilot ? params.minRating || params.minReviews || params.noWebsite : params.exactZip || params.websiteUnlisted) {
        coverageSkipped++
        continue
      }

      const observedAt = new Date().toISOString()
      let result: SearchResult
      if (pilot) {
        // Pilot refinements query the local dataset directly. The old cache
        // contains a capped pool without these saved-filter choices.
        result = await searchLeadsCombined(params)
      } else {
        const cacheKey = buildCacheKey(params)
        const { data: cached } = await supabase
          .from('leads_cache')
          .select('leads, total, source')
          .eq('cache_key', cacheKey)
          .gt('expires_at', new Date().toISOString())
          .maybeSingle()

        const cachedLeads = (cached?.leads as Lead[] | null) ?? []
        if (cachedLeads.length > 0) {
          result = {
            leads: cachedLeads,
            total: (cached?.total as number | null) ?? cachedLeads.length,
            source: (cached?.source as string | null) ?? undefined,
          }
        } else {
          // Legacy provider refreshes are capped without spending the user's
          // interactive search allowance.
          const refreshBudget = access.limit ?? ADMIN_ALERT_REFRESH_CAP_PER_RUN
          const refreshesUsed = refreshedBySubject.get(access.subjectUserId) ?? 0
          if (refreshesUsed >= refreshBudget) {
            quotaSkipped++
            continue
          }
          refreshedBySubject.set(access.subjectUserId, refreshesUsed + 1)

          const poolParams = {
            ...params,
            keyword: params.category === 'Custom Keyword' ? params.keyword : undefined,
            hasWebsite: undefined,
            noWebsite: undefined,
            websiteUnlisted: undefined,
            hasPhone: undefined,
            minRating: undefined,
            minReviews: undefined,
          }
          result = await searchLeadsCombined(poolParams)
          if (!result.degraded && result.leads.length > 0) {
            await supabase.from('leads_cache').upsert({
              cache_key: cacheKey,
              leads: result.leads,
              total: result.total,
              source: result.source ?? 'osm',
              expires_at: new Date(Date.now() + CACHE_TTL_MS).toISOString(),
            })
          }
        }
      }

      if (result.coverage === 'outside') {
        coverageSkipped++
        continue
      }
      if (result.degraded) {
        // Preserve the last successful snapshot so recovery does not re-alert old leads.
        providerSkipped++
        console.warn('alert-digest: data provider unavailable', result.providerErrors)
        continue
      }

      if (pilot && result.total > result.leads.length) {
        // Diffing a changing top-N can confuse a previously unshown business
        // with a new one. Wait for a saved search with complete results.
        coverageSkipped++
        continue
      }

      const matchingLeads = filterTerritoryMatches(result.leads, params, pilot)
      const completeTerritory = pilot && territorySnapshotOutcome(result) === 'complete'
      if (completeTerritory) {
        try {
          await recordTerritorySnapshot(supabase, row.id, row.user_id, OVERTURE_SOURCE, matchingLeads, observedAt)
        } catch (error) {
          if (weekly) throw error
          // The in-product feed can fail independently of existing daily alerts.
          console.warn('alert-digest: territory comparison failed', error)
        }
      }
      if (weekly) {
        const profile = profileMap.get(row.user_id as string)
        if (profile?.email && await sendTerritoryWeeklyDigest(supabase, mailer, row.id, row.user_id, profile.email, runAt)) {
          weeklyEmailed++
        }
        if (completeTerritory) {
          const snapshot = await supabase.from('saved_searches').update({
            last_place_ids: matchingLeads.map((lead) => lead.id),
            last_run_at: observedAt,
            last_result_source: OVERTURE_SOURCE,
          }).eq('id', row.id as string).eq('alert_cadence', 'weekly')
          if (snapshot.error) throw snapshot.error
        }
        processed++
        continue
      }

      const newIds = matchingLeads.map((l) => l.id)
      const lastIds: string[] = (row.last_place_ids as string[]) ?? []
      const switchedProvider = newIds.length > 0 && lastIds.length > 0 &&
        newIds.some(isOvertureLeadId) !== lastIds.some(isOvertureLeadId)
      // Provider-specific IDs cannot be compared. Seed the replacement snapshot
      // silently so the first pilot run does not alert on every existing business.
      const seedPilotSnapshot = pilot && (row.last_result_source !== OVERTURE_SOURCE || !row.last_run_at)
      const newLeads = switchedProvider || seedPilotSnapshot ? [] : matchingLeads.filter((l) => !lastIds.includes(l.id))

      if (newLeads.length > 0) {
        const profile = profileMap.get(row.user_id as string)
        if (!profile || !profile.email) {
          // Skip snapshot update — retry next run when profile is available
          console.error(`alert-digest: no profile/email found for user ${row.user_id}, skipping`)
          continue
        }

        const firstName = profile.full_name?.split(' ')[0] ?? 'there'
        const n = newLeads.length
        const searchUrl = siteUrl + savedSearchUrl({
          zip: row.zip as string,
          radius: params.radiusMiles,
          category: params.category,
          keyword: params.keyword,
          countryCode: params.countryCode,
          radiusKm: params.radiusKm,
          searchOptions: readSavedSearchOptions(row.search_options),
        })

        const subject = `${n} new lead${n === 1 ? '' : 's'} for "${row.name}"`
        const businessList = newLeads.map((l) => l.businessName).join('\n')
        const text = [
          `Hey ${firstName},`,
          '',
          `Your saved search "${row.name}" found ${n} new match${n === 1 ? '' : 'es'} since the last check.`,
          '',
          `→ View in LeadZipp: ${searchUrl}`,
          '',
          '────',
          businessList,
          '',
          `Manage your saved searches:\n${siteUrl}/saved-searches`,
          '',
          '- LeadZipp',
        ].join('\n')

        await mailer.transporter.sendMail({
          from: mailer.from,
          to: profile.email,
          subject,
          text,
        })

        emailed++
      }

      // Update snapshot after successful email (or when no new leads)
      const snapshot = await supabase
        .from('saved_searches')
        .update({
          last_place_ids: newIds,
          last_run_at: new Date().toISOString(),
          ...(canTrackSource && { last_result_source: pilot ? OVERTURE_SOURCE : result.source ?? null }),
        })
        .eq('id', row.id as string)
      if (snapshot.error) throw snapshot.error

      processed++
    } catch (err) {
      console.error(`alert-digest: failed for saved search ${row.id}`, err)
    }
  }

  return NextResponse.json({ processed, emailed, weeklyEmailed, quotaSkipped, entitlementSkipped, providerSkipped, coverageSkipped })
}
