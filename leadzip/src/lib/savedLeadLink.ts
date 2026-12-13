// Keep the provider ID in the fragment, out of the page request and referrer.
// This link never substitutes for loading the signed-in account's saved rows.
const prefix = '#lead='

export function savedLeadHref(id: string): string {
  return '/saved' + prefix + encodeURIComponent(id)
}

// null means ordinary navigation. An empty ID means a malformed lead link,
// which should offer recovery without making a targeted request.
export function savedLeadIdFromHash(hash: string): string | null {
  if (!hash.startsWith(prefix)) return null
  try {
    const id = decodeURIComponent(hash.slice(prefix.length))
    return id.length <= 512 && id.trim() === id && !/[\u0000-\u001f\u007f]/.test(id) ? id : ''
  } catch {
    return ''
  }
}

// The browser carries the bookmark fragment through the server's login
// redirect. Reattach it only to an already validated Saved destination.
export function restoreSavedLeadHash(destination: string, hash: string): string {
  if (destination.includes('#') || (destination !== '/saved' && !destination.startsWith('/saved?'))) {
    return destination
  }
  const id = savedLeadIdFromHash(hash)
  return id ? destination + prefix + encodeURIComponent(id) : destination
}

// A deep link can bring an older business into the list before its normal page.
// Count only the rows from sequential pages to avoid skipping another business.
export function savedPageOffset(rows: readonly { id: string }[], extraIds: ReadonlySet<string>): number {
  return rows.reduce((offset, row) => offset + (extraIds.has(row.id) ? 0 : 1), 0)
}
