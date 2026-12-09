import type { SearchParams, SearchResult } from '../../../src/types/lead'
import type { LocationParams, ResolvedLocation } from '../../../src/lib/geocode'

type Row = Record<string, unknown>

interface RouteState {
  find: (params: SearchParams) => SearchResult
  writes: { table: string; row: Row }[]
  activationAttempts: { row: Row; options?: { onConflict?: string; ignoreDuplicates?: boolean } }[]
  activationError?: { code: string }
  emails: Row[]
  released: string[]
  reservations?: number
  cached?: Row
  savedSearches?: Row[]
  resolve?: (params: LocationParams) => ResolvedLocation
  checkLimit?: (limiter: string) => { success: boolean; retryAfter: number }
  featureReservations?: number
  signedOut?: boolean
  userMetadata?: Row
  previewReservation?: string
}

const subject = 'test-user'

function state(): RouteState {
  return (globalThis as unknown as { searchDependentRoutes: RouteState }).searchDependentRoutes
}

export async function searchLeads(params: SearchParams) {
  return state().find(params)
}

export const searchLeadsCombined = searchLeads
export const searchLeadsOverture = searchLeads
export const searchLeadsOverturePilot = searchLeads
export async function resolveOvertureSearchLocation(params: SearchParams) {
  return ['18901', '18902', '90012', '90026'].includes(params.zipCode)
    ? { lat: 1, lon: 1, displayName: params.zipCode }
    : null
}
export const marketGapsLimiter = 'market-gaps'
export const pilotMarketGapsLimiter = 'catalog-market-gaps'
export const auditLimiter = 'audit'
export const searchLimiterFree = 'search-free'
export const searchLimiterPaid = 'search-paid'
export const pilotSearchLimiterFree = 'catalog-free'
export const pilotSearchLimiterPaid = 'catalog-paid'
export const anonSearchBurstLimiter = 'search-anon-burst'
export const apiKeyLimiterFree = 'api-free'
export const apiKeyLimiterPro = 'api-pro'
export const apiKeyLimiterAgency = 'api-agency'
export const checkRateLimit = async (limiter: string) => state().checkLimit?.(limiter) ?? { success: true, retryAfter: 0 }
export const requireActiveUser = async () => state().signedOut
  ? { ok: false, reason: 'unauthenticated' }
  : { ok: true, user: { id: subject, user_metadata: state().userMetadata ?? {} } }
export async function reserveGuestSearch(_network: string, token: string) {
  if (state().previewReservation === 'complete') return 'complete'
  if (state().previewReservation) return 'in_progress'
  state().previewReservation = token
  return 'reserved'
}
export async function settleGuestSearch(_network: string, token: string, complete: boolean) {
  if (state().previewReservation !== token) return false
  state().previewReservation = complete ? 'complete' : undefined
  return true
}
export const reserveFeatureUsage = async () => {
  state().featureReservations = (state().featureReservations ?? 0) + 1
  return { ok: true, usage: { allowed: true } }
}
export const featureUsageUnavailableResponse = () => { throw new Error('Unexpected feature usage error') }
export const featureQuotaExceededResponse = () => { throw new Error('Unexpected feature quota denial') }
export const reserveLiveSearch = async () => ({ status: 'reserved', reservation: { allowed: true } })
export const reserveRefundableLiveSearch = async () => {
  state().reservations = (state().reservations ?? 0) + 1
  return { status: 'reserved', reservation: { allowed: true, receiptId: 'test-receipt' } }
}
export const releaseLiveSearch = async (_admin: unknown, receiptId: string) => { state().released.push(receiptId) }
export const reserveLiveSearchLegacy = async () => ({ allowed: true })
export const extractBearerKey = (authorization: string | null) => authorization?.split(' ')[1]
export const validateApiKey = async () => ({ status: 'valid', key: { userId: subject, quotaSubjectUserId: subject, plan: 'pro' } })
export const resolveApiAccess = () => ({ allowed: true, legacy: true, quotaPlan: 'pro' })
export const legacyApiAccessHeaders = () => ({ Deprecation: 'true' })
export const resolveProductAccess = async () => ({ role: 'user', plan: 'pro', quotaSubjectUserId: subject })
export const getPlanPolicy = () => ({ activeAlerts: 10 })
export const SITE_URL = 'https://leadzipp.com'
export const isUsZip = (value: string) => /^\d{5}$/.test(value)
export class LocationNotFoundError extends Error {}
export const resolveSearchLocation = async (params: LocationParams) => state().resolve?.(params)
export const resolveOpenLocation = async (location: string) => state().resolve?.({ location }) ?? null
export const effectiveRadiusMiles = (params: SearchParams) => params.radiusMiles

const rows: Record<string, Row[]> = {
  saved_searches: [{ id: 'saved-1', user_id: subject, zip: '18901', category: 'Restaurants', last_place_ids: ['known'] }],
  users_profile: [{ id: subject, email: 'test@example.com' }],
  search_history: [{ zip_code: '18901', category: 'Restaurants' }],
}

export function createClient() {
  return {
    auth: {
      async getUser() { return { data: { user: { id: subject } } } },
    },
    from(table: string) {
      return {
        select() { return this },
        eq() { return this },
        gt() { return this },
        not() { return this },
        neq() { return this },
        in() { return this },
        order() { return this },
        limit() { return this },
        then(resolve: (response: { data: Row[]; error: null }) => unknown) {
          const data = table === 'saved_searches' ? state().savedSearches ?? rows[table] : rows[table]
          return Promise.resolve({ data: data ?? [], error: null }).then(resolve)
        },
        async maybeSingle() { return { data: table === 'leads_cache' ? state().cached ?? null : null, error: null } },
        upsert(row: Row, options?: { onConflict?: string; ignoreDuplicates?: boolean }) {
          if (table === 'web_design_pilot_activations') {
            return {
              abortSignal() {
                state().activationAttempts.push({ row, options })
                const error = state().activationError ?? null
                const alreadyRecorded = state().writes.some((write) => write.table === table && write.row.user_id === row.user_id)
                if (!error && !(options?.ignoreDuplicates && alreadyRecorded)) state().writes.push({ table, row })
                return Promise.resolve({ error })
              },
            }
          }
          state().writes.push({ table, row })
          return Promise.resolve({ error: null })
        },
        async insert(row: Row) {
          state().writes.push({ table, row })
          return { error: null }
        },
        update(row: Row) {
          return {
            async eq() {
              state().writes.push({ table, row })
              return { error: null }
            },
          }
        },
      }
    },
  }
}

const mail = {
  createTransport() {
    return { async sendMail(email: Row) { state().emails.push(email) } }
  },
}

export function createLeadZippMailer() {
  return { from: 'leadzipllc@gmail.com', transporter: mail.createTransport() }
}

export default mail
