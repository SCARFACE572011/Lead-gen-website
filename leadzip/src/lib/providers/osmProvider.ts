import { Lead, SearchParams, SearchResult } from '@/types/lead'
import { calculateLeadScore } from '@/lib/scoring'
import { resolveSearchLocation } from '@/lib/geocode'
import { formatPhone } from '@/lib/phoneFormatter'

/**
 * Overpass endpoints, tried in order. The main instance is community-run and
 * routinely rate-limits or drops requests under load (verified unreachable for
 * >30s from two networks on 2026-09-25, while every other host we call
 * answered in under a second). Since OSM is the LAST resort in
 * combinedProvider, a single hung endpoint meant every search in the product
 * returned an empty list, so one mirror is the difference between degraded and
 * dead.
 */
const OVERPASS_URLS = [
  'https://overpass-api.de/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter',
] as const
const OVERPASS_TIMEOUT_MS = 20000
const USER_AGENT = 'LeadZipp/1.0 (+https://leadzipp.com)'

// OSM tag expressions per category
const OSM_CATEGORY_TAGS: Record<string, string[]> = {
  'Restaurants': ['amenity=restaurant', 'amenity=cafe', 'amenity=fast_food', 'amenity=bar'],
  'Dentists': ['healthcare=dentist', 'amenity=dentist'],
  'Law Firms': ['office=lawyer', 'office=legal'],
  'Contractors': ['craft=builder', 'craft=construction', 'office=construction_company'],
  'Auto Shops': ['shop=car_repair', 'shop=tyres', 'shop=car_parts'],
  'Real Estate Agents': ['office=estate_agent', 'office=real_estate_agent'],
  'Medical Clinics': ['amenity=clinic', 'amenity=doctors', 'healthcare=clinic', 'healthcare=doctor'],
  'Gyms & Fitness': ['leisure=fitness_centre', 'leisure=sports_centre', 'shop=sports'],
  'Hair & Beauty Salons': ['shop=hairdresser', 'shop=beauty', 'shop=cosmetics'],
  'Manufacturers': ['industrial=factory', 'craft=fabricator'],
  'Distributors': ['industrial=warehouse', 'office=wholesale'],
  'Plumbers': ['craft=plumber'],
  'Electricians': ['craft=electrician'],
  'Landscaping': ['craft=gardener', 'shop=garden_centre'],
  'HVAC Services': ['craft=hvac', 'craft=heating_cooling'],
  'Cleaning Services': ['shop=cleaning', 'office=cleaning'],
  'Photographers': ['shop=photographer', 'office=photographer'],
  'Catering': ['shop=catering', 'amenity=catering'],
  'Pet Services': ['shop=pet', 'shop=veterinary', 'amenity=veterinary', 'craft=pet_grooming'],
  'Roofing': ['craft=roofer'],
  'Moving Companies': ['shop=moving', 'office=moving'],
  'Insurance Agents': ['office=insurance'],
  'Accountants': ['office=accountant', 'office=tax_advisor'],
  'Chiropractors': ['healthcare=alternative', 'amenity=chiropractor'],
  'IT Services': ['office=it', 'shop=computer'],
  'Financial Advisors': ['office=financial_advisor', 'office=financial'],
  'Mortgage Brokers': ['office=mortgage', 'office=financial'],
  'Property Management': ['office=property_management'],
  'Tutoring Centers': ['amenity=tutoring', 'office=tutoring', 'amenity=language_school'],
  'Childcare & Daycares': ['amenity=childcare', 'amenity=kindergarten'],
  'Yoga Studios': ['shop=yoga', 'leisure=yoga'],
  'Therapy & Counseling': ['healthcare=psychotherapist', 'healthcare=counselling', 'office=therapist'],
  'Veterinarians': ['amenity=veterinary'],
  'Optometrists': ['healthcare=optometrist', 'shop=optician'],
  'Pharmacies': ['amenity=pharmacy', 'healthcare=pharmacy'],
  'Event Planners': ['office=event_management'],
  'Printing Services': ['shop=copyshop', 'craft=printer', 'shop=printing'],
  'Security Companies': ['office=security', 'shop=security'],
  'Pest Control': ['craft=pest_control', 'shop=pest_control'],
  'Pool Services': ['shop=swimming_pool'],
  'Solar Installers': ['craft=solar_installer', 'shop=energy', 'shop=solar'],
  'Marketing Agencies': ['office=advertising_agency', 'office=marketing'],
}

interface OsmTags {
  name?: string
  'addr:housenumber'?: string
  'addr:street'?: string
  'addr:city'?: string
  'addr:state'?: string
  'addr:postcode'?: string
  phone?: string
  'contact:phone'?: string
  website?: string
  'contact:website'?: string
  opening_hours?: string
  [key: string]: string | undefined
}

interface OsmElement {
  type: 'node' | 'way' | 'relation'
  id: number
  lat?: number
  lon?: number
  center?: { lat: number; lon: number }
  tags?: OsmTags
}

interface OverpassResponse {
  elements: OsmElement[]
}



function buildOverpassQuery(
  tags: string[],
  lat: number,
  lon: number,
  radiusM: number
): string {
  const parts = tags.flatMap((tag) => {
    const eqIdx = tag.indexOf('=')
    const key = tag.slice(0, eqIdx)
    const val = tag.slice(eqIdx + 1)
    return [
      `node["${key}"="${val}"](around:${radiusM},${lat},${lon});`,
      `way["${key}"="${val}"](around:${radiusM},${lat},${lon});`,
      `relation["${key}"="${val}"](around:${radiusM},${lat},${lon});`,
    ]
  })
  return `[out:json][timeout:25][maxsize:1048576];\n(\n  ${parts.join('\n  ')}\n);\nout center tags qt;`
}

function buildKeywordQuery(
  keyword: string,
  lat: number,
  lon: number,
  radiusM: number
): string {
  // Sanitize keyword for Overpass regex
  const safe = keyword.replace(/[^a-zA-Z0-9 &'-]/g, '').trim()
  if (!safe) return buildOverpassQuery(['amenity=restaurant'], lat, lon, radiusM)
  return `[out:json][timeout:25][maxsize:1048576];\n(\n  node["name"~"${safe}",i](around:${radiusM},${lat},${lon});\n  way["name"~"${safe}",i](around:${radiusM},${lat},${lon});\n  relation["name"~"${safe}",i](around:${radiusM},${lat},${lon});\n);\nout center tags qt;`
}

function haversineDistanceMiles(
  lat1: number, lon1: number,
  lat2: number, lon2: number
): number {
  const R = 3958.8
  const dLat = ((lat2 - lat1) * Math.PI) / 180
  const dLon = ((lon2 - lon1) * Math.PI) / 180
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) ** 2
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))
}

function osmElementToPartialLead(
  el: OsmElement,
  category: string,
  centerLat: number,
  centerLon: number,
  fallbackCity: string,
  fallbackState: string,
  searchZip: string,
  countryCode?: string
): Omit<Lead, 'leadScore' | 'status' | 'notes'> | null {
  const tags = el.tags ?? {}
  const name = tags.name
  if (!name) return null

  const elLat = el.type === 'node' ? el.lat : el.center?.lat
  const elLon = el.type === 'node' ? el.lon : el.center?.lon
  if (elLat == null || elLon == null) return null

  const houseNum = tags['addr:housenumber'] ?? ''
  const street = tags['addr:street'] ?? ''
  const address = [houseNum, street].filter(Boolean).join(' ')

  const phone = tags.phone ?? tags['contact:phone'] ?? ''
  const website = tags.website ?? tags['contact:website'] ?? ''

  return {
    id: `osm_${el.type}_${el.id}`,
    businessName: name,
    category,
    address,
    city: tags['addr:city'] ?? fallbackCity,
    state: tags['addr:state'] ?? fallbackState,
    zipCode: tags['addr:postcode'] ?? searchZip,
    // Country the search resolved to. Carried so a postal-code-only lookup later
    // (competitor analysis) does not read a non-US postcode as a US ZIP.
    countryCode: countryCode || undefined,
    phone: formatPhone(phone, countryCode),
    website,
    rating: null,
    reviewCount: null,
    latitude: elLat,
    longitude: elLon,
    distanceMiles: haversineDistanceMiles(centerLat, centerLon, elLat, elLon),
    createdAt: new Date().toISOString(),
  }
}

/**
 * POST one Overpass query, trying each endpoint in turn.
 *
 * Throws only when EVERY endpoint fails, so the caller can treat a throw as a
 * genuine outage rather than as "this area is empty". Each attempt gets its
 * own AbortController: a shared one stays aborted after the first timeout and
 * would fail every mirror instantly.
 */
async function fetchOverpass(query: string): Promise<OverpassResponse> {
  const failures: string[] = []

  for (const url of OVERPASS_URLS) {
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), OVERPASS_TIMEOUT_MS)
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
          'User-Agent': USER_AGENT,
        },
        body: `data=${encodeURIComponent(query)}`,
        signal: controller.signal,
      })
      if (!res.ok) {
        // 429 (rate limited) and 504 (query timed out server-side) are the two
        // common Overpass refusals; both are worth retrying on a mirror.
        failures.push(`${url} -> HTTP ${res.status}`)
        continue
      }
      return (await res.json()) as OverpassResponse
    } catch (err) {
      failures.push(`${url} -> ${err instanceof Error ? err.message : String(err)}`)
    } finally {
      clearTimeout(timer)
    }
  }

  throw new Error(`all Overpass endpoints failed: ${failures.join('; ')}`)
}

export async function searchLeadsOSM(params: SearchParams): Promise<SearchResult> {
  try {
    const loc = params.resolved ?? (await resolveSearchLocation(params))
    const { lat, lon, city: geoCity, state: geoState } = loc
    const radiusM = Math.round(
      params.radiusKm != null ? params.radiusKm * 1000 : params.radiusMiles * 1609.34
    )
    const radiusMilesEffective =
      params.radiusKm != null ? params.radiusKm * 0.621371 : params.radiusMiles

    let query: string
    if (params.category === 'Custom Keyword' && params.keyword) {
      query = buildKeywordQuery(params.keyword, lat, lon, radiusM)
    } else {
      const tags = OSM_CATEGORY_TAGS[params.category]
      if (!tags || tags.length === 0) {
        // No mapping for this category — return an honest empty result rather
        // than fabricated leads.
        console.warn(`[osmProvider] No OSM tags for category "${params.category}"; returning empty`)
        return { leads: [], total: 0, center: { lat, lon }, source: 'osm', locationLabel: loc.displayName }
      }
      query = buildOverpassQuery(tags, lat, lon, radiusM)
    }

    const overpassData = await fetchOverpass(query)
    const elements = overpassData.elements ?? []

    const partialLeads = elements
      .map((el) =>
        osmElementToPartialLead(el, params.category, lat, lon, geoCity, geoState, params.zipCode, loc.countryCode)
      )
      .filter((l): l is NonNullable<typeof l> => l !== null)

    // Deduplicate by name + address
    const seen = new Set<string>()
    const dedupedLeads = partialLeads.filter((l) => {
      const key = `${l.businessName.toLowerCase()}|${l.address.toLowerCase()}`
      if (seen.has(key)) return false
      seen.add(key)
      return true
    })

    let leads: Lead[] = dedupedLeads.map((l) => ({
      ...l,
      leadScore: calculateLeadScore(l, params),
      status: 'new' as const,
      notes: '',
    }))

    // Apply filters (skip minRating — OSM has no ratings)
    if (params.hasWebsite === true) {
      leads = leads.filter((l) => !!l.website)
    }
    if (params.hasPhone === true) {
      leads = leads.filter((l) => !!l.phone)
    }
    if (params.keyword && params.category !== 'Custom Keyword') {
      const kw = params.keyword.toLowerCase()
      leads = leads.filter(
        (l) =>
          l.businessName.toLowerCase().includes(kw) ||
          l.address.toLowerCase().includes(kw) ||
          l.category.toLowerCase().includes(kw)
      )
    }

    leads = leads.filter((l) => (l.distanceMiles ?? 0) <= radiusMilesEffective)

    leads.sort((a, b) => b.leadScore - a.leadScore)

    // No real businesses found — return an honest empty result. We never
    // fabricate leads to fill a sparse area.
    if (leads.length === 0) {
      return { leads: [], total: 0, center: { lat, lon }, source: 'osm', locationLabel: loc.displayName }
    }

    return { leads, total: leads.length, center: { lat, lon }, source: 'osm', locationLabel: loc.displayName }
  } catch (err) {
    // We still never fabricate leads — but an empty list alone was a LIE by
    // omission: it read as "this area has no such businesses" when the truth
    // was "we could not reach the data". `degraded` keeps the distinction, and
    // combinedProvider propagates it to the API and the UI.
    console.error('[osmProvider] Overpass error; reporting degraded (no fabricated data):', err)
    return {
      leads: [],
      total: 0,
      source: 'osm',
      degraded: true,
      providerErrors: ['osm'],
    }
  }
}
