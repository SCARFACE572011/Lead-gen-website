// Use the real Supabase query builder with a test-supplied transport.
function fixture() {
  return (globalThis as unknown as { savedLeadRoute: { db: unknown; plan: string } }).savedLeadRoute
}
export function createClient() { return fixture().db }
export const resolveProductAccess = async () => ({ plan: fixture().plan, role: 'user' })
export const saveLimiter = null
export const checkRateLimit = async () => ({ success: true })
export async function attachSavedWebsiteEvidence() {}
