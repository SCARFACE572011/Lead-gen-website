import { createClient } from '@supabase/supabase-js'
import { readPilotCounts } from '../../admin/reporting'
import { pilotReport } from './pilot'

// Public Ed25519 verification material only. The private key stays on the pilot Mac.
const verifier = Buffer.from('MCowBQYDK2VwAyEAUXfEuqp24spA2bZw+MVdZAfD2SePEw3kgY7Kz9HcN68=', 'base64')

export async function GET(request: Request) {
  if (process.env.VERCEL_ENV !== 'production') {
    return new Response(null, { status: 404, headers: { 'Cache-Control': 'private, no-store' } })
  }
  return pilotReport(request, new Date(), verifier, async now => {
    const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
      auth: { autoRefreshToken: false, persistSession: false },
    })
    return readPilotCounts(db, now)
  })
}
