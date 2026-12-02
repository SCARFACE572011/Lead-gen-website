import { NextResponse } from 'next/server'
import { isOverturePilot } from '@/lib/providers/overturePilotCoverage'

export const dynamic = 'force-static'

export async function GET() {
  if (!isOverturePilot()) {
    return NextResponse.json({ error: 'A ZIP catalog is unavailable in this search mode.' }, { status: 404 })
  }

  try {
    const { listOvertureSearchCoverage } = await import('@/lib/providers/overturePlacesProvider')
    return NextResponse.json(await listOvertureSearchCoverage(), {
      headers: { 'Cache-Control': 'public, max-age=300, s-maxage=3600' },
    })
  } catch (error) {
    console.error('[search/coverage] catalog unavailable', error)
    return NextResponse.json({ error: 'Covered ZIP codes are temporarily unavailable.' }, {
      status: 503,
      headers: { 'Retry-After': '60' },
    })
  }
}
