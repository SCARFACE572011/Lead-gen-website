import { NextResponse } from 'next/server'
import { createClient as createServerClient } from '@/lib/supabase/server'
import { createClient } from '@supabase/supabase-js'
import { requireActiveUser } from '@/lib/requireActiveUser'
import { resolveProductAccess } from '@/lib/productAccess'
import { getPlanPolicy } from '@/lib/planPolicy'
import { readLiveSearchUsage } from '@/lib/liveSearchUsage'

export const dynamic = 'force-dynamic'

function serviceClient() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { auth: { autoRefreshToken: false, persistSession: false } }
  )
}

export async function GET() {
  const supabase = await createServerClient()
  const auth = await requireActiveUser(supabase, {
    columns: ['plan', 'role', 'workspace_id'],
  })
  if (!auth.ok) return auth.response

  const db = serviceClient()
  const access = await resolveProductAccess(db, auth.user.id, auth.profile)
  if (!access) {
    return NextResponse.json(
      { error: 'Usage is temporarily unavailable.' },
      { status: 503, headers: { 'Cache-Control': 'no-store' } }
    )
  }

  const [{ used, limit, known }, { count: savedLeads, error: savedLeadsError }, { data: subscription }] =
    await Promise.all([
      readLiveSearchUsage(db, access),
      db.from('leads')
        .select('id', { count: 'exact', head: true })
        .eq('user_id', auth.user.id),
      db.from('subscriptions')
        .select('status, current_period_end, stripe_customer_id')
        .eq('user_id', auth.user.id)
        .order('updated_at', { ascending: false })
        .limit(1)
        .maybeSingle(),
    ])

  const policy = getPlanPolicy(access.plan, access.role)
  const isPlatformAdmin = access.role === 'admin'
  if (savedLeadsError) console.error('[usage] saved lead count failed', savedLeadsError.code)

  return NextResponse.json(
    {
      plan: access.plan,
      isPlatformAdmin,
      workspaceShared: access.quotaSubjectUserId !== auth.user.id,
      searches: { used, limit, known },
      savedLeads: {
        used: savedLeadsError ? null : savedLeads,
        limit: isPlatformAdmin ? null : policy.savedLeads,
        known: !savedLeadsError && savedLeads != null,
      },
      subscription: subscription ?? null,
      canManageBilling: !!subscription?.stripe_customer_id,
    },
    { headers: { 'Cache-Control': 'no-store' } }
  )
}
