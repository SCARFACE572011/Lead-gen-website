const redirectBase = 'https://leadzipp.com'

export function safeAuthRedirect(target: string | null): string | null {
  if (!target?.startsWith('/') || target.startsWith('//') || target.startsWith('/\\')) {
    return null
  }

  try {
    const url = new URL(target, redirectBase)
    if (url.origin !== redirectBase || url.pathname.startsWith('//')) return null
    return url.pathname + url.search + url.hash
  } catch {
    return null
  }
}

export function safeSearchAuthRedirect(target: string | null): string | null {
  const destination = safeAuthRedirect(target)
  return destination && new URL(destination, redirectBase).pathname === '/search' ? destination : null
}

// Refill the form after a session expires. Never silently rerun a metered
// search, or include a continuation token or a returned business in a URL.
export function searchLoginHref(search?: import('@/types/lead').SearchParams, checkWebsites = false) {
  const query = new URLSearchParams({ setup: '1' })
  if (search) {
    if (search.location) query.set('location', search.location)
    else if (search.zipCode) query.set('zip', search.zipCode)
    if (search.countryCode) query.set('country', search.countryCode)
    if (search.radiusKm != null) query.set('radiusKm', String(search.radiusKm))
    else query.set('radius', String(search.radiusMiles))
    for (const key of ['category', 'keyword', 'exactZip', 'hasPhone', 'hasWebsite', 'noWebsite', 'websiteUnlisted', 'minRating', 'minReviews', 'excludeSaved'] as const) {
      const value = search[key]
      if (value) query.set(key, String(value))
    }
  }
  if (checkWebsites) query.set('view', 'prospects')
  return '/login?' + new URLSearchParams({ redirectTo: '/search?' + query })
}
