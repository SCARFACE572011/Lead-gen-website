import { NextResponse } from 'next/server'
import { createClient as createServerClient } from '@/lib/supabase/server'
import { createClient as createSupabaseClient } from '@supabase/supabase-js'
import { requirePlatformAdmin } from '@/lib/admin-auth'
import { readOnboardingCohort, readReportRows, readSubscriptions, summarizeSubscriptions, recentActivity, retainedFirstDaySaves } from '../reporting'
import { normalizeProductPlan } from '@/lib/planPolicy'

function serviceClient() {
  return createSupabaseClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
  )
}

export async function GET() {
  // Auth check — must be a real admin owner (role + email allowlist)
  const supabase = await createServerClient()
  const admin = await requirePlatformAdmin(supabase)
  if (!admin.ok) return admin.response

  const db = serviceClient()

  const now = new Date()
  const since = new Date(now.getTime() - 7 * 86400000).toISOString()
  try {
    const [profiles, history, saved, recentLeads, subscriptions] = await Promise.all([
      readReportRows((start, end) =>
        db.from('users_profile').select('id, plan, created_at', { count: 'exact' })
          .order('id').range(start, end)
      ),
      readReportRows((start, end) =>
        db.from('search_history').select('user_id, created_at, zip_code, category, result_count', { count: 'exact' })
          .order('id').range(start, end)
      ),
      db.from('leads').select('*', { count: 'exact', head: true }),
      readReportRows((start, end) =>
        db.from('leads').select('user_id, created_at', { count: 'exact' })
          .gte('created_at', since).order('user_id').order('id').range(start, end)
      ).catch(error => { console.error('[admin/stats] recent leads', error); return null }),
      readSubscriptions(db).catch(error => { console.error('[admin/stats] billing', error); return null }),
    ])
    const billing = subscriptions && summarizeSubscriptions(subscriptions, profiles.length)
    const planCounts = { free: 0, pro: 0, agency: 0 }
    for (const profile of profiles) planCounts[normalizeProductPlan(profile.plan)]++

    const zips = new Map<string, number>()
    const categories = new Map<string, number>()
    for (const row of history) {
      if (row.zip_code) zips.set(row.zip_code, (zips.get(row.zip_code) ?? 0) + 1)
      if (row.category) categories.set(row.category, (categories.get(row.category) ?? 0) + 1)
    }

    function trend(rows: { created_at: string }[]) {
      const buckets = new Map<string, number>()
      for (let i = 29; i >= 0; i--) {
        buckets.set(new Date(now.getTime() - i * 86400000).toISOString().slice(0, 10), 0)
      }
      for (const row of rows) {
        const date = row.created_at.slice(0, 10)
        if (buckets.has(date)) buckets.set(date, buckets.get(date)! + 1)
      }
      return [...buckets].map(([date, count]) => ({ date, count }))
    }

    return NextResponse.json({
      asOf: now.toISOString(),
      totalUsers: profiles.length,
      totalSearches: history.length,
      savedLeads: saved.error ? null : saved.count,
      activeSubs: billing?.totalSubscribers ?? null,
      mrr: billing?.mrr ?? null,
      planCounts,
      zipData: [...zips].sort((a, b) => b[1] - a[1]).slice(0, 10).map(([zip, searches]) => ({ zip, searches })),
      categoryData: [...categories].sort((a, b) => b[1] - a[1]).slice(0, 8).map(([name, searches]) => ({ name, searches })),
      recentActivity: recentActivity(profiles, history, recentLeads, since),
      firstDaySaves: retainedFirstDaySaves(profiles, recentLeads, since, now),
      onboardingCohort: await readOnboardingCohort(db, profiles, recentLeads, since, now),
      signupTrend: trend(profiles),
      searchTrend: trend(history),
    })
  } catch (error) {
    console.error('[admin/stats]', error)
    return NextResponse.json({ error: 'Overview data unavailable' }, { status: 503 })
  }
}
