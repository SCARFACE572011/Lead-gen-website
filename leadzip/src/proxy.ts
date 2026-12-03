import { createServerClient } from '@supabase/ssr'
import { createClient as createSupabaseClient } from '@supabase/supabase-js'
import { NextResponse, type NextRequest } from 'next/server'
import { authLimiter, checkRateLimit } from '@/lib/ratelimit'
import { hasPlatformAdminAccess } from '@/lib/admin-auth'
import { safeSearchAuthRedirect } from '@/lib/authRedirect'

// Every private page surface. The (dashboard) layout is a client component with
// no server guard, so this list is the only page-level auth gate: it must stay
// in sync with NOINDEX_PATHS in next.config.ts. Note '/saved' also prefix-matches
// '/saved-searches', but both are listed explicitly so neither can be dropped by
// accident.
const PROTECTED_ROUTES = [
  '/dashboard',
  '/search',
  '/saved',
  '/saved-searches',
  '/market-gaps',
  '/history',
  '/exports',
  '/settings',
  '/admin',
]
// Note: /reset-password is intentionally NOT an auth route — the recovery flow
// establishes an authenticated session before landing there, and updateUser
// requires that session, so authenticated users must be allowed to reach it.
const AUTH_ROUTES = ['/login', '/signup', '/forgot-password']
const PLACEHOLDER_URL = 'https://placeholder.supabase.co'

export async function proxy(request: NextRequest) {
  let supabaseResponse = NextResponse.next({ request })

  // Rate limit auth endpoints per IP
  if (request.nextUrl.pathname === '/api/auth/send-reset-email') {
    const ip = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ?? 'unknown'
    const { success, retryAfter } = await checkRateLimit(authLimiter, ip)
    if (!success) {
      return NextResponse.json(
        { error: 'Too many requests', retryAfter },
        { status: 429, headers: { 'Retry-After': String(retryAfter) } }
      )
    }
  }

  // Skip auth enforcement when Supabase isn't configured yet
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
  if (!supabaseUrl || supabaseUrl === PLACEHOLDER_URL) {
    return supabaseResponse
  }

  const supabase = createServerClient(
    supabaseUrl,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || 'placeholder-anon-key',
    {
      cookies: {
        getAll() { return request.cookies.getAll() },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value))
          supabaseResponse = NextResponse.next({ request })
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(name, value, options)
          )
        },
      },
    }
  )

  // Refresh session
  const { data: { user } } = await supabase.auth.getUser()

  const pathname = request.nextUrl.pathname
  const isProtected = PROTECTED_ROUTES.some(r => pathname.startsWith(r))
  const isAuthRoute = AUTH_ROUTES.some(r => pathname.startsWith(r))
  const isPlatformAdminRoute = pathname === '/admin' || pathname.startsWith('/admin/')
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY
  const adminDb = isProtected && user && serviceRoleKey
    ? createSupabaseClient(supabaseUrl, serviceRoleKey, {
        auth: { autoRefreshToken: false, persistSession: false },
      })
    : null

  // Deactivated user check — kick them out before they reach any protected page
  if (user && adminDb) {
    const { data: userProfile } = await adminDb
      .from('users_profile')
      .select('status')
      .eq('id', user.id)
      .maybeSingle()

    if (userProfile?.status === 'deactivated') {
      await adminDb.auth.admin.signOut(user.id, 'global')
      const url = request.nextUrl.clone()
      url.pathname = '/login'
      url.searchParams.set('deactivated', 'true')
      return NextResponse.redirect(url)
    }
  }

  // The customer-facing Agency plan and workspace `owner` role never grant
  // access to the platform control plane. Fail closed before /admin renders;
  // every admin API independently repeats this same authorization check.
  if (isPlatformAdminRoute && user && !(await hasPlatformAdminAccess(user, adminDb))) {
    const url = request.nextUrl.clone()
    url.pathname = '/dashboard'
    url.search = ''
    return NextResponse.redirect(url)
  }

  // Unauthenticated user trying to access protected route
  if (isProtected && !user) {
    const url = request.nextUrl.clone()
    url.pathname = '/login'
    url.search = ''
    url.searchParams.set('redirectTo', pathname + request.nextUrl.search)
    return NextResponse.redirect(url)
  }

  if (isAuthRoute && user) {
    // A signed-in visitor can continue a homepage search immediately.
    const searchDestination = pathname === '/signup' && !request.nextUrl.searchParams.has('plan')
      ? safeSearchAuthRedirect(request.nextUrl.searchParams.get('redirectTo'))
      : null
    if (searchDestination) {
      const redirect = NextResponse.redirect(new URL(searchDestination, request.nextUrl.origin))
      for (const cookie of supabaseResponse.cookies.getAll()) redirect.cookies.set(cookie)
      return redirect
    }
    const url = request.nextUrl.clone()
    url.pathname = '/dashboard'
    return NextResponse.redirect(url)
  }

  return supabaseResponse
}

export const config = {
  matcher: [
    '/((?!_next/static|_next/image|favicon.ico|og|api/stripe/webhook|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)',
  ],
}
