import type { LocationParams, ResolvedLocation } from '../geocode'

export const OVERTURE_SOURCE = 'overture_places'
export const OVERTURE_LIMITED_SOURCE = 'overture_places_limited'
export const OVERTURE_OUTSIDE_COVERAGE =
  'This location is outside the current coverage. Try ZIP 18901 near Doylestown or 90012 in central Los Angeles.'
export const OVERTURE_LIMITED_COVERAGE = 'Results cover part of the requested area.'
export const OVERTURE_EXACT_ZIP_COVERAGE =
  'Results use the ZIP codes listed in the current business catalog. Businesses with missing ZIP information may be absent.'
export const OVERTURE_ATTRIBUTION_URL = 'https://docs.overturemaps.org/attribution/'
export const OVERTURE_LICENSE_URL = 'https://cdla.dev/permissive-2-0/'
export const OVERTURE_CC0_URL = 'https://creativecommons.org/publicdomain/zero/1.0/legalcode'
export const OVERTURE_LICENSE_TEXT_PATH = '/data-licenses/CDLA-Permissive-2.0.txt'
export const OVERTURE_CC0_TEXT_PATH = '/data-licenses/CC0-1.0.txt'
export const OVERTURE_LICENSES: Record<string, string> = {
  'CDLA-Permissive-2.0': OVERTURE_LICENSE_URL,
  'CC0-1.0': OVERTURE_CC0_URL,
}

export function isOvertureLeadId(id: string) {
  return id.startsWith('overture_')
}

export type OvertureMarketId = keyof typeof OVERTURE_PILOT_MARKETS
export type OverturePilotLocation = ResolvedLocation & { marketId: OvertureMarketId }

// Centers are the median coordinates of the named ZIPs in the source sample.
export const OVERTURE_PILOT_MARKETS = {
  doylestown: {
    id: 'doylestown', zip: '18901', city: 'Doylestown', state: 'Pennsylvania', stateAbbr: 'PA',
    areaCode: '215', lat: 40.30964, lon: -75.13111,
  },
  'los-angeles': {
    id: 'los-angeles', zip: '90012', city: 'Los Angeles', state: 'California', stateAbbr: 'CA',
    areaCode: '213', lat: 34.05542, lon: -118.24062,
  },
  tyler: {
    id: 'tyler', zip: '75702', city: 'Tyler', state: 'Texas', stateAbbr: 'TX',
    areaCode: '903', lat: 32.350686835, lon: -95.301812615,
  },
} as const

export function isOverturePilot() {
  const builtMode = process.env.NEXT_PUBLIC_LEADZIPP_PILOT
  return builtMode === undefined
    ? process.env.LEADZIPP_DATA_MODE === 'overture-pilot'
    : builtMode === '1'
}

export function isOverturePilotUi() {
  return process.env.NEXT_PUBLIC_LEADZIPP_PILOT === '1'
}

export function getOverturePilotLocation(params: LocationParams): OverturePilotLocation | null {
  const country = params.countryCode?.trim().toUpperCase()
  if (country && country !== 'US') return null
  const location = (params.location?.trim() || params.zipCode?.trim() || '')
    .toLowerCase()
    .replace(/[,]+/g, ' ')
    .replace(/\s+/g, ' ')
  const market = Object.values(OVERTURE_PILOT_MARKETS).find(({ city, state, stateAbbr, zip }) => {
    const name = city.toLowerCase()
    return location === zip || (location.startsWith(`${zip}-`) && /^\d{5}-\d{4}$/.test(location)) ||
      location === name || location === `${name} ${stateAbbr.toLowerCase()}` || location === `${name} ${state.toLowerCase()}`
  })
  if (!market) return null
  return {
    lat: market.lat,
    lon: market.lon,
    city: market.city,
    state: market.state,
    stateAbbr: market.stateAbbr,
    areaCode: market.areaCode,
    countryCode: 'US',
    displayName: `${market.city}, ${market.stateAbbr}`,
    isUS: true,
    marketId: market.id,
  }
}

export function overtureCoverageFromSource(source: string | null | undefined) {
  if (source === OVERTURE_SOURCE) return 'covered' as const
  if (source === OVERTURE_LIMITED_SOURCE) return 'limited' as const
  return undefined
}
