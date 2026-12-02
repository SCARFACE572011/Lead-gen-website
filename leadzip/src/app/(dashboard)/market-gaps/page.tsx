import { COUNTRIES } from '@/lib/countries'
import MarketGaps from './MarketGaps'

export default async function MarketGapsPage({
  searchParams,
}: {
  searchParams: Promise<{ location?: string | string[]; country?: string | string[] }>
}) {
  const { location, country } = await searchParams
  const initialLocation = typeof location === 'string' ? location.trim().slice(0, 160) : ''
  const countryCode = typeof country === 'string' ? country.trim().toUpperCase() : ''
  const initialCountryCode = COUNTRIES.some(({ code }) => code === countryCode) ? countryCode : ''

  // Ship one set of country names so differing Node and browser ICU releases
  // cannot produce different dropdown text during hydration.
  return <MarketGaps
    key={JSON.stringify([initialLocation, initialCountryCode])}
    countries={COUNTRIES}
    initialLocation={initialLocation}
    initialCountryCode={initialCountryCode}
  />
}
