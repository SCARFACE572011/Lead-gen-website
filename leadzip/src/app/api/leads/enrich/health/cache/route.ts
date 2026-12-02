import { NextResponse } from 'next/server'
import { requireActiveUser } from '@/lib/requireActiveUser'
import { createClient } from '@/lib/supabase/server'
import { readFreshWebsiteChecks } from '@/lib/websiteCheckCache'

const MAX_WEBSITES = 100

export async function POST(request: Request) {
  const supabase = await createClient()
  const auth = await requireActiveUser(supabase)
  if (!auth.ok) return auth.response

  let body: { websites?: unknown } | null
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 })
  }

  const websites = body?.websites
  if (!Array.isArray(websites) || websites.length > MAX_WEBSITES || websites.some((website) => typeof website !== 'string')) {
    return NextResponse.json({ error: 'Provide up to 100 website URLs.' }, { status: 400 })
  }

  const observations = await readFreshWebsiteChecks(supabase, auth.user.id, websites)
  return NextResponse.json({ checks: Array.from(observations, ([website, result]) => ({ website, result })) }, {
    headers: { 'Cache-Control': 'private, no-store' },
  })
}
