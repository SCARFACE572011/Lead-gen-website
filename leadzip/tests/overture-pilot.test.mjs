import assert from 'node:assert/strict'
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { gzipSync } from 'node:zlib'
import { loadTypeScriptModule, modulePath } from './helpers/load-typescript-module.mjs'

const originalDirectory = process.cwd()
const fixtureDirectory = await mkdtemp(join(tmpdir(), 'leadzipp-pilot-test-'))
const { tradeSearchSuggestions } = await loadTypeScriptModule(modulePath('src/lib/tradeSearch.ts'))
const {
  searchLeadsOverturePilot,
  resolveOvertureSearchLocation,
  listOvertureSearchCoverage,
  findOvertureBusiness,
  findOvertureCompetitors,
} = await loadTypeScriptModule(
  modulePath('src/lib/providers/overturePlacesProvider.ts'),
  {
    '@/lib/auditReport': modulePath('src/lib/auditReport.ts'),
    '@/lib/healthScore': modulePath('src/lib/healthScore.ts'),
    '@/lib/leadOpportunity': modulePath('src/lib/leadOpportunity.ts'),
    '@/lib/outreachOpportunity': modulePath('src/lib/outreachOpportunity.ts'),
    '@/lib/scoring': modulePath('src/lib/scoring.ts'),
    '@/lib/tradeSearch': modulePath('src/lib/tradeSearch.ts'),
    '@/lib/providers/overturePilotCoverage': modulePath('src/lib/providers/overturePilotCoverage.ts'),
  },
)

const restaurant = {
  id: 'fixture-1', name: 'Pizza & Pasta', basicCategory: 'restaurant', categories: ['restaurant'],
  address: '1 Example Street', city: 'Doylestown', state: 'PA', zipCode: '18901',
  phone: '', websites: [
    'https://www.facebook.com/sharer/sharer.php?u=https://example.com',
    'https://business.facebook.com/account/',
    'https://www.facebook.com/pizza-pasta?ref=directory#bio',
    'https://www.instagram.com/explore/',
    'https://www.instagram.com/reel/clip/',
    'https://www.linkedin.com/feed/',
  ], lat: 40.31, lon: -75.13, confidence: 0.9,
  sources: [{ dataset: 'Overture', license: 'CDLA-Permissive-2.0' }],
}
const second = {
  ...restaurant, id: 'fixture-2', name: 'Second Bistro', address: '2 Example Street',
  lat: 40.32, websites: [
    'https://restaurant.example.com/facebook.com/menu',
    'https://www.instagram.com/second.bistro/?igsh=tracking',
    'https://www.linkedin.com/company/second-bistro/',
    'https://www.facebook.com/profile.php?id=123456&ref=directory',
  ],
}
const secondDuplicate = { ...second, id: 'fixture-2-duplicate', websites: [] }
const comparisonChain = { ...restaurant, id: 'fixture-3', name: second.name, address: '3 Example Street', zipCode: '18902', lat: 40.33 }
const workshop = {
  ...restaurant, id: 'fixture-4', name: 'Northside Workshop', address: '4 Example Street',
  zipCode: '18902-1234', lat: 40.331, basicCategory: '', categories: [],
}
const bakery = {
  ...restaurant, id: 'fixture-5', name: 'Northside Bakery', address: '5 Example Street',
  zipCode: '18902', lat: 40.332, basicCategory: 'bakery', categories: ['bakery'],
  websites: ['https://facebook.com.example.com/northside-bakery'],
}
const distantAdvisors = {
  ...restaurant, id: 'advisors-target', name: 'Mountain Financial Group', address: '400 Example Street',
  lat: 40.35, phone: '215-555-0100', basicCategory: 'financial_advising', categories: ['financial_advising'],
}
const civicAndPrivateFixtures = [
  ['district-court', 'Lakeview District Court', 'courthouse'],
  ['civic-bridge', 'Lakeview Bridge', 'bridge'],
  ['civic-monument', 'Lakeview Monument', 'monument'],
  ['bus-stop', 'Lakeview Bus Stop', 'public_transit_facility_or_service'],
  ['public-defender', 'Lakeview County Public Defender', 'community_and_government'],
  ['public-domain', 'Government Public Office', 'community_and_government', 'https://office.gov.uk/listing'],
  ['court-services', 'Courtroom Presentation Services LLC', 'courthouse'],
  ['charter-company', 'Lakeview Charter Bus Company', 'public_transit_facility_or_service'],
  ['nonprofit', 'Volunteer Support Center', 'civic_organization'],
].map(([id, name, basicCategory, website], index) => ({
  ...restaurant, id, name, basicCategory, address: `${index + 401} Example Street`,
  categories: [basicCategory, 'community_and_government'],
  websites: website ? [website] : restaurant.websites,
}))
const hvac = {
  ...restaurant, id: 'hvac-company', name: 'Comfort Pros', address: '410 Example Street',
  basicCategory: 'heating_and_air_conditioning', categories: ['heating_and_air_conditioning'],
}
const market = {
  bounds: [-75.204, 40.232, -75.047, 40.381],
  records: [restaurant, second, secondDuplicate, comparisonChain, workshop, bakery, distantAdvisors, hvac, ...civicAndPrivateFixtures,
    ...Array.from({ length: 300 }, (_, i) => ({
      ...distantAdvisors, id: `advisor-${i}`, name: `Advisor ${i}`, address: `${i + 10} Example Street`,
      lat: 40.31 + i / 100_000, websites: ['https://financial.example.com'],
    })),
  ],
}

test.before(async () => {
  await mkdir(join(fixtureDirectory, 'data'))
  await writeFile(join(fixtureDirectory, 'data', 'overture-pilot.json.gz'), gzipSync(JSON.stringify({
    version: 1, release: '2026-11-18.0', markets: { doylestown: market, 'los-angeles': market },
  })))
  process.chdir(fixtureDirectory)
})

test.after(async () => {
  process.chdir(originalDirectory)
  await rm(fixtureDirectory, { recursive: true, force: true })
})

test('pilot distinguishes unsupported locations, complete small radii, and clipped large radii', async () => {
  const params = { zipCode: '18901', radiusMiles: 1, category: 'Restaurants' }
  assert.equal((await searchLeadsOverturePilot({ ...params, zipCode: '98101' })).coverage, 'outside')
  const covered = await searchLeadsOverturePilot(params)
  assert.equal(covered.coverage, 'covered')
  assert.equal(covered.leads[0].id, 'overture_fixture-1')
  assert.equal(covered.leads[0].websiteStatus, 'unknown')
  assert.equal(covered.leads[0].reviewCount, null)
  assert.equal(covered.leads[0].rating, null)
  assert.equal(covered.leads[0].sourceRelease, '2026-11-18.0')
  assert.ok(covered.leads[0].leadScore < 35, 'Unknown website and reviews are not scored as weaknesses')
  const expanded = await searchLeadsOverturePilot({ ...params, radiusMiles: 25 })
  assert.equal(expanded.coverage, 'limited')
  assert.equal(expanded.leads.length, 3)
  const noMatches = await searchLeadsOverturePilot({ ...params, category: 'Dentists' })
  assert.equal(noMatches.coverage, 'covered')
  assert.deepEqual(noMatches.leads, [])
})

test('pilot lookup requires exact names, prioritizes the requested ZIP and refuses ambiguity', async () => {
  assert.equal((await findOvertureBusiness('Pizza and Pasta', 'Doylestown, PA')).businessName, 'Pizza & Pasta')
  assert.equal(await findOvertureBusiness('Pizza', '18901'), null)
  assert.equal((await findOvertureBusiness('Second Bistro', '18901')).address, '2 Example Street')
  assert.equal(await findOvertureBusiness('Second Bistro', 'Doylestown'), null)
  assert.equal((await findOvertureBusiness('Northside Workshop', '18902')).address, '4 Example Street')
})

test('ZIP-first search uses observed neighboring ZIP centers, including ZIP+4 and uncategorized listings', async () => {
  const params = { zipCode: '18902-1234', radiusMiles: 1, category: '' }
  const location = await resolveOvertureSearchLocation(params)
  assert.equal(location.lat, 40.331)
  assert.equal(location.marketId, 'doylestown')
  assert.equal(location.displayName, 'Doylestown, PA (18902)')
  const result = await searchLeadsOverturePilot(params)
  assert.ok(result.leads.some((lead) => lead.id === 'overture_fixture-4' && lead.category === 'Local business'))
  assert.equal(await resolveOvertureSearchLocation({ ...params, countryCode: 'CA' }), null)
})

test('coverage lists the archive release and available ZIPs by region', async () => {
  const coverage = await listOvertureSearchCoverage()
  assert.equal(coverage.release, '2026-11-18.0')
  assert.deepEqual(coverage.markets, [
    { label: 'Doylestown area', zipCodes: ['18901', '18902'] },
    { label: 'Los Angeles area', zipCodes: ['90012'] },
  ])
})

test('common service terms match catalog categories without overriding a selected business type', async () => {
  const query = { zipCode: '18901', radiusMiles: 5, exactZip: true, keyword: 'A/C repair' }
  const result = await searchLeadsOverturePilot({ ...query, category: 'Custom Keyword' })
  assert.deepEqual(result.leads.map(({ businessName, category }) => [businessName, category]), [['Comfort Pros', 'HVAC Services']])
  assert.equal((await searchLeadsOverturePilot({ ...query, category: 'HVAC Services' })).total, 1)
  assert.equal((await searchLeadsOverturePilot({ ...query, category: 'Restaurants' })).total, 0)
  assert.equal((await searchLeadsOverturePilot({ ...query, category: 'Custom Keyword', keyword: 'ABC AC Repair' })).total, 0)
})

test('suggested searches keep the user’s other filters and offer distinct changes', () => {
  const search = { zipCode: '18901', radiusMiles: 25, exactZip: true, category: 'Custom Keyword', keyword: 'A/C repair', hasPhone: true }
  const [nearby, related] = tradeSearchSuggestions(search)
  assert.deepEqual(nearby.params, { ...search, exactZip: false, radiusMiles: 5 })
  assert.deepEqual(related.params, { ...search, category: 'Electricians', keyword: undefined })
  const atMax = { zipCode: '', location: 'Berlin', radiusKm: 10, radiusMiles: 6.21, category: '' }
  assert.deepEqual(tradeSearchSuggestions(atMax), [])
})

test('exact ZIP search matches postal-code prefixes rather than filtering by the radius', async () => {
  const result = await searchLeadsOverturePilot({
    zipCode: '18902-1111', exactZip: true, radiusMiles: 0.001, category: '',
  })
  assert.equal(result.total, 3)
  assert.ok(result.leads.every((lead) => lead.zipCode.startsWith('18902')))
  assert.equal(result.coverage, 'covered')
  assert.match(result.coverageNote, /current business catalog/)
})

test('broad discovery filters civic infrastructure while preserving private businesses, nonprofits and named lookups', async () => {
  const params = { zipCode: '18901', exactZip: true, radiusMiles: 25, category: '', pageSize: 100 }
  const pages = await Promise.all([0, 100, 200, 300].map((offset) => searchLeadsOverturePilot({ ...params, offset })))
  const ids = new Set(pages.flatMap(({ leads }) => leads.map(({ id }) => id)))
  assert.equal(ids.size, pages[0].total)
  for (const id of ['district-court', 'civic-bridge', 'civic-monument', 'bus-stop', 'public-defender', 'public-domain']) {
    assert.ok(!ids.has(`overture_${id}`), id)
  }
  for (const id of ['court-services', 'charter-company', 'nonprofit']) assert.ok(ids.has(`overture_${id}`))
  const named = await searchLeadsOverturePilot({ ...params, keyword: 'Lakeview District Court' })
  assert.deepEqual(named.leads.map(({ id }) => id), ['overture_district-court'])
})

test('refines the full matching catalog before pagination and reports the actual match count', async () => {
  const params = { zipCode: '18901', radiusMiles: 10, category: 'Financial Advisors' }
  const first = await searchLeadsOverturePilot({ ...params, pageSize: 2 })
  assert.equal(first.total, 301)
  assert.equal(first.websiteListedCount, 300)
  assert.equal(first.leads.length, 2)
  assert.equal(first.nextOffset, 2)
  const second = await searchLeadsOverturePilot({ ...params, offset: first.nextOffset, pageSize: 2 })
  assert.equal(second.total, 301)
  assert.equal(second.websiteListedCount, 300)
  assert.equal(second.nextOffset, 4)
  assert.ok(second.leads.every((lead) => !first.leads.some(({ id }) => lead.id === id)))
  const capped = await searchLeadsOverturePilot(params)
  assert.equal(capped.leads.length, 300)
  assert.ok(capped.leads.every(({ id }) => id !== 'overture_advisors-target'))
  const keyword = await searchLeadsOverturePilot({ ...params, keyword: 'Mountain Financial' })
  assert.equal(keyword.total, 1)
  assert.equal(keyword.websiteListedCount, 0)
  assert.equal(keyword.leads[0].id, 'overture_advisors-target')
  assert.deepEqual((await searchLeadsOverturePilot({ ...params, websiteUnlisted: true, hasPhone: true })).leads.map(({ id }) => id), ['overture_advisors-target'])
})

test('website unlisted is a distinct research filter and unknown ratings never satisfy thresholds', async () => {
  const params = { zipCode: '18901', radiusMiles: 25, category: 'Restaurants' }
  assert.equal((await searchLeadsOverturePilot({ ...params, noWebsite: true })).total, 0)
  const unlisted = await searchLeadsOverturePilot({ ...params, websiteUnlisted: true })
  // Explicit unlisted filtering can include the duplicate whose website is
  // missing. The unrestricted pool still keeps the original listed winner.
  assert.equal(unlisted.total, 3)
  assert.ok(unlisted.leads.every((lead) => lead.websiteStatus === 'unknown'))
  assert.equal((await searchLeadsOverturePilot({ ...params, hasWebsite: true })).total, 1)
  assert.equal((await searchLeadsOverturePilot({ ...params, minRating: 1 })).total, 0)
})

test('opt-in outreach pages sample both directory research and checkable sites before slicing', async () => {
  const params = { zipCode: '18901', radiusMiles: 10, category: 'Financial Advisors' }
  const legacy = await searchLeadsOverturePilot({ ...params, pageSize: 3 })
  assert.ok(legacy.leads.every(({ website }) => website))
  const ranked = { ...params, outreachOrder: true }
  const first = await searchLeadsOverturePilot({ ...ranked, pageSize: 3 })
  assert.equal(first.total, legacy.total)
  assert.equal(first.leads[0].id, 'overture_advisors-target')
  assert.ok(first.leads.slice(1).every(({ website }) => website))

  const pages = await Promise.all([0, 75, 150, 225, 300].map((offset) =>
    searchLeadsOverturePilot({ ...ranked, offset, pageSize: 75 })
  ))
  const ids = pages.flatMap(({ leads }) => leads.map(({ id }) => id))
  assert.equal(ids.length, first.total)
  assert.equal(new Set(ids).size, first.total)
  assert.deepEqual(ids.slice(0, 3), first.leads.map(({ id }) => id))

  const restaurants = await searchLeadsOverturePilot({
    zipCode: '18901', radiusMiles: 25, category: 'Restaurants', outreachOrder: true,
  })
  assert.ok(restaurants.leads.some(({ id }) => id === 'overture_fixture-2'))
  assert.ok(restaurants.leads.every(({ id }) => id !== 'overture_fixture-2-duplicate'))
})

test('preserves recognizable catalog profiles without confusing social links with an owned site', async () => {
  const params = { zipCode: '18901', radiusMiles: 25, category: 'Restaurants' }
  const { leads } = await searchLeadsOverturePilot(params)
  const unlisted = leads.find(({ id }) => id === 'overture_fixture-1')
  assert.equal(unlisted.website, '')
  assert.equal(unlisted.websiteStatus, 'unknown')
  assert.equal(unlisted.facebookUrl, 'https://www.facebook.com/pizza-pasta')
  assert.equal(unlisted.instagramUrl, undefined)
  assert.equal(unlisted.linkedinUrl, undefined)
  const business = leads.find(({ id }) => id === 'overture_fixture-2')
  assert.equal(business.website, 'https://restaurant.example.com/facebook.com/menu')
  assert.equal(business.facebookUrl, 'https://www.facebook.com/profile.php?id=123456')
  assert.equal(business.instagramUrl, 'https://www.instagram.com/second.bistro/')
  assert.equal(business.linkedinUrl, 'https://www.linkedin.com/company/second-bistro/')
  const bakeryLookup = await findOvertureBusiness('Northside Bakery', '18902')
  assert.equal(bakeryLookup.website, 'https://facebook.com.example.com/northside-bakery')
  assert.equal(bakeryLookup.facebookUrl, undefined)
})

test('pilot competitors exclude the original business and keep unavailable data neutral', async () => {
  const comparison = await findOvertureCompetitors({
    businessName: restaurant.name, category: 'Restaurants', latitude: restaurant.lat, longitude: restaurant.lon,
  })
  assert.equal(comparison.source, 'overture_places')
  assert.equal(comparison.competitors[0].name, second.name)
  assert.equal(comparison.competitors[0].reviewCount, null)
  assert.equal(comparison.competitors[0].websiteStatus, 'listed')
})
