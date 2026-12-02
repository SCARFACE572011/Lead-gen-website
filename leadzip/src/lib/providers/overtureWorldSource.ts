import { parquetMetadataAsync, parquetReadObjects, type AsyncBuffer, type FileMetaData, type RowGroup } from 'hyparquet'
import { compressors } from 'hyparquet-compressors'

export interface OvertureWorldPlace {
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
  countryCode: string
  sources: { dataset: string; license: string }[]
}

type Bounds = [west: number, south: number, east: number, north: number]
type Asset = { url: string; byteLength: number }
type Partition = { bounds: Bounds; assets: Asset[] }
type Area = { records: OvertureWorldPlace[]; partial: boolean }

const STAC_ORIGIN = 'https://stac.overturemaps.org'
const RELEASE_NAME = /^\d{4}-\d{2}-\d{2}\.\d+$/
const COLUMN_NAMES = ['id', 'names', 'bbox', 'taxonomy', 'basic_category', 'operating_status', 'confidence', 'addresses', 'sources', 'phones', 'websites']
const LICENSES = new Set(['CC0-1.0', 'CDLA-Permissive-2.0'])
const MIB = 1024 * 1024
const AREA_DEADLINE_MS = 17_000
const REQUEST_DEADLINE_MS = 4_000
const MAX_RANGE_BYTES = 8 * MIB
const MAX_TRANSFER_BYTES = 32 * MIB
const MAX_DECODED_BYTES = 80 * MIB
const MAX_SCANNED_ROWS = 180_000
const MAX_RECORDS = 16_000
const MAX_PARTITIONS = 6
const MAX_AREA_LOADS = 3

interface CacheEntry<T> { expiresAt: number; promise: Promise<T> }

const manifests = new Map<string, CacheEntry<Partition[]>>()
const releases = new Map<string, CacheEntry<string>>()
const metadataCache = new Map<string, CacheEntry<FileMetaData>>()
const areaCache = new Map<string, CacheEntry<Area>>()
const areaLoads = new Map<string, Promise<Area>>()

function cached<T>(cache: Map<string, CacheEntry<T>>, key: string) {
  const entry = cache.get(key)
  if (!entry) return undefined
  cache.delete(key)
  if (entry.expiresAt <= Date.now()) return undefined
  cache.set(key, entry)
  return entry.promise
}

function remember<T>(cache: Map<string, CacheEntry<T>>, key: string, promise: Promise<T>, ttl: number, limit: number) {
  cache.set(key, { expiresAt: Date.now() + ttl, promise })
  while (cache.size > limit) {
    const oldest = cache.keys().next().value
    if (oldest === undefined) break
    cache.delete(oldest)
  }
  void promise.catch(() => {
    if (cache.get(key)?.promise === promise) cache.delete(key)
  })
  return promise
}

function object(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {}
}

function list(value: unknown): unknown[] {
  return Array.isArray(value) ? value : []
}

function string(value: unknown): string {
  return typeof value === 'string' ? value.trim() : ''
}

function validBounds(value: unknown): value is Bounds {
  if (!Array.isArray(value) || value.length !== 4 || !value.every(Number.isFinite)) return false
  const [west, south, east, north] = value
  return west >= -180 && south >= -90 && east <= 180 && north <= 90 && west <= east && south <= north
}

function overlaps([west, south, east, north]: Bounds, other: Bounds): boolean {
  return west <= other[2] && east >= other[0] && south <= other[3] && north >= other[1]
}

function distanceToBounds(lon: number, lat: number, bounds: Bounds) {
  const dx = Math.max(bounds[0] - lon, lon - bounds[2], 0) * Math.cos(lat * Math.PI / 180)
  const dy = Math.max(bounds[1] - lat, lat - bounds[3], 0)
  return dx * dx + dy * dy
}

async function fetchStac(url: string, signal: AbortSignal): Promise<Record<string, unknown>> {
  const response = await fetch(url, { cache: 'no-store', redirect: 'error', signal })
  if (!response.ok) {
    await response.body?.cancel()
    throw new Error(`Overture catalog returned HTTP ${response.status}`)
  }
  const body = await boundedBody(response, 2 * MIB)
  return object(JSON.parse(new TextDecoder().decode(body)))
}

export function resolveLatestOvertureRelease(): Promise<string> {
  return cached(releases, 'latest') ?? remember(releases, 'latest',
    fetchStac(`${STAC_ORIGIN}/catalog.json`, AbortSignal.timeout(REQUEST_DEADLINE_MS)).then((catalog) => {
      const release = string(catalog.latest)
      if (!RELEASE_NAME.test(release)) throw new Error('Overture returned an invalid latest release')
      return release
    }), 60 * 60_000, 1)
}

async function boundedBody(response: Response, limit: number): Promise<ArrayBuffer> {
  const size = response.headers.get('content-length')
  if (size !== null && Number(size) > limit) {
    await response.body?.cancel()
    throw new Error('Overture response exceeded the permitted size')
  }
  if (!response.body) throw new Error('Overture returned no response body')
  const reader = response.body.getReader()
  const chunks: Uint8Array[] = []
  let total = 0
  try {
    for (;;) {
      const { done, value } = await reader.read()
      if (done) break
      total += value.byteLength
      if (total > limit) throw new Error('Overture response exceeded the permitted size')
      chunks.push(value)
    }
  } catch (error) {
    await reader.cancel().catch(() => {})
    throw error
  } finally {
    reader.releaseLock()
  }
  const body = new Uint8Array(total)
  let offset = 0
  for (const chunk of chunks) {
    body.set(chunk, offset)
    offset += chunk.byteLength
  }
  return body.buffer
}

function validAsset(value: unknown, host: string, release: string): Asset | null {
  const asset = object(value)
  if (typeof asset.href !== 'string' || typeof asset['file:size'] !== 'number') return null
  let url: URL
  try { url = new URL(asset.href) } catch { return null }
  const byteLength = asset['file:size']
  const root = `/release/${release}/theme=places/type=place/`
  if (url.origin !== `https://${host}` || url.username || url.password || url.search || url.hash ||
      !url.pathname.startsWith(root) || !/^part-[\w.-]+\.parquet$/.test(url.pathname.slice(root.length)) ||
      !Number.isSafeInteger(byteLength) || byteLength < 8) return null
  return { url: url.href, byteLength }
}

async function fetchManifest(release: string): Promise<Partition[]> {
  const signal = AbortSignal.timeout(REQUEST_DEADLINE_MS * 2)
  const path = `/${release}/places/place/`
  const collection = await fetchStac(`${STAC_ORIGIN}${path}collection.json`, signal)
  const links = list(collection.links).map(object).filter((link) => link.rel === 'item')
  if (!links.length || links.length > 64) throw new Error('Overture has no supported partition index')

  const partitions: Partition[] = []
  for (let start = 0; start < links.length; start += 8) {
    const batch = await Promise.all(links.slice(start, start + 8).map(async (link): Promise<Partition> => {
      const href = new URL(string(link.href), `${STAC_ORIGIN}${path}`)
      if (href.origin !== STAC_ORIGIN || href.username || href.password || href.search || href.hash ||
          !href.pathname.startsWith(path) || !/^\d+\/\d+\.json$/.test(href.pathname.slice(path.length))) {
        throw new Error('Overture returned an invalid partition URL')
      }
      const item = await fetchStac(href.href, signal)
      const sources = object(item.assets)
      const assets = [
        validAsset(sources.azure, 'overturemapswestus2.blob.core.windows.net', release),
        validAsset(sources.aws, 'overturemaps-us-west-2.s3.us-west-2.amazonaws.com', release),
      ].filter((asset): asset is Asset => asset !== null)
      if (!validBounds(item.bbox) || !assets.length) throw new Error('Overture returned an invalid partition')
      // Both mirrors publish byte-identical copies. Offsets cannot be reused for
      // a mirror with a differently sized payload.
      return { bounds: item.bbox, assets: assets.filter((asset) => asset.byteLength === assets[0].byteLength) }
    }))
    partitions.push(...batch)
  }
  return partitions
}

function makeRangeFile(partition: Partition, signal: AbortSignal, transfer: { bytes: number }, maxBytes: number): AsyncBuffer {
  const byteLength = partition.assets[0].byteLength
  let preferred = 0
  return {
    byteLength,
    async slice(start, end = byteLength) {
      const bytes = end - start
      if (start < 0 || end > byteLength || bytes < 1 || bytes > MAX_RANGE_BYTES) throw new Error('Overture range exceeds allowed bounds')
      let error: unknown
      for (let i = 0; i < partition.assets.length; i++) {
        signal.throwIfAborted()
        if (transfer.bytes + bytes > maxBytes) throw new Error('Overture area reached its transfer budget')
        const index = (preferred + i) % partition.assets.length
        const asset = partition.assets[index]
        transfer.bytes += bytes
        try {
          const response = await fetch(asset.url, {
            cache: 'no-store', redirect: 'error', headers: { Range: `bytes=${start}-${end - 1}` },
            signal: AbortSignal.any([signal, AbortSignal.timeout(REQUEST_DEADLINE_MS)]),
          })
          if (response.status !== 206 || response.headers.get('content-range') !== `bytes ${start}-${end - 1}/${byteLength}`) {
            await response.body?.cancel()
            throw new Error(`Overture returned an invalid byte range (${response.status})`)
          }
          const buffer = await boundedBody(response, bytes)
          if (buffer.byteLength !== bytes) throw new Error('Overture returned an incomplete byte range')
          preferred = index
          return buffer
        } catch (err) {
          error = err
        }
      }
      throw error
    },
  }
}

function readMetadata(partition: Partition) {
  const key = partition.assets[0].url
  return cached(metadataCache, key) ?? remember(metadataCache, key, parquetMetadataAsync(
    makeRangeFile(partition, AbortSignal.timeout(REQUEST_DEADLINE_MS * 2), { bytes: 0 }, 12 * MIB),
  ), 30 * 60_000, 3)
}

function beforeDeadline<T>(promise: Promise<T>, signal: AbortSignal): Promise<T> {
  signal.throwIfAborted()
  return new Promise((resolve, reject) => {
    const abort = () => reject(signal.reason)
    signal.addEventListener('abort', abort, { once: true })
    void promise.then(resolve, reject).finally(() => signal.removeEventListener('abort', abort))
  })
}

function rowGroupBounds(group: RowGroup): Bounds | undefined {
  const columns = group.columns.map((column) => column.meta_data)
  const x = columns.find((column) => column?.path_in_schema.join('.') === 'bbox.xmin')?.statistics
  const y = columns.find((column) => column?.path_in_schema.join('.') === 'bbox.ymin')?.statistics
  const bounds = [x?.min, y?.min, x?.max, y?.max]
  return validBounds(bounds) ? bounds : undefined
}

function normalize(row: Record<string, unknown>, [west, south, east, north]: Bounds): OvertureWorldPlace | null {
  const id = string(row.id)
  const name = string(object(row.names).primary)
  const coordinate = object(row.bbox)
  const lon = coordinate.xmin
  const lat = coordinate.ymin
  const confidence = row.confidence
  if (!id || !name || typeof lon !== 'number' || typeof lat !== 'number' || !Number.isFinite(lon) || !Number.isFinite(lat) ||
      lon < west || lon > east || lat < south || lat > north || typeof confidence !== 'number' ||
      !Number.isFinite(confidence) || confidence < 0.6 || ['temporarily_closed', 'permanently_closed'].includes(string(row.operating_status))) return null

  const sources = list(row.sources).map((value) => ({ dataset: string(object(value).dataset), license: string(object(value).license) }))
  if (!sources.length || sources.some(({ dataset, license }) => !dataset || !LICENSES.has(license))) return null

  const addresses = list(row.addresses).map(object)
  const address = addresses.find((entry) => /^[A-Za-z]{2}$/.test(string(entry.country))) ?? addresses[0] ?? {}
  const country = string(address.country).toUpperCase()
  const taxonomy = object(row.taxonomy)
  const basicCategory = string(row.basic_category) || string(taxonomy.primary)
  const categories = [basicCategory, taxonomy.primary, ...list(taxonomy.hierarchy), ...list(taxonomy.alternates)].map(string).filter(Boolean)
  return {
    id, name, basicCategory, categories: [...new Set(categories)], sources, confidence, lat, lon,
    address: string(address.freeform), city: string(address.locality), state: string(address.region), zipCode: string(address.postcode),
    countryCode: /^[A-Z]{2}$/.test(country) ? country : '',
    phone: list(row.phones).map(string).find(Boolean) ?? '',
    websites: list(row.websites).map(string).filter(Boolean),
  }
}

async function readArea(bounds: Bounds, release: string): Promise<{ area: Area; canCache: boolean }> {
  const deadline = AbortSignal.timeout(AREA_DEADLINE_MS)
  const lon = (bounds[0] + bounds[2]) / 2
  const lat = (bounds[1] + bounds[3]) / 2
  const manifest = cached(manifests, release) ?? remember(manifests, release, fetchManifest(release), 60 * 60_000, 2)
  const partitions = await beforeDeadline(manifest, deadline)
  const candidates = partitions.filter((item) => overlaps(bounds, item.bounds)).sort((left, right) =>
    distanceToBounds(lon, lat, left.bounds) - distanceToBounds(lon, lat, right.bounds))
  const records: OvertureWorldPlace[] = []
  const seen = new Set<string>()
  const transfer = { bytes: 0 }
  let partial = candidates.length > MAX_PARTITIONS
  let scannedRows = 0
  let decodedBytes = 0
  let readFailure: unknown

  for (const partition of candidates.slice(0, MAX_PARTITIONS)) {
    if (deadline.aborted || records.length >= MAX_RECORDS) {
      partial = true
      break
    }
    try {
      const metadata = await beforeDeadline(readMetadata(partition), deadline)
      const file = makeRangeFile(partition, deadline, transfer, MAX_TRANSFER_BYTES)
      let offset = 0
      const groups = metadata.row_groups.flatMap((group) => {
        const rowStart = offset
        offset += Number(group.num_rows)
        const box = rowGroupBounds(group)
        return !box || overlaps(bounds, box) ? [{ group, rowStart, rowEnd: offset, distance: box ? distanceToBounds(lon, lat, box) : Infinity }] : []
      }).sort((left, right) => left.distance - right.distance)

      for (const { group, rowStart, rowEnd } of groups) {
        const decoded = Number(group.total_byte_size)
        if (deadline.aborted || records.length >= MAX_RECORDS || scannedRows + rowEnd - rowStart > MAX_SCANNED_ROWS ||
            !Number.isSafeInteger(decoded) || decoded < 1 || decodedBytes + decoded > MAX_DECODED_BYTES) {
          partial = true
          break
        }
        scannedRows += rowEnd - rowStart
        decodedBytes += decoded

        const rows = await parquetReadObjects({ file, metadata, columns: COLUMN_NAMES, rowStart, rowEnd, compressors })
        for (const row of rows) {
          const record = normalize(row, bounds)
          if (!record || seen.has(record.id)) continue
          if (records.length >= MAX_RECORDS) {
            partial = true
            break
          }
          seen.add(record.id)
          records.push(record)
        }
      }
    } catch (error) {
      partial = true
      readFailure = error
    }
  }

  if (!records.length && partial) {
    throw new Error('Overture could not complete this area', { cause: readFailure })
  }
  return { area: { records, partial }, canCache: !readFailure && !deadline.aborted }
}

/** Query the public Overture release around a resolved location. The hot area
 * cache shares the same licensed snapshot across search and comparison calls. */
export function loadOvertureArea(bounds: Bounds, release: string): Promise<Area> {
  if (!RELEASE_NAME.test(release) || !validBounds(bounds) || bounds[0] === bounds[2] || bounds[1] === bounds[3]) {
    return Promise.reject(new Error('Invalid Overture release or search area'))
  }
  const key = `${release}:${bounds.join(',')}`
  const existing = cached(areaCache, key) ?? areaLoads.get(key)
  if (existing) return existing
  if (areaLoads.size >= MAX_AREA_LOADS) return Promise.reject(new Error('Overture has too many active lookups'))

  const loading = readArea(bounds, release).then(({ area, canCache }) => {
    // Pagination can reuse deterministic capped results. Transient incomplete
    // reads are usable for this request and should be retried next time.
    if (canCache) remember(areaCache, key, Promise.resolve(area), area.partial ? 90_000 : 5 * 60_000, 6)
    return area
  }).finally(() => { areaLoads.delete(key) })
  areaLoads.set(key, loading)
  return loading
}
