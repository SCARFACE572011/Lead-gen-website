import { createHmac, randomUUID } from 'node:crypto'
import { NextRequest, NextResponse } from 'next/server'
import { getClientIp } from '@/lib/clientIp'
import { resolveOpenLocation } from '@/lib/openGeocode'
import { resolveOvertureSearchLocation, searchLeadsOverture } from '@/lib/providers/overturePlacesProvider'
import { anonSearchBurstLimiter, checkRateLimit, reserveGuestSearch, settleGuestSearch } from '@/lib/ratelimit'
import { requireActiveUser } from '@/lib/requireActiveUser'
import { createClient } from '@/lib/supabase/server'
import { LEAD_CATEGORIES, type SearchParams } from '@/types/lead'

export const maxDuration = 60

const MAX_PREVIEW_LEADS = 3
const USED_COOKIE = 'leadzipp_preview_used'
const COOKIE_AGE_SECONDS = 365 * 24 * 60 * 60
const ZIP = /^\d{5}(?:-\d{4})?$/
const CATEGORIES = new Set<string>(LEAD_CATEGORIES.filter((category) => category !== 'Custom Keyword'))

function previewError(error: string, code: string, status: number, retryAfter?: number) {
  const headers: Record<string, string> = { 'Cache-Control': 'no-store' }
  if (retryAfter) headers['Retry-After'] = String(retryAfter)
  return NextResponse.json({ error, code }, { status, headers })
}

function previewUnavailable() {
  return previewError('The search preview is temporarily unavailable. Please try again.', 'search_unavailable', 503)
}

function signupRequired() {
  return previewError('Create a free account to keep searching.', 'signup_required', 401)
}

export async function POST(request: NextRequest) {
  // Browser-initiated requests from other sites must never consume a preview.
  if (request.headers.get('sec-fetch-site') === 'cross-site') {
    return previewError('Open LeadZipp to try a search.', 'invalid_request', 403)
  }

  const raw: unknown = await request.json().catch(() => null)
  const input = raw && typeof raw === 'object' ? raw as Record<string, unknown> : {}
  const location = typeof input.location === 'string' ? input.location.trim() : ''
  const category = typeof input.category === 'string' ? input.category.trim() : ''
  if (location.length < 2 || location.length > 80) {
    return previewError('Enter a ZIP code, postal code, or city.', 'invalid_location', 422)
  }
  if (category && !CATEGORIES.has(category)) {
    return previewError('Choose a business type from the list.', 'invalid_category', 422)
  }

  const secret = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!secret) return previewUnavailable()
  const network = createHmac('sha256', secret).update(`leadzip:preview:${getClientIp(request)}`).digest('hex')
  const token = randomUUID()
  let reserved = false
  try {
    const auth = await requireActiveUser(await createClient())
    if (auth.ok) return previewError('Continue to your workspace to search.', 'authenticated', 409)
    if (auth.reason === 'deactivated') return auth.response
    if (request.cookies.has(USED_COOKIE)) return signupRequired()

    const reservation = await reserveGuestSearch(network, token)
    if (reservation === 'complete') return signupRequired()
    if (reservation === 'in_progress') {
      return previewError('A search is already running. Give it a moment and try again.', 'preview_in_progress', 409)
    }
    reserved = true

    const burst = await checkRateLimit(anonSearchBurstLimiter, network)
    if (!burst.success) return previewError('Too many attempts. Try again in a moment.', 'rate_limited', 429, burst.retryAfter)

    const zipCode = ZIP.test(location) ? location.slice(0, 5) : ''
    const params: SearchParams = {
      zipCode,
      location: zipCode ? undefined : location,
      category,
      radiusMiles: zipCode ? 25 : 1.24,
      radiusKm: zipCode ? undefined : 2,
      exactZip: Boolean(zipCode),
      outreachOrder: true,
      ...(input.websiteUnlisted === true && { websiteUnlisted: true }),
      pageSize: MAX_PREVIEW_LEADS,
    }
    // The preview uses open data even in a legacy deployment. It never invokes
    // the legacy billable Places provider or authenticated enrichment flows.
    const resolved = await resolveOvertureSearchLocation(params) ?? await resolveOpenLocation(zipCode || location)
    if (!resolved) return previewError('We couldn’t locate that area. Try adding a country or state.', 'invalid_location', 422)

    const result = await searchLeadsOverture({ ...params, resolved })
    if (result.coverage === 'outside' || (result.degraded && !result.leads.length)) return previewUnavailable()

    // An empty preview still counts toward the burst limit. Only a match
    // consumes the one-time guest preview and sets the browser cookie.
    const canRetry = result.leads.length === 0
    if (!await settleGuestSearch(network, token, !canRetry)) return previewUnavailable()
    reserved = false
    const response = NextResponse.json({
      locationLabel: result.locationLabel || resolved.displayName,
      leads: result.leads.slice(0, MAX_PREVIEW_LEADS).map((lead) => ({
        businessName: lead.businessName,
        category: lead.category,
        websiteListed: Boolean(lead.website),
      })),
      ...(canRetry ? { canRetry } : {}),
    }, { headers: { 'Cache-Control': 'no-store' } })
    if (canRetry) return response

    response.cookies.set(USED_COOKIE, '1', {
      maxAge: COOKIE_AGE_SECONDS,
      path: '/api/leads/search/preview',
      httpOnly: true,
      sameSite: 'strict',
      secure: process.env.NODE_ENV === 'production',
    })
    return response
  } catch (error) {
    console.warn('[search/preview] unavailable', error instanceof Error ? error.name : 'unknown')
    return previewUnavailable()
  } finally {
    if (reserved) {
      // The short reservation also expires if Redis cannot be reached here.
      await settleGuestSearch(network, token, false).catch(() => {})
    }
  }
}
