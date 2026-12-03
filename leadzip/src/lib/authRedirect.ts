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
