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
