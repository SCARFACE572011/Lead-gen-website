import { createHmac, timingSafeEqual } from 'node:crypto'
import { buildCacheKey, CACHE_TTL_MS } from '@/lib/leadsCache'
import type { SearchParams } from '@/types/lead'

function signature(params: SearchParams, subject: string, secret: string, expires: number) {
  const scope = JSON.stringify([
    'lead-search-continuation-v1', subject, buildCacheKey(params), params.exactZip === true, expires,
    ...(params.outreachOrder === true ? ['outreach-order-v1'] : []),
  ])
  return createHmac('sha256', secret).update(scope).digest()
}

export function createSearchContinuation(params: SearchParams, subject: string, secret: string, now = Date.now()) {
  const expires = now + CACHE_TTL_MS
  return `${expires}.${signature(params, subject, secret, expires).toString('hex')}`
}

export function hasSearchContinuation(params: SearchParams, subject: string, secret: string, now = Date.now()) {
  const match = /^([0-9]{13})\.([0-9a-f]{64})$/.exec(params.searchToken ?? '')
  if (!match) return false
  const expires = Number(match[1])
  if (expires <= now || expires > now + CACHE_TTL_MS) return false
  return timingSafeEqual(Buffer.from(match[2], 'hex'), signature(params, subject, secret, expires))
}
