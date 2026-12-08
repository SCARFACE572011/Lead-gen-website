import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { promisify } from 'node:util'
import { gunzip } from 'node:zlib'
import type { Lead, SearchParams, SearchResult } from '@/types/lead'
import type { CompetitorInput, CompetitorComparison } from '@/lib/competitorAnalysis'
import type { LocationParams } from '../geocode'
import { calculateLeadScore } from '@/lib/scoring'
import { sanitizeLead, type LeadSnapshot } from '@/lib/auditReport'
import { compareDirectoryOutreachPriority } from '@/lib/outreachOpportunity'
import { normalizeSearchWords as words, tradeCategoryForTerm } from '@/lib/tradeSearch'
import {
  getOverturePilotLocation,
  OVERTURE_EXACT_ZIP_COVERAGE,
  OVERTURE_LICENSES,
  OVERTURE_LIMITED_SOURCE,
  OVERTURE_PILOT_MARKETS,
  OVERTURE_SOURCE,
  type OvertureMarketId,
  type OverturePilotLocation,
} from '@/lib/providers/overturePilotCoverage'

type Bounds = [west: number, south: number, east: number, north: number]

interface Place {
  id: string
  name: string
  basicCategory: string
  categories: string[]
  address: string
  city: string
  state: string
  zipCode: string
  phone: string
  websites: string[]
  lat: number
  lon: number
  confidence: number
  countryCode?: string
  sources: { dataset: string; license: string }[]
}

interface Dataset {
  version: 1
  release: string
  markets: Partial<Record<OvertureMarketId, { bounds: Bounds; records: Place[] }>>
}

interface Catalog extends Dataset {
  zipLocations: Map<string, OverturePilotLocation>
}

const unzip = promisify(gunzip)
const catalogMarketIds = Object.keys(OVERTURE_PILOT_MARKETS) as OvertureMarketId[]
let dataset: Promise<Catalog> | undefined

function isValidMarket(market: Dataset['markets'][OvertureMarketId] | undefined): boolean {
  if (!market || !Array.isArray(market.bounds) || market.bounds.length !== 4 ||
      !market.bounds.every(Number.isFinite) || !Array.isArray(market.records) || market.records.length === 0) return false
  const [west, south, east, north] = market.bounds
  return west < east && south < north && west >= -180 && east <= 180 && south >= -90 && north <= 90
}

function readPilotDataset(): Promise<Catalog> {
  dataset ??= readFile(join(process.cwd(), 'data', 'overture-pilot.json.gz'))
    .then((data) => unzip(data, { maxOutputLength: 64 * 1024 * 1024 }))
    .then((raw) => {
      const parsed: Dataset = JSON.parse(raw.toString('utf8'))
      if (parsed?.version !== 1 || typeof parsed.release !== 'string' || !/^\d{4}-\d{2}-\d{2}\.\d+$/.test(parsed.release) ||
          !isValidMarket(parsed.markets?.doylestown) || !isValidMarket(parsed.markets?.['los-angeles']) ||
          catalogMarketIds.some((id) => Object.hasOwn(parsed.markets, id) && !isValidMarket(parsed.markets[id]))) {
        throw new Error('Invalid Overture pilot dataset')
      }
      return { ...parsed, zipLocations: indexZipLocations(parsed.markets) }
    })
    .catch((error) => {
      dataset = undefined
      throw error
    })
  return dataset
}

// Values match Overture Places v2 taxonomy IDs (primary, hierarchy or alternate).
const categoryIds: Record<string, string[]> = {
  Restaurants: ['restaurant', 'casual_eatery'],
  Dentists: ['dental_clinic', 'general_dentistry'],
  'Law Firms': ['attorney_or_law_firm'],
  Contractors: ['contractor'],
  'Auto Shops': ['automotive_service', 'automobile_repair'],
  'Real Estate Agents': ['real_estate_agent'],
  'Medical Clinics': ['primary_care_or_general_clinic', 'specialized_medical_facility', 'pediatric_clinic', 'public_health_clinic'],
  'Gyms & Fitness': ['gym', 'fitness_center'],
  'Hair & Beauty Salons': ['hair_salon', 'beauty_salon', 'hair_stylist', 'nail_salon'],
  Manufacturers: ['manufacturer'],
  Distributors: ['supplier_or_distributor', 'distribution_service', 'wholesaler'],
  Plumbers: ['plumbing'],
  Electricians: ['electrician'],
  Landscaping: ['landscaping', 'landscape_service', 'landscaper'],
  'HVAC Services': ['heating_and_air_conditioning', 'hvac_service'],
  'Cleaning Services': ['cleaning_service', 'home_cleaning'],
  Photographers: ['photography_service'],
  Catering: ['catering', 'caterer'],
  'Pet Services': ['pet_service', 'pet_groomer', 'pet_training', 'pet_boarding', 'pet_sitting'],
  Roofing: ['roofing', 'roofing_contractor'],
  'Moving Companies': ['moving_service', 'moving_company'],
  'Insurance Agents': ['insurance_agency'],
  Accountants: ['accountant'],
  Chiropractors: ['chiropractor', 'chiropractic'],
  'IT Services': ['it_service', 'computer_service', 'it_service_and_computer_repair'],
  'Financial Advisors': ['financial_advisor', 'financial_planner', 'financial_advising'],
  'Mortgage Brokers': ['mortgage_broker'],
  'Property Management': ['property_management'],
  'Tutoring Centers': ['tutoring_service', 'private_tutor'],
  'Childcare & Daycares': ['childcare', 'child_care_and_day_care'],
  'Yoga Studios': ['yoga_studio', 'yoga'],
  'Therapy & Counseling': ['behavioral_or_mental_health_clinic', 'counseling_and_mental_health'],
  Veterinarians: ['veterinarian', 'veterinary_service'],
  Optometrists: ['optometrist', 'vision_or_eye_care_clinic'],
  Pharmacies: ['pharmacy', 'pharmacy_and_drug_store'],
  'Event Planners': ['event_planning', 'event_planner', 'party_and_event_planning'],
  'Printing Services': ['printing_service'],
  'Security Companies': ['security_service', 'security_company'],
  'Pest Control': ['pest_control', 'pest_control_service'],
  'Pool Services': ['pool_cleaning_and_maintenance', 'pool_service', 'pool_cleaning', 'pool_and_hot_tub_service'],
  'Solar Installers': ['solar_installation', 'solar_service'],
  'Marketing Agencies': ['marketing_agency', 'marketing_service'],
}

const publicInfrastructure = new Set([
  'bridge', 'monument', 'public_fountain', 'public_plaza', 'public_restroom', 'train_station',
])

// These primary categories can also be attached to private businesses and
// nonprofits. Require a corroborating identity signal before excluding them.
const publicOfficeNames: Record<string, RegExp> = {
  courthouse: /\b(?:courthouse|court house|district courts?|superior court|family court|criminal justice center|immigration court)\b/,
  government_department: /\b(?:health department|department of mental health|department of real estate|dmv office)\b/,
  government_office: /^(?:honorable|state of|county of|department of)\b|\b(?:municipal building|town hall|tax collector|city council|probation office|social security office)\b/,
  police_station: /\b(?:police department|police station|sheriffs? department|sheriff s department|highway patrol|marshals service|secret service|hall of justice|lapd headquarters)\b/,
  fire_station: /^(?:station \d+|lafd)\b|\b(?:fire department|fire station|fire company|fire co)\b/,
  embassy: /^(?:embassy of|consulate|consulado|consulat)\b|\bconsulate (?:in|of)\b/,
  jail_or_prison: /\b(?:jail|detention center|correctional facility|community correction center|state prison)\b/,
  military_site: /\b(?:army career center|military base|corps reserve center)\b/,
}

function isPublicCivicListing(place: Place): boolean {
  if (publicInfrastructure.has(place.basicCategory)) return true
  if (place.websites.some((url) =>
    /^(?:https?:\/\/)?[a-z0-9.-]+\.(?:gov|mil|(?:gov|gouv|gob|govt)\.[a-z]{2})(?::\d+)?(?=[/?#]|$)/i.test(url.trim())
  )) return true
  const name = words(place.name)
  // These named agencies occur under commercial or general categories in
  // the catalog. Match their agency names without rejecting related firms.
  if (/^(?:united states postal service|ladot transit customer service center)$/.test(name) ||
      /^(?:[a-z]+ )+county (?:district attorney|public defender|grand jury|criminal appeals)(?: s)?(?: office)?$/.test(name)) return true
  if (place.basicCategory === 'public_transit_facility_or_service') return /\bbus stop\b/.test(name)
  return Object.hasOwn(publicOfficeNames, place.basicCategory) && publicOfficeNames[place.basicCategory].test(name)
}

const radians = (degrees: number) => degrees * Math.PI / 180
const EARTH_RADIUS_MILES = 3958.76

function distanceMiles(lat: number, lon: number, otherLat: number, otherLon: number) {
  const quantity = Math.sin(radians(otherLat - lat) / 2) ** 2 +
    Math.cos(radians(lat)) * Math.cos(radians(otherLat)) * Math.sin(radians(otherLon - lon) / 2) ** 2
  return 2 * EARTH_RADIUS_MILES * Math.asin(Math.sqrt(Math.min(1, quantity)))
}

function circleWithinBounds(bounds: Bounds, lat: number, lon: number, radius: number) {
  const [west, south, east, north] = bounds
  const latDelta = (radius / EARTH_RADIUS_MILES) * 180 / Math.PI
  const lonDelta = (Math.asin(Math.sin(radius / EARTH_RADIUS_MILES) / Math.cos(radians(lat)))) * 180 / Math.PI
  return lat - latDelta >= south && lat + latDelta <= north && lon - lonDelta >= west && lon + lonDelta <= east
}

function pointWithinBounds([west, south, east, north]: Bounds, lat: number, lon: number) {
  return lat >= south && lat <= north && lon >= west && lon <= east
}

function listingKey(name: string, address: string, zipCode: string, fallback: string) {
  return address ? `${words(name)}|${words(address)}|${words(zipCode)}` : fallback
}

function listingAddress(address: string) {
  const [street, repeat, ...remaining] = address.split(',').map((part) => part.trim())
  if (!repeat || !/^\d/.test(street) || words(street) !== words(repeat)) return address
  return [street, ...remaining].join(', ')
}

function zipPrefix(value: string): string | undefined {
  return /^([0-9]{5})(?:-[0-9]{4})?$/.exec(value.trim())?.[1]
}

function median(samples: number[]): number {
  samples.sort((a, b) => a - b)
  return (samples[Math.floor((samples.length - 1) / 2)] + samples[Math.floor(samples.length / 2)]) / 2
}

function indexZipLocations(markets: Dataset['markets']): Catalog['zipLocations'] {
  const zipLocations: Catalog['zipLocations'] = new Map()
  const sampleCounts = new Map<string, number>()
  for (const marketId of catalogMarketIds) {
    const market = markets[marketId]
    if (!market) continue
    const anchor = OVERTURE_PILOT_MARKETS[marketId]
    const byZip = new Map<string, Map<string, Place>>()
    for (const place of market.records) {
      const zip = zipPrefix(place.zipCode)
      if (!zip || !pointWithinBounds(market.bounds, place.lat, place.lon)) continue
      const key = listingKey(place.name, place.address, zip, place.id)
      const places = byZip.get(zip) ?? new Map<string, Place>()
      const existing = places.get(key)
      if (!existing || place.confidence > existing.confidence) places.set(key, place)
      byZip.set(zip, places)
    }

    for (const [zip, entries] of byZip) {
      // Use multiple distinct listings to avoid deriving a center from a
      // single bad postal code. With overlapping extracts prefer the sample
      // with more evidence for that ZIP.
      if (entries.size < 3 || entries.size <= (sampleCounts.get(zip) ?? 0)) continue
      const places = Array.from(entries.values())
      const cityCounts = new Map<string, number>()
      for (const place of places) {
        const city = place.city.trim()
        if (city) cityCounts.set(city, (cityCounts.get(city) ?? 0) + 1)
      }
      const city = Array.from(cityCounts).sort(([a, aCount], [b, bCount]) => bCount - aCount || a.localeCompare(b))[0]?.[0] ?? anchor.city
      zipLocations.set(zip, {
        lat: median(places.map(({ lat }) => lat)),
        lon: median(places.map(({ lon }) => lon)),
        city,
        state: anchor.state,
        stateAbbr: anchor.stateAbbr,
        areaCode: '',
        countryCode: 'US',
        displayName: `${city}, ${anchor.stateAbbr} (${zip})`,
        isUS: true,
        marketId,
      })
      sampleCounts.set(zip, entries.size)
    }
  }
  return zipLocations
}

export async function resolveOvertureSearchLocation(params: LocationParams): Promise<OverturePilotLocation | null> {
  const anchor = getOverturePilotLocation(params)
  const country = params.countryCode?.trim().toUpperCase()
  if (country && country !== 'US') return null
  const zip = zipPrefix(params.location?.trim() || params.zipCode?.trim() || '')
  if (!anchor && !zip) return null
  // Verify the archive even when an anchor already supplies coordinates. A
  // known ZIP with an unreadable catalog is an outage before any reservation.
  const { markets, zipLocations } = await readPilotDataset()
  if (anchor && markets[anchor.marketId]) return anchor
  return zip ? zipLocations.get(zip) ?? null : null
}

export async function listOvertureSearchCoverage(): Promise<{ release: string; markets: { label: string; zipCodes: string[] }[] }> {
  const { release, markets, zipLocations } = await readPilotDataset()
  return {
    release,
    markets: Object.values(OVERTURE_PILOT_MARKETS).filter(({ id }) => markets[id]).map(({ id, zip, city }) => ({
      label: `${city} area`,
      zipCodes: [...new Set([
        zip,
        ...Array.from(zipLocations).filter(([, location]) => location.marketId === id).map(([observedZip]) => observedZip),
      ])].sort(),
    })),
  }
}

function categoryTitle(category: string) {
  return category ? category.replaceAll('_', ' ').replace(/^./, c => c.toUpperCase()) : 'Local business'
}

const socialDomains = {
  'facebook.com': 'facebookUrl',
  'instagram.com': 'instagramUrl',
  'linkedin.com': 'linkedinUrl',
} as const

type SocialField = (typeof socialDomains)[keyof typeof socialDomains]
type OvertureLeadSnapshot = LeadSnapshot & Pick<Lead, SocialField>

function isDomain(host: string, domain: string): boolean {
  return host === domain || host.endsWith(`.${domain}`)
}

const FACEBOOK_NON_PROFILE = /^(?:about|ads|business|checkpoint|developers|dialog|events|feed|gaming|groups|help|home|legal|login|marketplace|pages|people|plugins|policy|privacy|public|reel|reels|search|settings|share|sharer|stories|terms|videos|watch)$/i
const INSTAGRAM_NON_PROFILE = /^(?:about|accounts|api|developer|direct|explore|graphql|legal|p|privacy|reel|reels|share|stories|terms|web)$/i

function catalogProfile(field: SocialField, url: URL, input: string): string {
  const path = url.pathname.replace(/\/$/, '')
  if (field === 'facebookUrl') {
    if (!/^(?:(?:www|m|mobile|touch|web)\.)?facebook\.com$/.test(url.hostname)) return ''
    if (path === '/profile.php') {
      try {
        // Preserve only the numeric profile ID. The website sanitizer has
        // stripped the original query, including tracking parameters.
        const source = new URL(/^https?:\/\//i.test(input.trim()) ? input.trim() : `https://${input.trim()}`)
        const id = source.searchParams.get('id')
        if (id && /^\d{1,25}$/.test(id)) {
          url.searchParams.set('id', id)
          return url.href
        }
      } catch { /* Ignore unusable catalog URLs. */ }
      return ''
    }
    const vanityName = path.slice(1)
    return (/^\/[a-z0-9_.-]+$/i.test(path) && !/\.php$/i.test(path) && !FACEBOOK_NON_PROFILE.test(vanityName)) ||
      /^\/(?:people\/[^/]+\/\d+|p\/[a-z0-9_.-]+-\d+)$/i.test(path)
      ? url.href : ''
  }
  if (field === 'instagramUrl') {
    return /^(?:www\.)?instagram\.com$/.test(url.hostname) &&
      /^\/[a-z0-9_.]{1,30}$/i.test(path) && !INSTAGRAM_NON_PROFILE.test(path.slice(1)) ? url.href : ''
  }
  return /^(?:(?:www|[a-z]{2})\.)?linkedin\.com$/.test(url.hostname) &&
    /^\/(?:company|in|school|showcase)\/[a-z0-9_%.-]+$/i.test(path) ? url.href : ''
}

function snapshot(place: Place, release: string): OvertureLeadSnapshot | null {
  const fields = {
    businessName: place.name,
    category: categoryTitle(place.basicCategory),
    address: listingAddress(place.address),
    city: place.city,
    state: place.state,
    zipCode: place.zipCode,
    phone: place.phone,
  }
  const business = sanitizeLead(fields)
  if (!business) return null
  const profileLinks: Pick<Lead, SocialField> = {}
  for (const website of place.websites) {
    const normalized = sanitizeLead({ ...fields, website })?.website
    if (!normalized) continue
    const url = new URL(normalized)
    const platform = Object.entries(socialDomains).find(([domain]) => isDomain(url.hostname, domain))
    if (platform) {
      const [, field] = platform
      const profile = catalogProfile(field, url, website)
      if (profile && !profileLinks[field]) profileLinks[field] = profile
    } else if (!business.website && !isDomain(url.hostname, 'yelp.com')) {
      business.website = normalized
    }
  }
  return {
    ...business,
    ...profileLinks,
    listingSource: OVERTURE_SOURCE,
    sourceRelease: release,
    sourceDatasets: place.sources,
    sourceLicenses: OVERTURE_LICENSES,
    websiteStatus: business.website ? 'listed' : 'unknown',
  }
}

function categoryTags(category: string): string[] | undefined {
  if (!category || category === 'Custom Keyword') return undefined
  return Object.hasOwn(categoryIds, category) ? categoryIds[category] : [words(category).replaceAll(' ', '_')]
}

function matchesRefinements(lead: LeadSnapshot, params: SearchParams) {
  if (params.websiteUnlisted === true && lead.websiteStatus !== 'unknown') return false
  if (params.noWebsite === true && (lead.website || lead.websiteStatus === 'unknown')) return false
  if (params.hasWebsite === true && !lead.website) return false
  if (params.hasPhone === true && !lead.phone) return false
  if (params.minRating != null && params.minRating > 0 && (lead.rating == null || lead.rating < params.minRating)) return false
  if (params.minReviews != null && params.minReviews > 0 && (lead.reviewCount == null || lead.reviewCount < params.minReviews)) return false
  return true
}

export async function searchLeadsOverturePilot(params: SearchParams): Promise<SearchResult> {
  const location = await resolveOvertureSearchLocation(params)
  if (!location) return { leads: [], total: 0, source: OVERTURE_SOURCE, coverage: 'outside' }

  const { lat, lon, marketId } = location
  const { release, markets } = await readPilotDataset()
  const { records, bounds } = markets[marketId]!
  const radius = requestedRadiusMiles(params)
  const exactZip = params.exactZip === true ? zipPrefix(params.location?.trim() || params.zipCode) : undefined
  const covered = Boolean(exactZip) || circleWithinBounds(bounds, lat, lon, radius)
  return searchCatalogRecords(params, location, records, {
    release, radius, exactZip, covered, restrictExactZipRadius: false,
    coverageNote: exactZip ? OVERTURE_EXACT_ZIP_COVERAGE : undefined,
  })
}

function requestedRadiusMiles(params: SearchParams) {
  const radius = params.radiusKm != null ? params.radiusKm * 0.621371 : params.radiusMiles
  return Number.isFinite(radius) && radius > 0 ? radius : 25
}

const WORLD_RADIUS_KM = 10

/** Prefer the downloaded market index, then read licensed global records near a resolved location. */
export async function searchLeadsOverture(params: SearchParams): Promise<SearchResult> {
  const local = await searchLeadsOverturePilot(params)
  if (local.coverage !== 'outside') return local

  const { resolveSearchLocation, LocationNotFoundError } = await import('@/lib/geocode')
  let location: import('@/lib/geocode').ResolvedLocation
  try {
    location = params.resolved ?? await resolveSearchLocation(params)
  } catch (error) {
    if (error instanceof LocationNotFoundError) return local
    throw error
  }

  const { lat, lon } = location
  const { release } = await readPilotDataset()
  const requested = requestedRadiusMiles(params)
  const radius = Math.min(requested, WORLD_RADIUS_KM * 0.621371)
  const latitudeDelta = radius * 1.609344 / 110.5
  const longitudeDelta = latitudeDelta / Math.max(0.01, Math.cos(radians(lat)))
  const west = lon - longitudeDelta
  const east = lon + longitudeDelta
  const bounds: Bounds = [Math.max(-180, west), Math.max(-90, lat - latitudeDelta), Math.min(180, east), Math.min(90, lat + latitudeDelta)]
  const { loadOvertureArea, resolveLatestOvertureRelease } = await import('@/lib/providers/overtureWorldSource')
  let worldRelease = await resolveLatestOvertureRelease().catch(() => release)
  const { records, partial } = await loadOvertureArea(bounds, worldRelease).catch((error) => {
    if (worldRelease === release) throw error
    worldRelease = release
    return loadOvertureArea(bounds, worldRelease)
  })
  const exactZip = params.exactZip && location.isUS ? zipPrefix(params.zipCode || params.location || '') : undefined
  const clipped = west < -180 || east > 180 || requested > radius
  const distance = Math.round(radius * 1.609344 * 10) / 10
  const baseNote = exactZip
    ? `Exact ZIP matches within ${distance} km of the postal center. Listings without a recorded ZIP may be absent.`
    : `Listings within ${distance} km of the ${location.approximate ? 'postal district' : 'resolved location'} center.`
  const coverageNote = partial ? `${baseNote} The source returned only part of this area.` : baseNote
  const result = searchCatalogRecords(params, location, records, {
    release: worldRelease, radius, exactZip, covered: !clipped && !partial, restrictExactZipRadius: true, coverageNote,
  })
  // A partial batch may still have useful matches. If the available batch is
  // empty after filtering, its missing areas prevent a definitive zero.
  return partial && result.total === 0
    ? { ...result, degraded: true, providerErrors: ['overture_places_world'] }
    : result
}

function orderOutreachCandidates(matches: Lead[]): Lead[] {
  const research: Lead[] = []
  const listed: Lead[] = []
  for (const lead of matches) (lead.website ? listed : research).push(lead)
  research.sort(compareDirectoryOutreachPriority)
  listed.sort(compareDirectoryOutreachPriority)

  // Use a fixed sequence over the full pool so every slice is stable. Keep
  // listed websites available for checks alongside directory research leads.
  const ordered: Lead[] = []
  let researchIndex = 0
  let listedIndex = 0
  while (researchIndex < research.length && listedIndex < listed.length) {
    ordered.push(research[researchIndex], ...listed.slice(listedIndex, listedIndex + 2))
    researchIndex++
    listedIndex += 2
  }
  return [...ordered, ...research.slice(researchIndex), ...listed.slice(listedIndex)]
}

function searchCatalogRecords(
  params: SearchParams,
  location: import('@/lib/geocode').ResolvedLocation,
  records: Place[],
  options: { release: string; radius: number; exactZip?: string; covered: boolean; restrictExactZipRadius: boolean; coverageNote?: string },
): SearchResult {
  const { lat, lon, displayName } = location
  const { release, radius, exactZip, covered, restrictExactZipRadius, coverageNote } = options
  const category = params.category?.trim() ?? ''
  const tags = categoryTags(category)
  const keyword = words(params.keyword ?? '')
  const keywordTrade = tradeCategoryForTerm(keyword)
  const keywordTags = keywordTrade ? categoryTags(keywordTrade) : undefined
  const candidates = category === 'Custom Keyword' && !keyword ? [] : records
  const discovery = !category && !keyword
  const found: Lead[] = []

  for (const place of candidates) {
    if (place.countryCode && location.countryCode && place.countryCode !== location.countryCode) continue
    if (tags && !place.categories.some((tag) => tags.includes(tag))) continue
    if (exactZip && zipPrefix(place.zipCode) !== exactZip) continue
    const distance = distanceMiles(lat, lon, place.lat, place.lon)
    if ((!exactZip || restrictExactZipRadius) && distance > radius) continue
    if (discovery && isPublicCivicListing(place)) continue
    const tradeMatch = keywordTags && place.categories.some((tag) => keywordTags.includes(tag))
    if (keyword && !tradeMatch && !words([place.name, place.address, ...place.categories, tags ? category : ''].join(' ')).includes(keyword)) continue
    const leadSnapshot = snapshot(place, release)
    if (!leadSnapshot || !matchesRefinements(leadSnapshot, params)) continue
    const lead: Lead = {
      ...leadSnapshot,
      id: `overture_${place.id}`,
      listingSource: OVERTURE_SOURCE,
      websiteStatus: leadSnapshot.website ? 'listed' : 'unknown',
      category: tags ? category : tradeMatch && keywordTrade ? keywordTrade : leadSnapshot.category,
      countryCode: place.countryCode || (restrictExactZipRadius ? undefined : 'US'),
      latitude: place.lat,
      longitude: place.lon,
      distanceMiles: Math.round(distance * 100) / 100,
      leadScore: 0,
      status: 'new',
      notes: '',
      businessHours: undefined,
    }
    lead.leadScore = calculateLeadScore(lead, params)
    found.push(lead)
  }

  found.sort((a, b) => b.leadScore - a.leadScore || (a.distanceMiles ?? 0) - (b.distanceMiles ?? 0) || a.id.localeCompare(b.id))
  const seen = new Set<string>()
  const matches = found.filter((lead) => {
    const key = listingKey(lead.businessName, lead.address, zipPrefix(lead.zipCode) ?? lead.zipCode, lead.id)
    if (seen.has(key)) return false
    seen.add(key)
    return true
  })
  const { offset: requestedOffset = 0, pageSize: requestedPageSize } = params
  const offset = Number.isSafeInteger(requestedOffset) && requestedOffset >= 0 ? requestedOffset : 0
  const pageSize = requestedPageSize != null && Number.isSafeInteger(requestedPageSize) && requestedPageSize > 0
    ? Math.min(requestedPageSize, 100) : 300
  const nextOffset = offset + pageSize
  const ordered = params.outreachOrder === true ? orderOutreachCandidates(matches) : matches
  return {
    leads: ordered.slice(offset, nextOffset),
    total: matches.length,
    websiteListedCount: matches.filter((lead) => Boolean(lead.website)).length,
    nextOffset: nextOffset < matches.length ? nextOffset : undefined,
    source: covered ? OVERTURE_SOURCE : OVERTURE_LIMITED_SOURCE,
    coverage: covered ? 'covered' : 'limited',
    coverageNote,
    center: { lat, lon },
    locationLabel: displayName,
  }
}

export async function findOvertureBusiness(name: string, location: string): Promise<LeadSnapshot | null> {
  const placeLocation = await resolveOvertureSearchLocation({ location })
  if (!placeLocation) return null
  const { release, markets } = await readPilotDataset()
  const query = words(name)
  if (!query) return null
  const zip = zipPrefix(location)
  const exactName = markets[placeLocation.marketId]!.records.filter((place) => words(place.name) === query)
  const matches = zip ? exactName.filter((place) => zipPrefix(place.zipCode) === zip) : exactName
  // Never score an arbitrary outlet when a chain has more than one address in the pilot market.
  const byAddress = new Map<string, Place>()
  for (const place of matches) {
    const key = listingKey(place.name, place.address, place.zipCode, `${place.lat},${place.lon}`)
    const existing = byAddress.get(key)
    if (!existing || place.confidence > existing.confidence) byAddress.set(key, place)
  }
  if (byAddress.size !== 1) return null
  const [place] = byAddress.values()
  return snapshot(place, release)
}

export async function findOvertureCompetitors(input: CompetitorInput): Promise<CompetitorComparison | null> {
  if (input.countryCode && input.countryCode.toUpperCase() !== 'US') return null
  const fallback = input.latitude == null || input.longitude == null ? await resolveOvertureSearchLocation(input) : null
  const lat = input.latitude ?? fallback?.lat
  const lon = input.longitude ?? fallback?.lon
  if (lat == null || lon == null) return null

  const { markets, release } = await readPilotDataset()
  const market = Object.values(markets).find((market) => market && pointWithinBounds(market.bounds, lat, lon))
  if (!market) return null

  const current = words(input.businessName)
  const tags = categoryTags(input.category)
  const candidates = input.category === 'Custom Keyword' ? [] : market.records
  const seen = new Set<string>()
  const competitors = candidates
    .filter((place) => words(place.name) !== current && (!tags || place.categories.some((tag) => tags.includes(tag))))
    .map((place) => ({ place, distance: distanceMiles(lat, lon, place.lat, place.lon) }))
    .filter(({ distance }) => distance <= 5)
    .sort((a, b) => a.distance - b.distance || a.place.id.localeCompare(b.place.id))
    .filter(({ place }) => {
      const key = listingKey(place.name, place.address, place.zipCode, place.id)
      if (seen.has(key)) return false
      seen.add(key)
      return true
    })
    .slice(0, 5)
    .flatMap(({ place, distance }) => {
      const lead = snapshot(place, release)
      return lead ? [{
        name: lead.businessName,
        address: lead.address,
        rating: null,
        reviewCount: null,
        hasWebsite: Boolean(lead.website),
        websiteStatus: lead.website ? 'listed' as const : 'unknown' as const,
        https: lead.website.startsWith('https:'),
        hasPhone: Boolean(lead.phone),
        distanceMiles: Math.round(distance * 10) / 10,
      }] : []
    })

  return {
    competitors,
    insights: ['This comparison covers listings within the pilot boundary. Ratings and reviews are unavailable.'],
    source: OVERTURE_SOURCE,
    sourceLicenses: OVERTURE_LICENSES,
  }
}
