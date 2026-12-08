import type { SearchParams } from '@/types/lead'

const tradeTerms = {
  'HVAC Services': ['hvac', 'hvac repair', 'ac repair', 'a c repair', 'air conditioner repair', 'air conditioning repair', 'heating and cooling', 'furnace repair'],
  Plumbers: ['plumber', 'plumbers', 'plumbing', 'drain cleaning', 'rooter service'],
  Electricians: ['electrician', 'electricians', 'electrical repair', 'electrical contractor'],
  Roofing: ['roofer', 'roofers', 'roof repair', 'roof replacement', 'roofing contractor'],
  Landscaping: ['landscaper', 'landscapers', 'lawn care', 'yard maintenance'],
  'Cleaning Services': ['house cleaning', 'home cleaning', 'commercial cleaners', 'maid service'],
  'Auto Shops': ['auto repair', 'car repair', 'auto mechanic', 'car mechanic'],
  'Pet Services': ['pet grooming', 'dog groomer', 'dog grooming', 'dog boarding'],
  'Pool Services': ['pool cleaner', 'pool cleaning', 'pool maintenance'],
  'Solar Installers': ['solar installer', 'solar installation', 'solar panel installation'],
  'Financial Advisors': ['financial planner', 'financial planners', 'financial planning'],
} as const

export function normalizeSearchWords(value: string) {
  return value.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase()
    .replace(/&/g, ' and ').replace(/[^\p{L}\p{N}]+/gu, ' ').trim()
}

const categoriesByTerm = new Map<string, string>()
for (const [category, terms] of Object.entries(tradeTerms)) {
  for (const term of [category, ...terms]) categoriesByTerm.set(normalizeSearchWords(term), category)
}

export function tradeCategoryForTerm(term: string) {
  return categoriesByTerm.get(normalizeSearchWords(term))
}

const relatedTrades: Record<string, string> = {
  'HVAC Services': 'Electricians',
  Electricians: 'HVAC Services',
  Plumbers: 'HVAC Services',
  Roofing: 'Contractors',
  Contractors: 'Roofing',
  Landscaping: 'Pest Control',
  'Cleaning Services': 'Pest Control',
  'Pest Control': 'Cleaning Services',
  'Pool Services': 'Landscaping',
  'Solar Installers': 'Electricians',
}

export function tradeSearchSuggestions(params: SearchParams): { label: string; params: SearchParams }[] {
  const suggestions: { label: string; params: SearchParams }[] = []
  if (params.exactZip && params.zipCode) {
    suggestions.push({ label: 'Search within 5 miles', params: { ...params, exactZip: false, radiusMiles: 5 } })
  } else if (params.radiusKm != null) {
    const currentRadius = params.radiusKm
    const radiusKm = [2, 5, 10].find((radius) => radius > currentRadius)
    if (radiusKm !== undefined) {
      suggestions.push({ label: `Search within ${radiusKm} km`, params: { ...params, radiusKm, radiusMiles: radiusKm * 0.621371 } })
    }
  } else {
    const radiusMiles = [5, 10, 25, 50, 100].find((radius) => radius > params.radiusMiles)
    if (radiusMiles !== undefined) suggestions.push({ label: `Search within ${radiusMiles} miles`, params: { ...params, radiusMiles } })
  }

  const trade = params.category && params.category !== 'Custom Keyword'
    ? params.category : tradeCategoryForTerm(params.keyword ?? '')
  const related = trade && Object.hasOwn(relatedTrades, trade) ? relatedTrades[trade] : undefined
  if (related) suggestions.push({ label: `Try ${related.toLowerCase()}`, params: { ...params, category: related, keyword: undefined } })
  return suggestions
}
