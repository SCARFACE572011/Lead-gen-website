// Run from leadzip with "node scripts/compare-zip-radius.mjs" after preparing
// data/overture-pilot.json.gz. No remote lookups, account actions or file writes.
import assert from 'node:assert/strict'
import { loadTypeScriptModule, modulePath } from '../tests/helpers/load-typescript-module.mjs'

const dependencies = [
  'auditReport', 'healthScore', 'leadOpportunity', 'outreachOpportunity',
  'scoring', 'tradeSearch', 'providers/overturePilotCoverage',
]
const { searchLeadsOverturePilot, listOvertureSearchCoverage } = await loadTypeScriptModule(
  modulePath('src/lib/providers/overturePlacesProvider.ts'),
  Object.fromEntries(dependencies.map(name => ['@/lib/' + name, modulePath('src/lib/' + name + '.ts')])),
)
const { compareWebsiteLists } = await loadTypeScriptModule(modulePath('src/lib/compareWebsiteLists.ts'))

async function search(zipCode, category, exactZip) {
  const matches = new Map()
  let offset = 0
  while (true) {
    const page = await searchLeadsOverturePilot({
      zipCode, category, exactZip, radiusMiles: 5, outreachOrder: true, offset, pageSize: 50,
    })
    assert.ok(!page.degraded && ['covered', 'limited'].includes(page.coverage), 'Local catalog search unavailable')
    for (const row of page.leads) {
      assert.ok(row.id && !matches.has(row.id), 'Missing or repeated listing ID')
      matches.set(row.id, row)
    }
    if (page.nextOffset == null) {
      assert.equal(matches.size, page.total)
      assert.equal(withLinks([...matches.values()]).length, page.websiteListedCount)
      return { matches, coverage: page.coverage, center: page.center, area: page.locationLabel }
    }
    assert.ok(page.nextOffset > offset, 'Search pagination stopped advancing')
    offset = page.nextOffset
  }
}

function withLinks(rows) {
  return rows.filter(row => row.website).map(row => row.website)
}

const { release } = await listOvertureSearchCoverage()
const cases = [
  ['18901', 'Roofing'],
  ['18901', 'Dentists'],
  ['90026', 'Plumbers'],
  ['18938', 'Restaurants'],
]
const results = []
for (const [zipCode, category] of cases) {
  const zip = await search(zipCode, category, true)
  const circle = await search(zipCode, category, false)
  assert.deepEqual(zip.center, circle.center)
  const first = [...zip.matches.values()]
  const second = [...circle.matches.values()]
  const added = second.filter(row => !zip.matches.has(row.id))
  const dropped = first.filter(row => !circle.matches.has(row.id))
  const shared = first.length - dropped.length
  assert.equal(shared + added.length, second.length)
  const sites = compareWebsiteLists(withLinks(first).join('\n'), withLinks(second).join('\n'))
  results.push({
    area: zip.area, zipCode, category, radiusCoverage: circle.coverage, center: circle.center,
    zip: first.length, zipWithLink: withLinks(first).length,
    radius: second.length, radiusWithLink: withLinks(second).length,
    shared, zipOnly: dropped.length, radiusOnly: added.length,
    addedWithLink: withLinks(added).length, newHosts: sites.secondOnly.length,
    skippedURLs: sites.skipped,
    zipOnlyDistancesMiles: dropped.map(row => row.distanceMiles),
    ...(category === 'Roofing' && { addedZIPs: added.map(row => row.zipCode.slice(0, 5)).sort() }),
  })
}
console.log(JSON.stringify({ release, radiusMiles: 5, results }, null, 2))
