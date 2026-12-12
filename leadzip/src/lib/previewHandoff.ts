import type { Lead } from '@/types/lead'

type PreviewRow = Pick<Lead, 'businessName' | 'category'> & { websiteListed: boolean }

const KEY = 'leadzipp_preview_order'
const MAX_AGE = 30 * 60 * 1000

// The guest and signed-in endpoints use the same directory order. Compare
// the public projection before ranking, without storing names, queries or IDs.
async function signature(query: string, rows: PreviewRow[]) {
  const input = JSON.stringify([query, rows.map(row => [row.businessName, row.category, row.websiteListed])])
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(input))
  return Array.from(new Uint8Array(digest)).join('.')
}

export async function rememberPreview(query: string, rows: PreviewRow[]) {
  try {
    sessionStorage.removeItem(KEY)
    if (!rows.length || rows.length > 3) return
    const hash = await signature(query, rows)
    sessionStorage.setItem(KEY, JSON.stringify({ hash, count: rows.length, at: Date.now() }))
  } catch { /* Storage and Web Crypto are optional. Never block a guest search. */ }
}

export async function takePreviewIds(query: string, leads: Lead[]): Promise<string[]> {
  try {
    const raw = sessionStorage.getItem(KEY)
    if (!raw) return []
    sessionStorage.removeItem(KEY)
    const { hash, count, at } = JSON.parse(raw)
    const age = Date.now() - at
    if (!Number.isFinite(at) || age < 0 || age > MAX_AGE ||
        !Number.isInteger(count) || count < 1 || count > 3 || count > leads.length) return []
    const first = leads.slice(0, count)
    const projection = first.map(({ businessName, category, website }) => ({
      businessName, category, websiteListed: Boolean(website),
    }))
    return hash === await signature(query, projection) ? first.map(row => row.id) : []
  } catch {
    return []
  }
}

// Reuse current records, including fresh website checks. Never add extra
// listings, rerun a search or change relative priority among the other rows.
export function previewFirst(ranked: Lead[], ids: string[]) {
  if (!ids.length) return ranked
  const matches = new Map(ranked.map(row => [row.id, row]))
  const first: Lead[] = []
  for (const id of ids) {
    const row = matches.get(id)
    if (row) first.push(row)
    matches.delete(id)
  }
  return [...first, ...matches.values()]
}
