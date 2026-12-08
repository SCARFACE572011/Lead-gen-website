import { NextResponse } from 'next/server'
import { createClient as createServiceClient } from '@supabase/supabase-js'
import { createClient } from '@/lib/supabase/server'
import { requireActiveUser } from '@/lib/requireActiveUser'
import { savedSearchesLimiter, checkRateLimit } from '@/lib/ratelimit'
import { readTerritoryFeed, refreshSavedTerritory } from '@/lib/savedTerritories'

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  if (!uuid.test(id)) return NextResponse.json({ error: 'Saved search not found.' }, { status: 404 })

  const client = await createClient()
  const auth = await requireActiveUser(client)
  if (!auth.ok) return auth.response
  const { user } = auth

  const body = await request.json().catch(() => null) as
    { action?: unknown; updateId?: unknown } | null
  const dismiss = body?.action === 'dismiss' && typeof body.updateId === 'string' && uuid.test(body.updateId)
  if (body?.action !== 'refresh' && !dismiss) {
    return NextResponse.json({ error: 'Choose an action for this territory.' }, { status: 400 })
  }

  const limited = await checkRateLimit(savedSearchesLimiter, user.id).catch(() => null)
  if (!limited && !dismiss) {
    return NextResponse.json({ error: 'Territory updates are temporarily unavailable.' }, { status: 503 })
  }
  if (limited && !limited.success) {
    return NextResponse.json({ error: 'Too many requests. Try again shortly.' }, {
      status: 429, headers: { 'Retry-After': String(limited.retryAfter) },
    })
  }

  const { data: search, error } = await client.from('saved_searches').select('*')
    .eq('id', id).eq('user_id', user.id).maybeSingle()
  if (error) return NextResponse.json({ error: 'Could not load that saved search.' }, { status: 503 })
  if (!search) return NextResponse.json({ error: 'Saved search not found.' }, { status: 404 })

  try {
    const db = createServiceClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
      auth: { autoRefreshToken: false, persistSession: false },
    })

    if (dismiss) {
      const result = await db.from('saved_territory_events').update({ dismissed_at: new Date().toISOString() })
        .eq('search_id', id).eq('id', body.updateId as string).is('dismissed_at', null)
      if (result.error) throw result.error
      return NextResponse.json({ territory: await readTerritoryFeed(db, user.id) })
    }

    const outcome = await refreshSavedTerritory(db, search)
    return NextResponse.json({ outcome, territory: await readTerritoryFeed(db, user.id) })
  } catch (error) {
    console.error('[saved-territory-updates] could not finish action', error)
    return NextResponse.json({ error: 'Could not update this territory. Please try again.' }, { status: 503 })
  }
}
