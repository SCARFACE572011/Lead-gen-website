import { COUNTRIES } from '@/lib/countries'
import MarketGaps from './MarketGaps'

export default function MarketGapsPage() {
  // Ship one set of country names so differing Node and browser ICU releases
  // cannot produce different dropdown text during hydration.
  return <MarketGaps countries={COUNTRIES} />
}
