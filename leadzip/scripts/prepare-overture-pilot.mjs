import { execFile } from 'node:child_process'
import { createReadStream } from 'node:fs'
import { access, mkdir, mkdtemp, readFile, rename, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { resolve, dirname, join } from 'node:path'
import { createInterface } from 'node:readline'
import { setTimeout as wait } from 'node:timers/promises'
import { fileURLToPath } from 'node:url'
import { parseArgs, promisify } from 'node:util'
import { gzipSync } from 'node:zlib'

const marketBounds = {
  doylestown: '-75.273,40.176,-74.993,40.433',
  'los-angeles': '-118.415,34.019,-118.223,34.132',
  tyler: '-95.381,32.270,-95.225,32.404',
}

const { values, positionals } = parseArgs({
  options: { download: { type: 'boolean' }, output: { type: 'string' } },
  allowPositionals: true,
})
let [inputDirectory] = positionals
if ((!inputDirectory && !values.download) || positionals.length > 1) {
  throw new Error('Usage: node scripts/prepare-overture-pilot.mjs <download-directory> | --download [release] [--output <archive-path>]')
}

if (values.download) {
  const requestedRelease = inputDirectory ?? await latestRelease()
  if (typeof requestedRelease !== 'string' || !/^\d{4}-\d{2}-\d{2}\.\d+$/.test(requestedRelease)) {
    throw new Error('Invalid Overture release')
  }
  inputDirectory = await mkdtemp(join(tmpdir(), 'leadzipp-overture-'))
  const run = promisify(execFile)
  for (const [market, bounds] of Object.entries(marketBounds)) {
    console.log(`Downloading Overture ${requestedRelease} extract for ${market}`)
    await run('uvx', ['--python', '3.12', '--from', 'overturemaps==2.1.1', 'overturemaps', 'download', '--type', 'place',
      '--bbox', bounds, '-f', 'geojsonseq', '--release', requestedRelease,
      '--connect_timeout', '15', '--request_timeout', '45', '--output', join(inputDirectory, `${market}.geojsonseq`)],
    { timeout: 180_000 })
  }
  console.log(`Raw extracts retained in ${inputDirectory}`)
}

async function latestRelease() {
  const lookup = () => fetch('https://stac.overturemaps.org/catalog.json', {
    redirect: 'error', signal: AbortSignal.timeout(10_000),
  })
  let response = await lookup()
  if (response.status === 429 || response.status >= 500) {
    const retryAfter = response.headers.get('retry-after')
    const delay = retryAfter === null ? 2_000 : /^\d+$/.test(retryAfter)
      ? Number(retryAfter) * 1_000 : Date.parse(retryAfter) - Date.now()
    if (Number.isFinite(delay) && delay <= 10_000) {
      await response.body?.cancel()
      await wait(Math.max(1_000, delay))
      response = await lookup()
    }
  }
  if (!response.ok) throw new Error(`Overture release lookup returned HTTP ${response.status}`)
  const catalog = await response.json()
  return catalog.latest
}

const output = values.output ? resolve(values.output) : fileURLToPath(new URL('../data/overture-pilot.json.gz', import.meta.url))
// Exclude Apache/Foursquare contributions from this pilot. The distributed
// bundle only carries records under the two licenses packaged with the app.
const acceptedLicenses = new Set(['CC0-1.0', 'CDLA-Permissive-2.0'])
const markets = {}
let release

for (const market of Object.keys(marketBounds)) {
  const sourcePath = resolve(inputDirectory, `${market}.geojsonseq`)
  if (!values.download && market === 'tyler') {
    try {
      await access(sourcePath)
    } catch (error) {
      if (error.code === 'ENOENT') continue
      throw error
    }
  }
  const state = JSON.parse(await readFile(`${sourcePath}.state`, 'utf8'))
  const { xmin, ymin, xmax, ymax } = state.bbox ?? {}
  const bounds = [xmin, ymin, xmax, ymax]
  if (state.theme !== 'places' || state.type !== 'place' ||
      typeof state.last_release !== 'string' || !/^\d{4}-\d{2}-\d{2}\.\d+$/.test(state.last_release) ||
      !bounds.every(Number.isFinite) || xmin >= xmax || ymin >= ymax) {
    throw new Error(`Missing or invalid Overture Places release and geographic bounds for ${market}`)
  }
  release ??= state.last_release
  if (release !== state.last_release) throw new Error('All market extracts must use the same Overture release')

  const records = []
  const lines = createInterface({ input: createReadStream(sourcePath), crlfDelay: Infinity })
  for await (const raw of lines) {
    const line = raw.trim().replace(/^\u001e/, '')
    if (!line) continue
    const feature = JSON.parse(line)
    if (feature.geometry?.type !== 'Point') continue
    const [lon, lat] = feature.geometry.coordinates
    if (![lon, lat].every(Number.isFinite) || lon < xmin || lon > xmax || lat < ymin || lat > ymax) continue
    const p = feature.properties
    const name = p?.names?.primary?.trim()
    if (!feature.id || !name || p.operating_status === 'permanently_closed' ||
        p.operating_status === 'temporarily_closed' || !Number.isFinite(p.confidence) || p.confidence < 0.6) continue

    // Retain dataset/license for every field's upstream source. Do not import emails or social handles.
    const contributors = p.sources ?? []
    if (!contributors.length || contributors.some(({ dataset, license }) => !dataset || !acceptedLicenses.has(license))) continue
    const sources = [...new Map(contributors.map(({ dataset, license }) => [dataset, { dataset, license }])).values()]

    const address = (p.addresses ?? []).find(a => a.country === 'US') ?? {}
    records.push({
      id: feature.id,
      name,
      basicCategory: p.basic_category || p.taxonomy?.primary || '',
      categories: [...new Set([p.basic_category, p.taxonomy?.primary, ...(p.taxonomy?.hierarchy ?? []), ...(p.taxonomy?.alternates ?? [])].filter(Boolean))],
      address: address.freeform ?? '',
      city: address.locality ?? '',
      state: address.region ?? '',
      zipCode: address.postcode ?? '',
      phone: (p.phones ?? []).find(v => typeof v === 'string' && v.trim()) ?? '',
      websites: (p.websites ?? []).filter(v => typeof v === 'string' && v.trim()),
      lat,
      lon,
      confidence: p.confidence,
      sources,
    })
  }
  if (!records.length) throw new Error(`No usable Overture listings in ${market}`)
  markets[market] = { bounds, records }
  console.log(`${market}: ${records.length} listings`)
}

// The app bounds decompression to 64 MiB. Reject oversized extracts before
// replacing a working archive, including when validating staged downloads.
const catalog = Buffer.from(JSON.stringify({ version: 1, release, markets }))
const maxCatalogBytes = 64 * 1024 * 1024
if (catalog.byteLength > maxCatalogBytes) throw new Error(`Overture catalog exceeds the ${maxCatalogBytes}-byte runtime limit`)
const archive = gzipSync(catalog)
await mkdir(dirname(output), { recursive: true })
const temporaryOutput = `${output}.${process.pid}.tmp`
await writeFile(temporaryOutput, archive)
await rename(temporaryOutput, output)
console.log(`Prepared Overture Places ${release} at ${output} (${archive.byteLength} compressed, ${catalog.byteLength} expanded bytes)`)
