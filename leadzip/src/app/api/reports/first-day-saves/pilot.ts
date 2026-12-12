import { verify } from 'node:crypto'

const url = 'https://leadzipp.com/api/reports/first-day-saves'
const start = Date.parse('2026-12-13T00:00:00Z')
const end = Date.parse('2026-12-20T00:00:00Z')
const headers = { 'Cache-Control': 'private, no-store', 'X-Robots-Tag': 'noindex' }

type Counts = { joined: number; eligible: number; saved: number | null }

// The signature is valid only for this fixed resource and a short time.
// No browser session, query parameters or caller-selected cohort.
export async function pilotReport(
  request: Request,
  now: Date,
  publicKey: Buffer,
  readCounts: (asOf: Date) => Promise<Counts>,
) {
  const time = now.getTime()
  const denied = () => new Response(null, { status: 401, headers })
  if (!Number.isFinite(time) || time >= end || time < start - 86_400_000) return denied()
  if (request.method !== 'GET' || request.url !== url) return denied()
  const auth = /^LeadZippPilot (\d{10})\.([A-Za-z0-9_-]{86})$/.exec(request.headers.get('authorization') ?? '')
  if (!auth || Math.abs(time - Number(auth[1]) * 1000) > 30_000) return denied()
  const signature = Buffer.from(auth[2], 'base64url')
  if (signature.toString('base64url') !== auth[2]) return denied()
  const message = Buffer.from(['GET', url, auth[1]].join('\n'))
  if (!verify(null, message, { key: publicKey, format: 'der', type: 'spki' }, signature)) return denied()

  // An authenticated setup check before the pilot cannot read the database.
  if (time < start) return new Response(null, { status: 204, headers })
  try {
    const { joined, eligible, saved } = await readCounts(now)
    if (!Number.isInteger(joined) || joined < 0 || joined > 20
      || !Number.isInteger(eligible) || eligible < 0 || eligible > joined
      || (eligible && time < start + 86_400_000)
      || (saved !== null && (!Number.isInteger(saved) || saved < 0 || saved > eligible))) {
      throw new Error('Inconsistent report')
    }
    // Keep an explicit allowlist even if the owner dashboard gains new fields.
    return Response.json({ joined, eligible, saved }, { headers })
  } catch {
    return new Response(null, { status: 503, headers })
  }
}
