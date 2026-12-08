import type { SearchParams } from '@/types/lead'

const booleanOptions = ['exactZip', 'hasWebsite', 'noWebsite', 'websiteUnlisted', 'hasPhone'] as const
const numericOptions = ['minRating', 'minReviews'] as const

export type SavedSearchOptions = Pick<SearchParams,
  typeof booleanOptions[number] | typeof numericOptions[number]>

export function readSavedSearchOptions(value: unknown): SavedSearchOptions {
  const options: SavedSearchOptions = {}
  if (!value || typeof value !== 'object') return options
  const input = value as Record<string, unknown>
  for (const key of booleanOptions) {
    if (input[key] === true) options[key] = true
  }
  for (const key of numericOptions) {
    const amount = input[key]
    if (typeof amount === 'number' && Number.isFinite(amount) && amount > 0) {
      options[key] = Math.min(amount, key === 'minRating' ? 5 : 1_000_000)
    }
  }
  return options
}

export function savedSearchUrl(search: Pick<SavedSearch, 'zip' | 'radius' | 'category' | 'keyword' | 'countryCode' | 'radiusKm' | 'searchOptions'>): string {
  const query = new URLSearchParams({ zip: search.zip, radius: String(search.radius), category: search.category })
  if (search.keyword) query.set('keyword', search.keyword)
  if (search.countryCode) query.set('country', search.countryCode)
  if (search.radiusKm != null) query.set('radiusKm', String(search.radiusKm))
  for (const [key, value] of Object.entries(search.searchOptions ?? {})) {
    if (value != null) query.set(key, String(value))
  }
  return `/search?${query.toString()}`
}

export type SavedSearchAlertCadence = 'daily' | 'weekly'

export interface SavedSearch {
  id: string
  userId: string
  name: string
  /** US ZIP, or the free-text location of a worldwide search ("Berlin, Germany"). */
  zip: string
  /** Legacy radius column: always integer MILES. Kept for US ZIP searches. */
  radius: number
  category: string
  keyword?: string
  /** ISO 3166-1 alpha-2 the search was run with. Absent for legacy rows and for
   *  US ZIP searches, where "no country" already means US. Undefined whenever the
   *  saved_searches.country_code column has not been migrated in yet. */
  countryCode?: string
  /** Canonical radius in km for worldwide searches. Preferred over `radius` when
   *  present, because km -> integer miles -> km does not round-trip (25 km would
   *  come back as 26 km and miss the cache pool). Undefined until the
   *  saved_searches.radius_km column has been migrated in. */
  radiusKm?: number
  searchOptions?: SavedSearchOptions
  alertEnabled: boolean
  alertCadence?: SavedSearchAlertCadence
  lastPlaceIds: string[]
  lastRunAt?: string
  createdAt: string
}
