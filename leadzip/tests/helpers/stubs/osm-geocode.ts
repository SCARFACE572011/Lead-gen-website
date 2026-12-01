/**
 * Unit-test stand-in for @/lib/geocode as used by osmProvider. Resolution
 * itself is not under test here; these tests are about what osmProvider does
 * when OVERPASS fails after a location resolved fine.
 */

export class LocationNotFoundError extends Error {
  constructor(query: string) {
    super(`Location not found: ${query}`)
    this.name = 'LocationNotFoundError'
  }
}

export async function resolveSearchLocation(): Promise<{
  lat: number
  lon: number
  city: string
  state: string
  stateAbbr: string
  areaCode: string
  countryCode: string
  displayName: string
  isUS: boolean
}> {
  return {
    lat: 32.3513,
    lon: -95.3011,
    city: 'Tyler',
    state: 'Texas',
    stateAbbr: 'TX',
    areaCode: '903',
    countryCode: 'US',
    displayName: 'Tyler, TX',
    isUS: true,
  }
}

export function effectiveRadiusMeters(params: { radiusMiles: number; radiusKm?: number }): number {
  return Math.round(params.radiusKm != null ? params.radiusKm * 1000 : params.radiusMiles * 1609.34)
}
