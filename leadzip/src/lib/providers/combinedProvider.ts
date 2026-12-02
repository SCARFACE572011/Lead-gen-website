import { SearchParams, SearchResult } from '@/types/lead'
import { searchLeadsGooglePlaces } from './googlePlacesProvider'
import { searchLeadsYelp } from './yelpProvider'
import { searchLeadsHere } from './hereProvider'
import { searchLeadsTomTom } from './tomtomProvider'
import { searchLeadsOSM } from './osmProvider'
import { isOverturePilot } from '@/lib/providers/overturePilotCoverage'

/**
 * Combined provider — tries each source in order, returns the first that succeeds with results.
 *
 * Priority:
 * 1. Google Places  (richest data — if GOOGLE_PLACES_API_KEY is set)
 * 2. Yelp           (high-quality local business data — if YELP_API_KEY is set)
 * 3. Here Places    (free 1,000/day — if HERE_API_KEY is set)
 * 4. TomTom         (free 2,500/day — if TOMTOM_API_KEY is set)
 * 5. OpenStreetMap  (free, no key — real businesses, sparse contact info)
 *
 * WHY THIS FILE REPORTS FAILURES INSTEAD OF ONLY LOGGING THEM
 * -----------------------------------------------------------
 * Every `catch` here used to `console.warn` and fall through, so a dead
 * upstream key and a genuinely empty rural ZIP produced the identical
 * response: `leads: []`. Between 2026-09-02 and 2026-09-25 that hid a total
 * Google Places outage behind the product's ordinary "no businesses found"
 * empty state: 86% of September searches returned nothing, against 3% in May,
 * with no deploy in between. The only evidence was in logs nobody was tailing,
 * and users re-ran the same ZIP six times in a row instead of being told.
 *
 * A provider that THREW is now recorded in `providerErrors` and sets
 * `degraded`, which travels with the result to the API and the UI. A provider
 * that was reachable and legitimately had zero rows is NOT degradation.
 * "We found nothing here" and "our sources are down" must never look alike.
 *
 * The OSM call is also inside the loop's try/catch now. It used to be a bare
 * `return searchLeadsOSM(params)`, so an Overpass timeout on the last resort
 * escaped as an unhandled rejection and surfaced as a 500.
 */

/** One upstream source, in fallback order. `source` is persisted to
 *  leads_cache and search_history, so these strings are a data contract. */
interface ProviderAttempt {
  source: string
  /** Absent for providers that need no credentials (OSM). */
  envKey?: string
  run: (params: SearchParams) => Promise<SearchResult>
}

const PROVIDERS: ProviderAttempt[] = [
  { source: 'google_places', envKey: 'GOOGLE_PLACES_API_KEY', run: searchLeadsGooglePlaces },
  { source: 'yelp', envKey: 'YELP_API_KEY', run: searchLeadsYelp },
  { source: 'here', envKey: 'HERE_API_KEY', run: searchLeadsHere },
  { source: 'tomtom', envKey: 'TOMTOM_API_KEY', run: searchLeadsTomTom },
  { source: 'osm', run: searchLeadsOSM },
]

export async function searchLeadsCombined(params: SearchParams): Promise<SearchResult> {
  if (isOverturePilot()) {
    try {
      const { searchLeadsOverture } = await import('./overturePlacesProvider')
      return await searchLeadsOverture(params)
    } catch (err) {
      console.error('[combinedProvider] Overture search unavailable:', err)
      return { leads: [], total: 0, source: 'overture_places', degraded: true, providerErrors: ['overture_places'] }
    }
  }

  const providerErrors: string[] = []
  /** Providers that answered normally and simply had nothing for this query. */
  const healthyEmptyProviders: string[] = []
  /** Richest empty answer seen, kept for its center/locationLabel context. */
  let lastHealthyEmpty: SearchResult | null = null

  for (const provider of PROVIDERS) {
    if (provider.envKey && !process.env[provider.envKey]) continue

    let result: SearchResult
    try {
      result = await provider.run(params)
    } catch (err) {
      // A thrown provider is an outage, not an answer about the world.
      providerErrors.push(provider.source)
      console.warn(`[combinedProvider] ${provider.source} failed:`, err)
      continue
    }

    // A provider may report its own degradation without throwing: osmProvider
    // handles Overpass errors internally so that a sparse area and a dead
    // mirror stay distinguishable. Carry that verdict up.
    if (result.degraded) {
      providerErrors.push(...(result.providerErrors ?? [provider.source]))
    }

    if (result.leads.length > 0) {
      return {
        ...result,
        source: result.source ?? provider.source,
        ...degradationFields(providerErrors),
      }
    }

    if (!result.degraded) {
      healthyEmptyProviders.push(provider.source)
      lastHealthyEmpty = result
      console.warn(`[combinedProvider] ${provider.source} returned 0 leads, falling through`)
    }
  }

  // Nothing had leads. Keep whatever geographic context we resolved, and be
  // explicit about whether this is emptiness or breakage.
  const base: SearchResult = lastHealthyEmpty
    ? { ...lastHealthyEmpty, leads: [], total: 0 }
    : { leads: [], total: 0, source: providerErrors[0] ?? 'osm' }

  if (providerErrors.length > 0 && healthyEmptyProviders.length === 0) {
    // Not one provider answered. We do not know what is out there, so the
    // caller must not render this as "no businesses found".
    console.error(
      '[combinedProvider] every configured provider failed:',
      providerErrors.join(', ')
    )
  }

  return { ...base, ...degradationFields(providerErrors) }
}

/** Attach the degradation fields only when something actually broke, so an
 *  ordinary empty result stays exactly the shape callers already handle. */
function degradationFields(providerErrors: string[]): Partial<SearchResult> {
  if (providerErrors.length === 0) return {}
  return { degraded: true, providerErrors: [...new Set(providerErrors)] }
}
