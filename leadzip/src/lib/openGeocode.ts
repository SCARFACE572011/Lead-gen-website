import { unzipSync } from 'fflate'
import { COUNTRIES, countryName } from '@/lib/countries'
import { stateNameToAbbr, type ResolvedLocation } from '@/lib/geocode'

const GEONAMES = 'https://download.geonames.org/export'
const WORLD_CITIES = 'https://raw.githubusercontent.com/nvkelso/natural-earth-vector/v5.1.2/geojson/ne_10m_populated_places_simple.geojson'
const US_TOWNS_ARCHIVE = 'https://www2.census.gov/geo/docs/maps-data/data/gazetteer/2026_Gazetteer/2026_Gaz_place_national.zip'
const US_STATE_CODES = new Set([
  'AK', 'AL', 'AR', 'AZ', 'CA', 'CO', 'CT', 'DC', 'DE', 'FL', 'GA', 'HI', 'IA', 'ID', 'IL', 'IN', 'KS',
  'KY', 'LA', 'MA', 'MD', 'ME', 'MI', 'MN', 'MO', 'MS', 'MT', 'NC', 'ND', 'NE', 'NH', 'NJ', 'NM', 'NV',
  'NY', 'OH', 'OK', 'OR', 'PA', 'RI', 'SC', 'SD', 'TN', 'TX', 'UT', 'VA', 'VT', 'WA', 'WI', 'WV', 'WY',
])
const MAX_ZIP_BYTES = 12 * 1024 * 1024
const MAX_TEXT_BYTES = 40 * 1024 * 1024
const CACHE_MS = 12 * 60 * 60 * 1_000

interface Place {
  lat: number
  lon: number
  city: string
  region: string
  regionCode: string
  country: string
}

interface PostalPlace extends Place {
  postalCode: string
  accuracy: number
}

interface City extends Place {
  names: string[]
  population: number
}

function normalized(value: string) {
  return value.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().trim().replace(/\s+/g, ' ')
}

function postalKey(value: string) {
  return normalized(value).replace(/[\s-]+/g, '')
}

function hasCoordinates(lat: number, lon: number) {
  return Number.isFinite(lat) && Number.isFinite(lon) && Math.abs(lat) <= 90 && Math.abs(lon) <= 180
}

async function readOpenFile(url: string) {
  const res = await fetch(url, { signal: AbortSignal.timeout(6_000), redirect: 'error' })
  if (res.status === 404) return null
  if (!res.ok || !res.body) throw new Error(`Open location data HTTP ${res.status}`)
  const reader = res.body.getReader()
  const chunks: Uint8Array[] = []
  let length = 0
  try {
    for (;;) {
      const { value, done } = await reader.read()
      if (done) break
      length += value.byteLength
      if (length > MAX_ZIP_BYTES) throw new Error('Open location data exceeds the download limit')
      chunks.push(value)
    }
  } finally {
    await reader.cancel().catch(() => {})
  }
  return Buffer.concat(chunks, length)
}

async function readArchive(url: string, member: string) {
  const bytes = await readOpenFile(url)
  if (!bytes) return ''
  const files = unzipSync(bytes, { filter: (file) => file.name === member && file.originalSize <= MAX_TEXT_BYTES })
  if (!files[member]?.length) throw new Error('Location archive has no usable data')
  return new TextDecoder().decode(files[member])
}

const postals = new Map<string, { expires: number; result: Promise<Map<string, PostalPlace>> }>()

function readPostals(countryCode: string) {
  const current = postals.get(countryCode)
  if (current && current.expires > Date.now()) return current.result
  postals.delete(countryCode)
  if (postals.size >= 8) {
    const oldest = postals.keys().next().value
    if (oldest) postals.delete(oldest)
  }

  const result = readArchive(`${GEONAMES}/zip/${countryCode}.zip`, `${countryCode}.txt`).then((contents) => {
    const index = new Map<string, PostalPlace>()
    for (const line of contents.split('\n')) {
      const [country, postalCode, city, region, regionCode, , , , , y, x, quality] = line.split('\t')
      const lat = parseFloat(y)
      const lon = parseFloat(x)
      if (country !== countryCode || !postalCode || !city || !hasCoordinates(lat, lon)) continue
      const key = postalKey(postalCode)
      const accuracy = Number(quality) || 0
      if ((index.get(key)?.accuracy ?? -1) < accuracy) {
        index.set(key, { lat, lon, city, region, regionCode, country, postalCode, accuracy })
      }
    }
    return index
  }).catch((error) => {
    if (postals.get(countryCode)?.result === result) postals.delete(countryCode)
    throw error
  })
  postals.set(countryCode, { expires: Date.now() + CACHE_MS, result })
  return result
}

let cities: { expires: number; result: Promise<City[]> } | undefined
function readCities() {
  if (cities && cities.expires > Date.now()) return cities.result
  const result = readOpenFile(WORLD_CITIES).then((bytes) => {
    if (!bytes) throw new Error('Natural Earth city catalog unavailable')
    const document = JSON.parse(bytes.toString('utf8')) as { features?: { properties?: Record<string, unknown> }[] }
    if (!Array.isArray(document.features) || !document.features.length) throw new Error('Malformed Natural Earth city catalog')
    return document.features.flatMap(({ properties: item }) => {
      if (!item || typeof item.name !== 'string' || typeof item.iso_a2 !== 'string' ||
        typeof item.latitude !== 'number' || typeof item.longitude !== 'number' ||
        !/^[A-Z]{2}$/.test(item.iso_a2) || !hasCoordinates(item.latitude, item.longitude)) return []
      const names = [item.name, item.nameascii, item.namealt, item.namepar]
        .filter((name): name is string => typeof name === 'string').map(normalized)
      const region = typeof item.adm1name === 'string' ? item.adm1name : ''
      return [{ lat: item.latitude, lon: item.longitude, city: item.name, names,
        country: item.iso_a2, region, regionCode: '', population: Number(item.pop_max) || 0 }]
    })
  }).catch((error) => {
    if (cities?.result === result) cities = undefined
    throw error
  })
  cities = { expires: Date.now() + CACHE_MS, result }
  return result
}

let usTowns: { expires: number; result: Promise<Map<string, Place[]>> } | undefined
function readUsTowns() {
  if (usTowns && usTowns.expires > Date.now()) return usTowns.result
  const result = readArchive(US_TOWNS_ARCHIVE, '2026_Gaz_place_national.txt').then((contents) => {
    const byName = new Map<string, Place[]>()
    for (const line of contents.split('\n')) {
      const [state, , , , legalName, , , , , , , latitude, longitude] = line.split('|')
      const lat = parseFloat(latitude)
      const lon = parseFloat(longitude)
      if (!US_STATE_CODES.has(state) || !legalName || !hasCoordinates(lat, lon)) continue
      const city = legalName.trim().replace(/\s+(?:city and borough|city|town|village|borough|municipality|CDP)$/i, '')
      const key = normalized(city)
      const matches = byName.get(key) ?? []
      matches.push({ city, lat, lon, region: state, regionCode: state, country: 'US' })
      byName.set(key, matches)
    }
    if (!byName.size) throw new Error('Census town catalog unavailable')
    return byName
  }).catch((error) => {
    if (usTowns?.result === result) usTowns = undefined
    throw error
  })
  usTowns = { expires: Date.now() + CACHE_MS, result }
  return result
}

function lookupUsState(value: string) {
  const name = normalized(value).replace(/\b[a-z]/g, (letter) => letter.toUpperCase()).replace(' Of ', ' of ')
  const state = stateNameToAbbr(name)
  return US_STATE_CODES.has(state) ? state : ''
}

function resolvePlace(place: Place, displayName: string, approximate = false): ResolvedLocation {
  return {
    lat: place.lat,
    lon: place.lon,
    city: place.city,
    state: place.region,
    stateAbbr: place.country === 'US' ? place.regionCode : '',
    areaCode: '',
    countryCode: place.country,
    displayName,
    isUS: place.country === 'US',
    approximate,
  }
}

async function greatBritainPostcode(key: string): Promise<ResolvedLocation | null> {
  // Northern Ireland postal data has separate commercial-use terms. The public
  // service is used only for Great Britain codes under its open-data license.
  if (key.startsWith('bt') || !/^[a-z]{1,2}\d[a-z\d]?\d[a-z]{2}$/.test(key)) return null
  const res = await fetch(`https://api.postcodes.io/postcodes/${encodeURIComponent(key)}`, {
    signal: AbortSignal.timeout(4_000),
    redirect: 'error',
    next: { revalidate: 86_400 },
  })
  if (res.status === 404) return null
  if (!res.ok) throw new Error(`Postcodes.io HTTP ${res.status}`)
  const data = await res.json()
  const item = data.result
  if (!item || typeof item.postcode !== 'string' || postalKey(item.postcode) !== key ||
    typeof item.latitude !== 'number' || typeof item.longitude !== 'number' ||
    !hasCoordinates(item.latitude, item.longitude)) throw new Error('Postcodes.io returned malformed coordinates')
  const city = typeof item.admin_district === 'string' ? item.admin_district : ''
  return resolvePlace({
    city, country: 'GB', lat: item.latitude, lon: item.longitude, region: '', regionCode: '',
  }, [city, item.postcode, 'United Kingdom'].filter(Boolean).join(', '))
}

async function lookupPostalApi(country: string, postalCode: string): Promise<PostalPlace | null> {
  const res = await fetch(`https://api.zippopotam.us/${country.toLowerCase()}/${encodeURIComponent(postalCode)}`, {
    signal: AbortSignal.timeout(3_500), redirect: 'error', next: { revalidate: 86_400 },
  })
  if (res.status === 404) return null
  if (!res.ok) throw new Error(`Zippopotam.us HTTP ${res.status}`)
  const data = await res.json()
  const place = Array.isArray(data.places) ? data.places[0] : undefined
  const lat = parseFloat(place?.latitude)
  const lon = parseFloat(place?.longitude)
  if (data['country abbreviation'] !== country || postalKey(String(data['post code'] ?? '')) !== postalKey(postalCode) ||
    typeof place?.['place name'] !== 'string' || !hasCoordinates(lat, lon)) throw new Error('Postal API returned malformed coordinates')
  return {
    country, postalCode: data['post code'], lat, lon, city: place['place name'],
    region: typeof place.state === 'string' ? place.state : '',
    regionCode: typeof place['state abbreviation'] === 'string' ? place['state abbreviation'] : '',
    accuracy: 0,
  }
}

const countryNames = new Map(COUNTRIES.flatMap(({ code, name }) => [[normalized(name), code], [normalized(code), code]]))
countryNames.set('uk', 'GB')
countryNames.set('usa', 'US')

/** Resolve a named city or a country-scoped postal code from open data. */
export async function resolveOpenLocation(input: string, countryHint?: string): Promise<ResolvedLocation | null> {
  const pieces = input.split(',').map((part) => part.trim()).filter(Boolean)
  const suffix = pieces.length > 1 ? normalized(pieces.at(-1)!) : ''
  const named = countryNames.get(suffix)
  const namedCountry = countryHint === 'US' && suffix.length === 2 && !['uk', 'gb', 'us'].includes(suffix)
    ? undefined : named
  const nameParts = namedCountry ? pieces.slice(0, -1) : pieces
  const query = nameParts.join(', ')
  const key = postalKey(query)
  const countryCode = namedCountry ?? (countryHint || (/^\d{5}(?:-\d{4})?$/.test(query) ? 'US' : ''))
  if (countryCode && !countryNames.has(countryCode.toLowerCase())) return null

  if (countryCode && /[0-9]/.test(key) && /^[a-z0-9]{1,15}$/.test(key)) {
    let preciseLookupFailed = false
    if (countryCode === 'GB') {
      try {
        const exact = await greatBritainPostcode(key)
        if (exact) return exact
      } catch {
        preciseLookupFailed = true
      }
    }
    const prefix = countryCode === 'US' && /^\d{5}-\d{4}$/.test(query) ? query.slice(0, 5)
      : countryCode === 'CA' && /^[a-z]\d[a-z]\d[a-z]\d$/.test(key) ? key.slice(0, 3)
        : countryCode === 'NL' && /^\d{4}[a-z]{2}$/.test(key) ? key.slice(0, 4)
          : countryCode === 'GB' && !key.startsWith('bt') && /^[a-z]{1,2}\d[a-z\d]?\d[a-z]{2}$/.test(key) ? key.slice(0, -3)
            : key
    let match: PostalPlace | null | undefined
    let postalApiFailed = false
    if (countryCode !== 'GB' || !key.startsWith('bt')) {
      try {
        const apiCode = prefix === key ? query : prefix.toUpperCase()
        match = await lookupPostalApi(countryCode, apiCode)
      } catch {
        postalApiFailed = true
      }
    }
    if (!match) {
      try {
        const index = await readPostals(countryCode)
        match = index.get(key) ?? index.get(prefix)
      } catch (error) {
        if (postalApiFailed || preciseLookupFailed) throw error
      }
    }
    if (match) {
      const approximate = postalKey(match.postalCode) !== key && countryCode !== 'US'
      const label = approximate ? `${match.postalCode} district` : match.postalCode
      return resolvePlace(match, [match.city, label, countryName(countryCode)].join(', '), approximate)
    }
    if (preciseLookupFailed) throw new Error('Postcode sources are temporarily unavailable')
    return null
  }

  const name = normalized(nameParts[0] ?? '')
  const region = normalized(nameParts[1] ?? '')
  if (!name || !/\p{L}/u.test(name)) return null
  const match = (await readCities()).filter((city) =>
    (!countryCode || city.country === countryCode) && city.names.includes(name) &&
    (!region || normalized(city.region) === region ||
      (city.country === 'US' && stateNameToAbbr(city.region).toLowerCase() === region)),
  ).sort((a, b) => b.population - a.population)[0]
  if (match) return resolvePlace(match, [match.city, match.region, countryName(match.country)].filter(Boolean).join(', '))

  // Two-letter suffixes can also represent countries. Preserve a matching
  // international city (for example Valletta, MT) before trying a U.S. town.
  const stateInput = region || (namedCountry && namedCountry !== 'US' && pieces.length === 2 ? suffix : '')
  const state = lookupUsState(stateInput)
  const usTownIntent = countryCode === 'US' || (!countryHint && pieces.length === 2 && Boolean(state))
  if (!usTownIntent || (stateInput && !state) || nameParts.length > 2) return null
  const towns = (await readUsTowns()).get(name) ?? []
  const candidates = state ? towns.filter((town) => town.regionCode === state) : towns
  const town = candidates.length === 1 ? candidates[0] : undefined
  return town ? resolvePlace(town, [town.city, town.regionCode, countryName(town.country)].join(', ')) : null
}
