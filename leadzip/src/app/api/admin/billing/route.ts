import { NextResponse } from 'next/server'
import { createClient as createServerClient } from '@/lib/supabase/server'
import { createClient as createSupabaseClient } from '@supabase/supabase-js'
import { requirePlatformAdmin } from '@/lib/admin-auth'
import { readReportRows, readSubscriptions, summarizeSubscriptions } from '../reporting'
import type { BillingSubscription } from '@/app/(dashboard)/admin/types'

function serviceClient() {
  return createSupabaseClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
  )
}

export async function GET() {
  const supabase = await createServerClient()
  const admin = await requirePlatformAdmin(supabase)
  if (!admin.ok) return admin.response

  const db = serviceClient()
  try {
    const [rows, users] = await Promise.all([
      readSubscriptions(db),
      db.from('users_profile').select('*', { count: 'exact', head: true }),
    ])
    if (users.error || users.count == null) throw new Error('Account count unavailable')

    const profiles = new Map<string, { email: string; full_name: string | null; company_name: string | null }>()
    for (let i = 0; i < rows.length; i += 100) {
      const ids = rows.slice(i, i + 100).map(row => row.user_id)
      const batch = await readReportRows((start, end) =>
        db.from('users_profile').select('id, email, full_name, company_name', { count: 'exact' })
          .in('id', ids).order('id').range(start, end)
      )
      for (const profile of batch) profiles.set(profile.id, profile)
    }
    const subscriptions: BillingSubscription[] = rows.map(row => {
      const profile = profiles.get(row.user_id)
      return {
        id: row.id,
        userId: row.user_id,
        email: profile?.email ?? 'Profile unavailable',
        fullName: profile?.full_name ?? null,
        companyName: profile?.company_name ?? null,
        stripeCustomerId: row.stripe_customer_id,
        stripeSubscriptionId: row.stripe_subscription_id,
        plan: row.plan,
        status: row.status,
        currentPeriodStart: row.current_period_start,
        currentPeriodEnd: row.current_period_end,
        createdAt: row.created_at,
      }
    })
    return NextResponse.json({ subscriptions, summary: summarizeSubscriptions(rows, users.count) })
  } catch (error) {
    console.error('[admin/billing]', error)
    return NextResponse.json({ error: 'Billing data unavailable' }, { status: 503 })
  }
}
