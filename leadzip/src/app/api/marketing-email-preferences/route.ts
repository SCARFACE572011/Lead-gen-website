import { createClient as createSupabaseClient } from '@supabase/supabase-js'
import { requireActiveUser } from '@/lib/requireActiveUser'
import { createClient } from '@/lib/supabase/server'

const CONSENT_VERSION = 'product-updates-v1'
const CACHE_HEADERS = { 'Cache-Control': 'private, no-store' }

type Preference = { subscribed: boolean; source: 'signup' | 'settings' }

function json(body: { subscribed: boolean } | { error: string }, status = 200) {
  return Response.json(body, { status, headers: CACHE_HEADERS })
}

function serviceClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!url || !key) return null
  return createSupabaseClient(url, key, { auth: { autoRefreshToken: false, persistSession: false } })
}

function unavailable() {
  return json({ error: 'Email preferences are temporarily unavailable. Try again shortly.' }, 503)
}

function isPreference(value: unknown): value is Preference {
  return typeof value === 'object' && value !== null && Object.keys(value).length === 2
    && 'subscribed' in value && typeof value.subscribed === 'boolean'
    && 'source' in value && (value.source === 'signup' || value.source === 'settings')
}

function isSameOrigin(request: Request) {
  const origin = request.headers.get('origin')
  if (!origin) return false
  try {
    const source = new URL(origin)
    // Next can report its internal bind address in Request.url.
    const host = request.headers.get('host') ?? new URL(request.url).host
    const local = ['localhost', '127.0.0.1', '[::1]'].includes(source.hostname)
    return origin === source.origin && source.host === host &&
      (source.protocol === 'https:' || (local && source.protocol === 'http:'))
  } catch {
    return false
  }
}

export async function GET() {
  const auth = await requireActiveUser(await createClient())
  if (!auth.ok) return auth.response

  const email = auth.user.email?.trim().toLowerCase()
  if (!email || !auth.user.email_confirmed_at) return json({ subscribed: false })

  const db = serviceClient()
  if (!db) return unavailable()

  const { data, error } = await db
    .from('marketing_email_preferences')
    .select('user_id')
    .eq('user_id', auth.user.id)
    .eq('email', email)
    .not('opted_in_at', 'is', null)
    .is('suppressed_at', null)
    .maybeSingle()

  if (error) return unavailable()
  return json({ subscribed: Boolean(data) })
}

export async function PUT(request: Request) {
  if (!isSameOrigin(request)) {
    return json({ error: 'Request origin is not allowed.' }, 403)
  }

  const auth = await requireActiveUser(await createClient())
  if (!auth.ok) return auth.response

  const contentType = request.headers.get('content-type')?.split(';', 1)[0].trim().toLowerCase()
  const body: unknown = contentType === 'application/json' ? await request.json().catch(() => null) : null
  if (!isPreference(body)) return json({ error: 'Invalid email preference.' }, 400)

  const email = auth.user.email?.trim().toLowerCase() || null
  if (body.subscribed && (!email || !auth.user.email_confirmed_at)) {
    return json({ error: 'Confirm your account email before subscribing to updates.' }, 409)
  }

  const db = serviceClient()
  if (!db) return unavailable()

  const { data, error } = await db.rpc('set_marketing_email_preference', {
    p_user_id: auth.user.id,
    p_email: email,
    p_subscribed: body.subscribed,
    p_source: body.source,
    p_consent_version: CONSENT_VERSION,
  })

  if (error || typeof data !== 'boolean') return unavailable()
  if (body.subscribed && !data) {
    return json({ error: 'Your account email changed. Reload this page and try again.' }, 409)
  }
  return json({ subscribed: data })
}
