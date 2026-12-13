import type { SupabaseClient } from '@supabase/supabase-js'
import type { Lead } from '@/types/lead'

const DEMO_STORAGE_KEY = 'leadzip_saved_leads'
const SAVED_PAGE_SIZE = 200
const SAVED_ID_BATCH_SIZE = 50

interface SavedLeadsPage {
  accountId: string
  leads: Lead[]
  pipelineMigrationNeeded: boolean
  pagination: { total: number; nextOffset: number; hasMore: boolean }
}

async function fetchSavedLeads(query: URLSearchParams): Promise<SavedLeadsPage> {
  const response = await fetch(`/api/leads/saved?${query}`, { cache: 'no-store' })
  const page = await response.json() as Partial<SavedLeadsPage> & { error?: string }
  if (!response.ok || !page.accountId || !Array.isArray(page.leads) || !page.pagination) {
    throw new Error(page.error || 'Could not load your saved leads.')
  }
  return {
    accountId: page.accountId,
    leads: page.leads,
    pagination: page.pagination,
    pipelineMigrationNeeded: page.pipelineMigrationNeeded === true,
  }
}

export function fetchSavedLeadsPage(offset = 0): Promise<SavedLeadsPage> {
  return fetchSavedLeads(new URLSearchParams({ offset: String(offset), pageSize: String(SAVED_PAGE_SIZE) }))
}

/** Refresh search badges from the signed-in account without downloading contact details. */
export async function fetchSavedLeadIds(accountId: string, signal?: AbortSignal): Promise<Set<string>> {
  const ids = new Set<string>()
  let offset = 0
  while (true) {
    const query = new URLSearchParams({ idsOnly: 'true', offset: String(offset), pageSize: '1000' })
    const response = await fetch(`/api/leads/saved?${query}`, { cache: 'no-store', signal })
    const page = await response.json() as Partial<Pick<SavedLeadsPage, 'accountId' | 'pagination'>> & {
      ids?: string[]
      error?: string
    }
    if (!response.ok || !page.accountId || !Array.isArray(page.ids) || !page.pagination) {
      throw new Error(page.error || 'Could not load your saved leads.')
    }
    if (page.accountId !== accountId) throw new Error('Your account changed. Refresh and try again.')
    for (const id of page.ids) {
      if (!id || typeof id !== 'string') throw new Error('Could not load your saved leads.')
      ids.add(id)
    }
    const { hasMore, nextOffset, total } = page.pagination
    if (!Number.isSafeInteger(total) || nextOffset !== offset + page.ids.length ||
      hasMore !== (nextOffset < total) || (hasMore && nextOffset <= offset)) {
      throw new Error('Could not load your saved leads.')
    }
    if (!hasMore) return ids
    offset = nextOffset
  }
}

export async function fetchSavedLeadsByIds(accountId: string, ids: string[]): Promise<Lead[]> {
  const leads = new Map<string, Lead>()
  for (let offset = 0; offset < ids.length; offset += SAVED_ID_BATCH_SIZE) {
    const query = new URLSearchParams()
    for (const id of ids.slice(offset, offset + SAVED_ID_BATCH_SIZE)) query.append('id', id)
    const page = await fetchSavedLeads(query)
    if (page.accountId !== accountId) throw new Error('Your account changed. Refresh and try again.')
    for (const lead of page.leads) leads.set(lead.id, lead)
  }
  return ids.flatMap((id) => {
    const lead = leads.get(id)
    return lead ? [lead] : []
  })
}

export type SavedNoteDraft = { notes: string; state: 'saving' | 'failed' }

// Provider IDs can appear in more than one account, or be saved again after deletion.
export function savedNoteKey(lead: Pick<Lead, 'id' | 'userId' | 'createdAt'>): string {
  return JSON.stringify([lead.userId, lead.id, lead.createdAt])
}

export async function persistSavedLeadNote(
  db: SupabaseClient,
  lead: Pick<Lead, 'id' | 'userId' | 'createdAt'>,
  notes: string,
): Promise<void> {
  const { data: auth, error: authError } = await db.auth.getUser()
  if (authError || !lead.userId || !lead.id || auth.user?.id !== lead.userId) {
    throw new Error('Could not verify the saved lead owner.')
  }

  // A plain UPDATE can succeed with zero matches after a deletion in another tab.
  const update = db.from('leads')
    .update({ notes })
    .eq('id', lead.id)
    .eq('user_id', lead.userId)
  // A new save of the same provider ID should not inherit a stale tab's edit.
  if (lead.createdAt) update.eq('created_at', lead.createdAt)
  const { data, error } = await update.select('id,user_id').single()
  if (error || data?.id !== lead.id || data.user_id !== lead.userId) {
    throw new Error('Could not confirm the note was saved.')
  }
}

export function readDemoSavedLeads(): Lead[] {
  try {
    const leads: unknown = JSON.parse(localStorage.getItem(DEMO_STORAGE_KEY) ?? '[]')
    return Array.isArray(leads) ? leads : []
  } catch {
    return []
  }
}

export function writeDemoSavedLeads(leads: Lead[]): void {
  try {
    localStorage.setItem(DEMO_STORAGE_KEY, JSON.stringify(leads.slice(0, SAVED_PAGE_SIZE)))
  } catch { /* unavailable in private mode */ }
}
