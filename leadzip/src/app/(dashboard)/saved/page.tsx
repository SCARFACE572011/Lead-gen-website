'use client'

import { useState, useEffect, useCallback, useRef, type ReactNode } from 'react'
import {
  Search,
  Download,
  Trash2,
  X,
  ChevronDown,
  ChevronRight,
  BookmarkX,
  Plug,
  CheckCircle2,
  AlertCircle,
  RefreshCw,
  List as ListIcon,
  Columns3,
} from 'lucide-react'
import { toast } from 'sonner'
import { Lead, LeadStatus, PipelineStage, PIPELINE_STAGES } from '@/types/lead'
import { exportAllSavedLeadsCsv, exportReturnedLeadsCsv, LeadBulkActionError } from '@/lib/leadBulkActions'
import { FollowUpUpdateError, updateLeadFollowUp } from '@/lib/leadFollowUpClient'
import { cn } from '@/lib/utils'
import { createClient, isSupabaseConfigured } from '@/lib/supabase/client'
import {
  fetchSavedLeadsByIds, fetchSavedLeadsPage, persistSavedLeadNote, readDemoSavedLeads,
  savedNoteKey, writeDemoSavedLeads, type SavedNoteDraft,
} from '@/lib/savedLeadClient'
import { savedLeadIdFromHash, savedPageOffset } from '@/lib/savedLeadLink'
import { isOverturePilotUi } from '@/lib/providers/overturePilotCoverage'
import PipelineBoard, { LeadStageSelect, SavedWebsiteBadge } from '@/components/leads/PipelineBoard'
import FollowUpControl from '@/components/leads/FollowUpControl'
import ProposalModal from '@/components/leads/ProposalModal'
import { SavedLeadDetails } from '@/components/leads/SavedLeadDetails'

const VIEW_KEY = 'leadzip_saved_view'
// Device-local stage moves, kept only while the pipeline migration is pending.
// Shape: { [leadId]: PipelineStage }
const STAGE_KEY = 'leadzip_pipeline_stages'
const useServerSavedLeads = isSupabaseConfigured()
const catalogMode = isOverturePilotUi()

async function currentUserId(): Promise<string> {
  const { data: { user } } = await createClient().auth.getUser()
  if (!user) throw new Error('Not signed in')
  return user.id
}

type SavedView = 'list' | 'board'
type DetailSelection = { id: string; linked: boolean; issue?: 'missing' | 'error' }

function clearSavedLeadHash() {
  const { hash, pathname, search } = window.location
  if (savedLeadIdFromHash(hash) !== null) window.history.replaceState(null, '', pathname + search)
}

type SortOption = 'score' | 'date' | 'category' | 'rating' | 'name'
type StatusFilter = 'all' | LeadStatus

const STATUS_OPTIONS: { value: StatusFilter; label: string }[] = [
  { value: 'all', label: 'All statuses' },
  { value: 'new', label: 'New' },
  { value: 'contacted', label: 'Contacted' },
  { value: 'interested', label: 'Interested' },
  { value: 'not_interested', label: 'Not Interested' },
  { value: 'follow_up', label: 'Follow Up' },
  { value: 'converted', label: 'Converted' },
]

const SORT_OPTIONS: { value: SortOption; label: string }[] = [
  { value: 'score', label: 'Score' },
  { value: 'date', label: 'Date saved' },
  { value: 'name', label: 'Name' },
  { value: 'category', label: 'Category' },
  { value: 'rating', label: 'Rating' },
]

// Null-safe read of the pending-migration stage map: missing, empty, corrupt or
// hand-edited values all collapse to an empty map instead of throwing.
function readStageOverrides(accountId: string): Record<string, PipelineStage> {
  try {
    const raw = localStorage.getItem(`${STAGE_KEY}:${accountId}`)
    if (!raw) return {}
    const parsed: unknown = JSON.parse(raw)
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {}
    const valid: Record<string, PipelineStage> = {}
    for (const [id, stage] of Object.entries(parsed as Record<string, unknown>)) {
      if (typeof stage === 'string' && (PIPELINE_STAGES as string[]).includes(stage)) {
        valid[id] = stage as PipelineStage
      }
    }
    return valid
  } catch {
    return {}
  }
}

// Writes the whole map, dropping the key entirely once nothing is left to replay.
function writeStageOverrides(accountId: string, map: Record<string, PipelineStage>) {
  const key = `${STAGE_KEY}:${accountId}`
  try {
    if (Object.keys(map).length === 0) {
      localStorage.removeItem(key)
      return
    }
    localStorage.setItem(key, JSON.stringify(map))
  } catch { /* non-fatal */ }
}

// Export failures split in two: the server writes messages meant for customers,
// while anything else is a raw browser failure (a connection dropped part way
// through the download, for example). Those get logged and replaced with a
// short line, never shown as "Failed to fetch".
function exportErrorMessage(error: unknown): string {
  if (error instanceof LeadBulkActionError) return error.message
  console.error('[saved] export failed', error)
  return 'Export did not finish. Please check your connection and try again.'
}

function writeStageOverride(accountId: string, id: string, stage: PipelineStage) {
  const map = readStageOverrides(accountId)
  map[id] = stage
  writeStageOverrides(accountId, map)
}

function SavedLeadBadge({ lead }: { lead: Lead }) {
  if (lead.listingSource === 'overture_places') return <SavedWebsiteBadge lead={lead} />
  const score = lead.leadScore
  const color =
    score >= 80
      ? 'bg-signal-50 text-signal border-signal/20'
      : score >= 50
        ? 'bg-amber-50 text-amber-700 border-amber-200'
        : 'bg-paper-2 text-stone border-sand'
  return (
    <span className={cn('inline-flex items-center px-2 py-0.5 rounded-md text-xs font-mono font-semibold border', color)}>
      {score}
    </span>
  )
}

type LeadRowProps = {
  lead: Lead
  selected: boolean
  onSelect: (id: string, checked: boolean) => void
  onOpenDetails: (id: string) => void
  onStageChange: (id: string, stage: PipelineStage) => void
  followUp: ReactNode
}

function LeadRow({ lead, selected, onSelect, onOpenDetails, onStageChange, followUp }: LeadRowProps) {
  return (
    <tr className={cn('border-b border-sand last:border-0', selected && 'bg-signal-50')}>
      <td className="px-3 py-2">
        <LeadCheckbox label={`Select ${lead.businessName}`} checked={selected} onChange={(checked) => onSelect(lead.id, checked)} />
      </td>
      <td className="min-w-0 px-3 py-2">
        <LeadName lead={lead} onOpenDetails={onOpenDetails} />
      </td>
      <td className="px-3 py-2"><LeadStageSelect lead={lead} onChange={onStageChange} /></td>
      <td className="px-3 py-2">{followUp}</td>
      <td className="px-3 py-2"><SavedLeadBadge lead={lead} /></td>
    </tr>
  )
}

function LeadCheckbox({ label, checked, onChange }: { label: string; checked: boolean; onChange: (checked: boolean) => void }) {
  return (
    <label className="inline-flex min-h-11 min-w-11 cursor-pointer items-center justify-center">
      <input
        type="checkbox"
        aria-label={label}
        checked={checked}
        onChange={(event) => onChange(event.target.checked)}
        className="focus-signal size-4 rounded border-sand accent-signal"
      />
    </label>
  )
}

function LeadName({ lead, onOpenDetails, showBadge = false }: { lead: Lead; onOpenDetails: (id: string) => void; showBadge?: boolean }) {
  const location = [lead.city, lead.state].filter(Boolean).join(', ')
  return (
    <button
      type="button"
      onClick={() => onOpenDetails(lead.id)}
      className="focus-signal flex min-h-11 w-full min-w-0 items-center gap-2 rounded-md text-left text-sm hover:text-signal"
    >
      <span className="min-w-0 flex-1">
        <span className="block break-words font-semibold">{lead.businessName}</span>
        {(location || lead.category) && <span className="mt-0.5 block break-words text-xs text-stone">{[location, lead.category].filter(Boolean).join(' · ')}</span>}
      </span>
      {showBadge && <SavedLeadBadge lead={lead} />}
      <ChevronRight className="size-4 shrink-0 text-stone" aria-hidden="true" />
    </button>
  )
}

function MobileLeadRow({ lead, selected, onSelect, onOpenDetails, onStageChange, followUp }: LeadRowProps) {
  return (
    <li className={cn('p-3', selected && 'bg-signal-50')}>
      <div className="flex min-w-0 items-center gap-1">
        <LeadCheckbox label={`Select ${lead.businessName}`} checked={selected} onChange={(checked) => onSelect(lead.id, checked)} />
        <LeadName lead={lead} onOpenDetails={onOpenDetails} showBadge />
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 pl-3 sm:pl-12">
        <LeadStageSelect lead={lead} onChange={onStageChange} />
        {followUp}
      </div>
    </li>
  )
}

type CrmType = 'hubspot' | 'gohighlevel' | 'pipedrive'
const CRM_LABELS: Record<CrmType, string> = { hubspot: 'HubSpot', gohighlevel: 'GoHighLevel', pipedrive: 'Pipedrive' }

export default function SavedLeadsPage() {
  const [leads, setLeads] = useState<Lead[]>([])
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set())
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all')
  const [searchQuery, setSearchQuery] = useState('')
  const [sortBy, setSortBy] = useState<SortOption>(catalogMode ? 'date' : 'score')
  const [mounted, setMounted] = useState(false)
  const [loading, setLoading] = useState(true)
  const [loadingMore, setLoadingMore] = useState(false)
  const [loadError, setLoadError] = useState(false)
  const [totalLeads, setTotalLeads] = useState(0)
  const [hasMore, setHasMore] = useState(false)
  const accountIdRef = useRef<string | null>(null)
  const [confirmingBulkDelete, setConfirmingBulkDelete] = useState(false)
  const [view, setView] = useState<SavedView>('list')
  const [detail, setDetail] = useState<DetailSelection | null>(null)
  const [noteDrafts, setNoteDrafts] = useState<Record<string, SavedNoteDraft>>({})
  const listHeading = useRef<HTMLHeadingElement>(null)
  const extraIds = useRef(new Set<string>())
  const [proposalLead, setProposalLead] = useState<Lead | null>(null)
  const [pipelineMigrationNeeded, setPipelineMigrationNeeded] = useState(false)
  const [connectedCrms, setConnectedCrms] = useState<CrmType[]>([])
  const [crmModal, setCrmModal] = useState(false)
  const [pushingCrm, setPushingCrm] = useState<CrmType | null>(null)
  const [pushResult, setPushResult] = useState<{ succeeded: number; failed: number; errors: string[] } | null>(null)

  useEffect(() => {
    if (useServerSavedLeads) {
      fetch('/api/integrations')
        .then(r => r.json())
        .then(d => setConnectedCrms((d.integrations ?? [])
          .filter((i: { requiresReconnect?: boolean }) => !i.requiresReconnect)
          .map((i: { crm_type: CrmType }) => i.crm_type)))
        .catch(() => {})
    }
  }, [])

  const stageFlushRunning = useRef(false)

  // One-time catch-up after the migration finally runs: push the stage moves
  // this device kept while the column was missing, then drop the map so it can
  // never replay. Never blocks the board and never throws.
  const flushStageOverrides = useCallback(async (accountId: string, loaded: Lead[]) => {
    if (stageFlushRunning.current) return
    stageFlushRunning.current = true
    try {
      const overrides = readStageOverrides(accountId)
      const pending: Record<string, PipelineStage> = {}

      for (const [id, stage] of Object.entries(overrides)) {
        const lead = loaded.find((l) => l.id === id)
        // With paginated saved leads an override can belong to a page that has
        // not loaded yet. Preserve it until that lead is seen; a non-default
        // server value still wins once its page arrives.
        if (!lead) continue
        if ((lead.pipelineStage ?? 'new') !== 'new' || stage === 'new') continue
        pending[id] = stage
      }

      const migrated: Record<string, PipelineStage> = {}
      const failed: Record<string, PipelineStage> = {}

      if (Object.keys(pending).length > 0 && await currentUserId() !== accountId) return
      for (const [id, stage] of Object.entries(pending)) {
        try {
          const res = await fetch('/api/leads/pipeline', {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ leadId: id, stage }),
          })
          if (res.ok) {
            migrated[id] = stage
          } else if (res.status !== 404) {
            // 404 means the lead is gone or not ours, so it can never flush.
            // Anything else may be transient, so keep it for the next load.
            failed[id] = stage
          }
        } catch {
          failed[id] = stage
        }
      }

      const unloaded = Object.fromEntries(
        Object.entries(overrides).filter(([id]) => !loaded.some((lead) => lead.id === id))
      ) as Record<string, PipelineStage>
      // Keep transient failures plus overrides whose page has not loaded yet.
      writeStageOverrides(accountId, { ...unloaded, ...failed })

      if (accountIdRef.current === accountId && Object.keys(migrated).length > 0) {
        setLeads((prev) =>
          prev.map((l) => (migrated[l.id] ? { ...l, pipelineStage: migrated[l.id] } : l))
        )
        toast.success('Restored your saved pipeline stages')
      }
    } catch {
      // Non-fatal: the overrides stay on disk for the next load
    } finally {
      stageFlushRunning.current = false
    }
  }, [])

  const loadLeads = useCallback(async (offset = 0, append = false) => {
    if (append) setLoadingMore(true)
    else {
      setLoading(true)
      setLoadError(false)
    }
    try {
      if (!useServerSavedLeads) {
        const localLeads = readDemoSavedLeads()
        setLeads(localLeads)
        setTotalLeads(localLeads.length)
        return
      }

      const data = await fetchSavedLeadsPage(offset)
      if (append && accountIdRef.current !== data.accountId) {
        accountIdRef.current = null
        setLeads([])
        setSelectedIds(new Set())
        setTotalLeads(0)
        setHasMore(false)
        setLoadError(true)
        return
      }

      accountIdRef.current = data.accountId
      if (!append) {
        setSelectedIds(new Set())
        extraIds.current.clear()
      }
      for (const row of data.leads) extraIds.current.delete(row.id)
      const migrationNeeded = data.pipelineMigrationNeeded
      setPipelineMigrationNeeded(migrationNeeded)
      const stageOverrides = migrationNeeded ? readStageOverrides(data.accountId) : {}
      const mapped = data.leads.map((lead) => ({
        ...lead,
        pipelineStage: migrationNeeded
          ? stageOverrides[lead.id] ?? 'new'
          : lead.pipelineStage ?? 'new',
      }))

      setLeads((previous) => append
        ? [...previous, ...mapped.filter((lead) => !previous.some((item) => item.id === lead.id))]
        : mapped)
      setTotalLeads(data.pagination.total)
      setHasMore(data.pagination.hasMore)

      if (!migrationNeeded) void flushStageOverrides(data.accountId, mapped)
    } catch {
      if (append) {
        toast.error('Could not load more leads. Please retry.')
        return
      }
      accountIdRef.current = null
      setLeads([])
      setSelectedIds(new Set())
      setTotalLeads(0)
      setHasMore(false)
      setLoadError(true)
    } finally {
      if (append) setLoadingMore(false)
      else setLoading(false)
    }
  }, [flushStageOverrides])

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setMounted(true)
    try {
      const savedView = localStorage.getItem(VIEW_KEY)
      if (savedView === 'board' || savedView === 'list') {
        setView(savedView)
      }
    } catch { /* non-fatal */ }
    const readSelection = () => {
      const id = savedLeadIdFromHash(window.location.hash)
      setDetail(id === null ? null : { id, linked: true })
    }
    readSelection()
    window.addEventListener('hashchange', readSelection)
    loadLeads()
    return () => window.removeEventListener('hashchange', readSelection)
  }, [loadLeads])

  const detailLead = detail ? leads.find((lead) => lead.id === detail.id) : undefined
  const linkedMissing = detail?.linked && !detailLead && !loading && !loadError
  const lookupId = linkedMissing && hasMore && !detail.issue ? detail.id : null

  // New saves are already on page one. A bookmarked older save needs at most
  // one extra request using the same authenticated endpoint and account.
  useEffect(() => {
    const accountId = accountIdRef.current
    if (!lookupId || !accountId) return
    let cancelled = false
    const reportIssue = (issue: 'missing' | 'error') => {
      setDetail((current) => current?.linked && current.id === lookupId ? { ...current, issue } : current)
    }
    fetchSavedLeadsByIds(accountId, [lookupId]).then(([lead]) => {
      if (cancelled || accountIdRef.current !== accountId) return
      if (!lead || lead.userId !== accountId) return reportIssue('missing')
      if (pipelineMigrationNeeded) lead.pipelineStage = readStageOverrides(accountId)[lead.id] ?? 'new'
      extraIds.current.add(lead.id)
      setLeads((previous) => previous.some((row) => row.id === lead.id) ? previous : [...previous, lead])
    }).catch(() => {
      if (!cancelled && accountIdRef.current === accountId) reportIssue('error')
    })
    return () => { cancelled = true }
  }, [lookupId, pipelineMigrationNeeded])

  const closeDetails = () => {
    if (detail?.linked) clearSavedLeadHash()
    setDetail(null)
  }

  const openDetails = (id: string) => {
    if (detail?.linked) clearSavedLeadHash()
    setDetail({ id, linked: false })
  }

  const switchView = (v: SavedView) => {
    setView(v)
    try { localStorage.setItem(VIEW_KEY, v) } catch { /* non-fatal */ }
  }

  const saveToStorage = useCallback((updated: Lead[]) => {
    if (!useServerSavedLeads) writeDemoSavedLeads(updated)
    setLeads(updated)
  }, [])

  const patchLead = useCallback((id: string, accountId: string | null, change: (lead: Lead) => Lead) => {
    setLeads((previous) => {
      const updated = previous.map((lead) => (
        lead.id === id && (!useServerSavedLeads || accountId === lead.userId) ? change(lead) : lead
      ))
      if (!useServerSavedLeads) writeDemoSavedLeads(updated)
      return updated
    })
  }, [])

  function followUpControl(lead: Lead) {
    const closed = ['converted', 'not_interested'].includes(lead.status) ||
      lead.pipelineStage === 'won' || lead.pipelineStage === 'lost'
    if ((!lead.followUpDueOn && closed) ||
      (useServerSavedLeads && (lead.followUpDueOn === undefined || lead.followUpRevision === undefined))) return null
    const accountId = lead.userId ?? null
    return (
      <FollowUpControl
        key={accountId}
        leadId={lead.id}
        businessName={lead.businessName}
        dueOn={lead.followUpDueOn}
        revision={lead.followUpRevision}
        accountId={accountId}
        onChange={({ dueOn, revision }) => patchLead(lead.id, accountId, (current) => ({
          ...current, followUpDueOn: dueOn, followUpRevision: revision,
        }))}
        saveLocally={useServerSavedLeads ? undefined : (dueOn) => ({
          id: lead.id, dueOn, revision: window.crypto.randomUUID(),
        })}
      />
    )
  }

  const handleStatusChange = async (id: string, status: LeadStatus) => {
    const before = leads.find((lead) => lead.id === id)
    if (!before) return
    const accountId = before.userId ?? null
    patchLead(id, accountId, (lead) => ({ ...lead, status }))

    if (useServerSavedLeads) {
      try {
        const supabase = createClient()
        const userId = await currentUserId()
        const { error } = await supabase
          .from('leads')
          .update({ status })
          .eq('id', id)
          .eq('user_id', userId)
        if (error) throw error
      } catch {
        // Persisting the status failed — roll back so the row doesn't quietly
        // revert on the next load
        patchLead(id, accountId, (lead) => (lead.status === status ? { ...lead, status: before.status } : lead))
        toast.error('Failed to update status')
      }
    }
  }

  const handleNotesChange = async (id: string, notes: string) => {
    const before = leads.find((lead) => lead.id === id)
    if (!before) return
    const accountId = before.userId ?? null
    if (!useServerSavedLeads) {
      patchLead(id, accountId, (lead) => ({ ...lead, notes }))
      return
    }

    // Keep an unconfirmed edit in memory even if the sheet closes during the request.
    const key = savedNoteKey(before)
    if (noteDrafts[key]?.state === 'saving') return
    const pending: SavedNoteDraft = { notes, state: 'saving' }
    setNoteDrafts((current) => ({ ...current, [key]: pending }))
    try {
      if (accountIdRef.current !== accountId) throw new Error('Account changed')
      await persistSavedLeadNote(createClient(), before, notes)
    } catch {
      setNoteDrafts((current) => current[key] === pending
        ? { ...current, [key]: { notes, state: 'failed' } } : current)
      if (accountIdRef.current === accountId) toast.error('Could not save the note. Your draft is in lead details.')
      return
    }

    setNoteDrafts((current) => {
      if (current[key] !== pending) return current
      const next = { ...current }
      delete next[key]
      return next
    })
    if (accountIdRef.current !== accountId) return
    patchLead(id, accountId, (lead) => lead.createdAt === before.createdAt && lead.notes === before.notes
      ? { ...lead, notes } : lead)
  }

  const handleStageChange = async (id: string, stage: PipelineStage) => {
    const before = leads.find((lead) => lead.id === id)
    if (!before) return
    const ownerId = before.userId ?? null
    const stageUpdatedAt = new Date().toISOString()
    patchLead(id, ownerId, (lead) => ({ ...lead, pipelineStage: stage, stageUpdatedAt }))

    if (!useServerSavedLeads) return
    try {
      const res = await fetch('/api/leads/pipeline', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ leadId: id, stage }),
      })
      if (!res.ok) {
        const data = await res.json().catch(() => ({}))
        const accountId = accountIdRef.current
        if (data?.migrationRequired && accountId) {
          // Column not migrated yet: keep the move on this device so it survives
          // a reload, and surface the banner.
          writeStageOverride(accountId, id, stage)
          setPipelineMigrationNeeded(true)
          return
        }
        throw new Error(data?.error ?? 'Stage update failed')
      }
    } catch {
      patchLead(id, ownerId, (lead) => (lead.stageUpdatedAt === stageUpdatedAt
        ? { ...lead, pipelineStage: before.pipelineStage, stageUpdatedAt: before.stageUpdatedAt }
        : lead))
      toast.error('Failed to move lead')
    }
  }

  const restoreLead = useCallback(async (lead: Lead) => {
    const writeLocal = (next: Lead[]) => {
      if (!useServerSavedLeads) writeDemoSavedLeads(next)
      return next
    }

    const accountId = lead.userId ?? null
    if (useServerSavedLeads && accountIdRef.current !== accountId) return
    setLeads((prev) => writeLocal([lead, ...prev.filter((l) => l.id !== lead.id)]))

    if (!useServerSavedLeads) {
      setTotalLeads((previous) => previous + 1)
      return
    }

    // The total only moves once the server confirms the row is back, otherwise
    // the count on screen drifts away from what the customer actually has.
    try {
      const res = await fetch('/api/leads/save', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ lead }),
      })
      const data: { insertedCount?: number; error?: string } = await res
        .json()
        .catch(() => ({}))
      if (!res.ok) throw new Error(data.error || `save responded ${res.status}`)
      // An older response without the count still means "accepted", so treat a
      // missing field as one row rather than losing the increment.
      const inserted = typeof data.insertedCount === 'number' ? data.insertedCount : 1
      if (inserted > 0) {
        extraIds.current.delete(lead.id)
        setTotalLeads((previous) => previous + 1)
      }
      if (accountId && lead.followUpDueOn !== undefined) {
        let followUpDueOn: string | null | undefined = null
        let followUpRevision: string | null | undefined = null
        try {
          if (inserted === 0) {
            const [existing] = await fetchSavedLeadsByIds(accountId, [lead.id])
            followUpDueOn = existing?.followUpDueOn
            followUpRevision = existing?.followUpRevision
          } else if (lead.followUpDueOn) {
            const restored = await updateLeadFollowUp(accountId, lead.id, lead.followUpDueOn, null)
            followUpDueOn = restored.dueOn
            followUpRevision = restored.revision
          }
        } catch (error) {
          if (error instanceof FollowUpUpdateError && error.latest) {
            followUpDueOn = error.latest.dueOn
            followUpRevision = error.latest.revision
          } else {
            toast.error('Lead restored. Could not restore its follow-up date.')
          }
        }
        patchLead(lead.id, accountId, (current) => (current.followUpRevision === lead.followUpRevision
          ? { ...current, followUpDueOn, followUpRevision }
          : current))
      }
    } catch (error) {
      console.error('[saved] undo restore failed', error)
      setLeads((prev) => writeLocal(prev.filter((l) => l.id !== lead.id)))
      toast.error('Could not restore that lead. Please try again.')
    }
  }, [patchLead])

  const handleDelete = async (id: string) => {
    const removed = leads.find((l) => l.id === id)
    const snapshot = leads
    saveToStorage(leads.filter((l) => l.id !== id))
    setSelectedIds((prev) => { const s = new Set(prev); s.delete(id); return s })

    if (useServerSavedLeads) {
      try {
        const supabase = createClient()
        const userId = await currentUserId()
        const { error } = await supabase
          .from('leads')
          .delete()
          .eq('id', id)
          .eq('user_id', userId)
        if (error) throw error
      } catch {
        // Persisting the delete failed — roll back so the row doesn't reappear
        // out of sync on the next load
        saveToStorage(snapshot)
        toast.error('Failed to delete lead')
        return
      }
    }

    setTotalLeads((previous) => Math.max(0, previous - 1))
    toast.success('Lead deleted', removed ? {
      action: { label: 'Undo', onClick: () => restoreLead(removed) },
    } : undefined)
  }

  const handleBulkDelete = async () => {
    const ids = Array.from(selectedIds)
    if (ids.length === 0) return
    const count = ids.length
    const snapshot = leads
    saveToStorage(leads.filter((l) => !selectedIds.has(l.id)))
    setSelectedIds(new Set())
    setConfirmingBulkDelete(false)

    if (useServerSavedLeads) {
      try {
        const supabase = createClient()
        const userId = await currentUserId()
        const { error } = await supabase
          .from('leads')
          .delete()
          .in('id', ids)
          .eq('user_id', userId)
        if (error) throw error
      } catch {
        // Persisting the deletes failed — roll back the whole batch
        saveToStorage(snapshot)
        toast.error('Failed to delete leads')
        return
      }
    }

    setTotalLeads((previous) => Math.max(0, previous - count))
    toast.success(`${count} lead${count !== 1 ? 's' : ''} deleted`)
  }

  const handlePushToCrm = async (crm: CrmType) => {
    setPushingCrm(crm)
    setPushResult(null)
    const sel = leads.filter(l => selectedIds.has(l.id))
    const payload = sel.map(l => ({
      businessName: l.businessName,
      email: l.email,
      phone: l.phone,
      website: l.website,
      address: l.address,
      city: l.city,
      state: l.state,
      zipCode: l.zipCode,
      category: l.category,
    }))
    try {
      const res = await fetch(`/api/integrations/${crm}/export`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ leads: payload }),
      })
      const data = await res.json()
      if (!res.ok) {
        setPushResult({
          succeeded: 0,
          failed: sel.length,
          errors: [data.error ?? 'CRM export failed — please try again'],
        })
        return
      }
      setPushResult({ succeeded: data.succeeded ?? 0, failed: data.failed ?? 0, errors: data.errors ?? [] })
    } catch {
      setPushResult({ succeeded: 0, failed: sel.length, errors: ['Network error — please try again'] })
    } finally {
      setPushingCrm(null)
    }
  }

  const handleSelect = (id: string, checked: boolean) => {
    setSelectedIds((prev) => {
      const s = new Set(prev)
      if (checked) { s.add(id) } else { s.delete(id) }
      return s
    })
  }

  const handleSelectAll = (checked: boolean) => {
    setSelectedIds(checked ? new Set(filtered.map((l) => l.id)) : new Set())
    setConfirmingBulkDelete(false)
  }

  const handleExportAll = async () => {
    if (totalLeads === 0) return
    try {
      const options = { filename: `leadzipp-saved-${Date.now()}` }
      const result = useServerSavedLeads
        ? await exportAllSavedLeadsCsv(options)
        : await exportReturnedLeadsCsv(leads, options)
      toast.success(`Exported ${result.exportedCount} lead${result.exportedCount !== 1 ? 's' : ''}`)
      if (result.planCapped && result.upgradeNotice) toast.info(result.upgradeNotice)
    } catch (error) {
      toast.error(exportErrorMessage(error))
    }
  }

  const handleExportSelected = async () => {
    const sel = leads.filter((l) => selectedIds.has(l.id))
    if (sel.length === 0) return
    try {
      const result = await exportReturnedLeadsCsv(sel, {
        filename: `leadzipp-selected-${Date.now()}`,
      })
      toast.success(`Exported ${result.exportedCount} lead${result.exportedCount !== 1 ? 's' : ''}`)
      if (result.planCapped && result.upgradeNotice) toast.info(result.upgradeNotice)
      if (result.requestCapped) {
        toast.info('This selection was very large, so the first 2,000 leads were exported. Split it into smaller selections for the rest.')
      }
    } catch (error) {
      toast.error(exportErrorMessage(error))
    }
  }

  const hasCatalogRows = leads.some(lead => lead.listingSource === 'overture_places')
  const hasLegacyRows = leads.some(lead => lead.listingSource !== 'overture_places')
  const sortOptions = catalogMode && !hasLegacyRows
    ? SORT_OPTIONS.filter(option => option.value === sortBy || (option.value !== 'score' && option.value !== 'rating'))
    : SORT_OPTIONS

  const filtered = leads
    .filter((l) => {
      if (statusFilter !== 'all' && l.status !== statusFilter) return false
      if (searchQuery) {
        const q = searchQuery.toLowerCase()
        return (
          l.businessName.toLowerCase().includes(q) ||
          l.category.toLowerCase().includes(q) ||
          l.city.toLowerCase().includes(q) ||
          l.phone?.includes(q)
        )
      }
      return true
    })
    .sort((a, b) => {
      switch (sortBy) {
        case 'score': return b.leadScore - a.leadScore
        case 'date': return (b.savedAt ?? '').localeCompare(a.savedAt ?? '')
        case 'name': return a.businessName.localeCompare(b.businessName)
        case 'category': return a.category.localeCompare(b.category)
        case 'rating': return (b.rating ?? 0) - (a.rating ?? 0)
        default: return 0
      }
    })

  const allSelected = filtered.length > 0 && filtered.every((l) => selectedIds.has(l.id))
  const someSelected = selectedIds.size > 0

  function rowProps(lead: Lead): LeadRowProps {
    return {
      lead,
      selected: selectedIds.has(lead.id),
      onSelect: handleSelect,
      onOpenDetails: openDetails,
      onStageChange: handleStageChange,
      followUp: followUpControl(lead),
    }
  }

  if (!mounted) return null

  return (
    <div className="mx-auto max-w-7xl">
        <header className="mb-5 flex flex-wrap items-center justify-between gap-x-3 gap-y-2 sm:mb-7">
          <div className="min-w-0">
            <h1 ref={listHeading} tabIndex={-1} className="focus-signal font-display text-2xl font-extrabold tracking-tight text-ink sm:text-[2rem]">Saved Leads</h1>
            <p className="mt-0.5 text-sm text-stone">{totalLeads.toLocaleString()} {totalLeads === 1 ? 'saved lead' : 'saved leads'}</p>
          </div>
          <button
            onClick={handleExportAll}
            disabled={totalLeads === 0}
            className="focus-signal inline-flex min-h-11 shrink-0 items-center gap-2 rounded-full border border-sand bg-card px-4 text-sm font-semibold text-ink hover:bg-paper-2 disabled:cursor-not-allowed disabled:opacity-40"
          >
            <Download className="w-4 h-4" />
            Export all
          </button>
        </header>

        {linkedMissing && (
          <div role="status" className="mb-4 flex flex-wrap items-center gap-x-4 gap-y-1 rounded-xl border border-sand bg-card px-4 py-2 text-sm text-ink-soft">
            <span className="mr-auto">
              {lookupId ? 'Opening your saved lead…' : detail.issue === 'error'
                ? 'We couldn’t load that lead. Your saved list is still available.'
                : 'That lead isn’t in your saved list. It may have been removed or saved under another account.'}
            </span>
            {detail.issue === 'error' && (
              <button type="button" onClick={() => setDetail({ id: detail.id, linked: true })} className="focus-signal min-h-11 font-semibold text-signal underline underline-offset-4">Retry</button>
            )}
            <button type="button" onClick={() => { closeDetails(); listHeading.current?.focus() }} className="focus-signal min-h-11 font-semibold text-forest underline underline-offset-4">
              {lookupId ? 'Cancel' : 'Dismiss'}
            </button>
          </div>
        )}

        {someSelected && (
          <div className="mb-4 flex flex-wrap items-center gap-2 bg-signal text-white px-4 py-3 rounded-2xl">
            <span className="text-sm font-medium"><span className="font-mono">{selectedIds.size}</span> lead{selectedIds.size !== 1 ? 's' : ''} selected</span>
            <button
              onClick={handleExportSelected}
              className="inline-flex items-center gap-2 bg-white/20 hover:bg-white/30 text-white text-sm font-medium px-3 py-1.5 rounded-lg transition-colors sm:ml-auto"
            >
              <Download className="w-4 h-4" />
              Export Selected
            </button>
            {connectedCrms.length > 0 && (
              <div className="relative">
                <button
                  onClick={() => { setCrmModal(o => !o); setPushResult(null) }}
                  className="inline-flex items-center gap-2 bg-white/20 hover:bg-white/30 text-white text-sm font-medium px-3 py-1.5 rounded-lg transition-colors"
                >
                  <Plug className="w-4 h-4" />
                  Push to CRM
                </button>
                {crmModal && (
                  <div className="absolute right-0 top-full mt-1 bg-card rounded-xl shadow-lg border border-sand p-3 z-20 min-w-[220px]">
                    {pushResult ? (
                      <div className="space-y-2">
                        <div className={cn('flex items-center gap-2 text-sm font-medium', pushResult.failed === 0 ? 'text-forest' : 'text-amber-600')}>
                          {pushResult.failed === 0 ? <CheckCircle2 className="w-4 h-4" /> : <AlertCircle className="w-4 h-4" />}
                          <span className="font-mono">{pushResult.succeeded}</span> pushed{pushResult.failed > 0 ? `, ${pushResult.failed} failed` : ''}
                        </div>
                        {pushResult.errors.slice(0, 3).map((e, i) => (
                          <p key={i} className="max-w-xs break-words text-xs text-red-600">{e}</p>
                        ))}
                        <button onClick={() => { setCrmModal(false); setPushResult(null) }} className="text-xs text-stone hover:text-ink mt-1">Close</button>
                      </div>
                    ) : (
                      <div className="space-y-1">
                        <p className="readout text-stone mb-2">Choose CRM</p>
                        {connectedCrms.map(crm => (
                          <button
                            key={crm}
                            onClick={() => handlePushToCrm(crm)}
                            disabled={pushingCrm !== null}
                            className="w-full text-left text-sm px-3 py-2 rounded-lg hover:bg-signal-50/60 text-ink-soft disabled:opacity-50 transition-colors"
                          >
                            {pushingCrm === crm ? 'Pushing…' : CRM_LABELS[crm]}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
            {confirmingBulkDelete ? (
              <div className="inline-flex items-center gap-2">
                <button
                  onClick={handleBulkDelete}
                  className="inline-flex items-center gap-2 bg-red-500 hover:bg-red-600 text-white text-sm font-semibold px-3 py-1.5 rounded-lg transition-colors"
                >
                  <Trash2 className="w-4 h-4" />
                  Delete {selectedIds.size}?
                </button>
                <button
                  onClick={() => setConfirmingBulkDelete(false)}
                  className="bg-white/20 hover:bg-white/30 text-white text-sm font-medium px-3 py-1.5 rounded-lg transition-colors"
                >
                  Cancel
                </button>
              </div>
            ) : (
              <button
                onClick={() => setConfirmingBulkDelete(true)}
                className="inline-flex items-center gap-2 bg-red-500/80 hover:bg-red-500 text-white text-sm font-medium px-3 py-1.5 rounded-lg transition-colors"
              >
                <Trash2 className="w-4 h-4" />
                Delete Selected
              </button>
            )}
            <button
              onClick={() => { setSelectedIds(new Set()); setConfirmingBulkDelete(false) }}
              aria-label="Clear selection"
              className="p-1 hover:bg-white/20 rounded-lg transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        <div className="mb-4 flex flex-wrap items-center gap-2 rounded-2xl border border-sand bg-card p-2.5 sm:gap-3 sm:p-3">
          <div className="inline-flex items-center rounded-full border border-sand bg-paper-2 p-0.5" role="group" aria-label="Saved leads view">
            <button
              type="button"
              aria-pressed={view === 'list'}
              onClick={() => switchView('list')}
              className={cn(
                'focus-signal inline-flex min-h-11 items-center gap-1.5 rounded-full px-3 text-sm font-semibold',
                view === 'list' ? 'bg-card text-ink shadow-sm border border-sand' : 'text-stone hover:text-ink'
              )}
            >
              <ListIcon className="w-3.5 h-3.5" />
              List
            </button>
            <button
              type="button"
              aria-pressed={view === 'board'}
              onClick={() => switchView('board')}
              className={cn(
                'focus-signal inline-flex min-h-11 items-center gap-1.5 rounded-full px-3 text-sm font-semibold',
                view === 'board' ? 'bg-card text-ink shadow-sm border border-sand' : 'text-stone hover:text-ink'
              )}
            >
              <Columns3 className="w-3.5 h-3.5" />
              Pipeline
            </button>
          </div>
          <div className="relative min-w-0 basis-full sm:flex-1 sm:basis-40">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-stone" />
            <input
              type="text"
              aria-label="Search saved leads"
              placeholder="Search leads…"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="focus-signal min-h-11 w-full rounded-full border border-sand bg-paper-2 pl-9 pr-3 text-base sm:text-sm"
            />
          </div>
          <div className="grid min-w-0 basis-full grid-cols-2 gap-2 sm:flex sm:basis-auto">
            <select
              aria-label="Filter saved leads by status"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as StatusFilter)}
              className="focus-signal min-h-11 min-w-0 max-w-full rounded-full border border-sand bg-card px-3 text-base text-ink-soft sm:text-sm"
            >
              {STATUS_OPTIONS.map((o) => (
                <option key={o.value} value={o.value}>{o.label}</option>
              ))}
            </select>
            <select
              aria-label="Sort saved leads"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SortOption)}
              className="focus-signal min-h-11 min-w-0 max-w-full rounded-full border border-sand bg-card px-3 text-base text-ink-soft sm:text-sm"
            >
              {sortOptions.map((o) => (
                <option key={o.value} value={o.value}>Sort: {o.label}</option>
              ))}
            </select>
          </div>
          <span className="text-xs text-stone ml-auto">
            {filtered.length.toLocaleString()} shown
          </span>
        </div>

        {useServerSavedLeads && !loading && leads.some((lead) => lead.followUpDueOn === undefined) && (
          <p className="mb-4 rounded-xl border border-sand bg-paper-2 px-4 py-3 text-sm text-ink-soft" role="status">
            Follow-up scheduling is temporarily unavailable.
          </p>
        )}

        {loading ? (
          <div className="bg-card border border-sand rounded-2xl overflow-hidden">
            <div className="divide-y divide-sand">
              {Array.from({ length: 6 }).map((_, i) => (
                <div key={i} className="flex items-center gap-4 px-4 py-4">
                  <div className="h-4 w-4 shrink-0 rounded bg-paper-2 animate-pulse" />
                  <div className="flex-1 space-y-2">
                    <div className="h-3.5 w-40 max-w-full rounded bg-paper-2 animate-pulse" />
                    <div className="h-3 w-24 rounded bg-paper-2 animate-pulse" />
                  </div>
                  <div className="hidden sm:block h-6 w-16 rounded-md bg-paper-2 animate-pulse" />
                  <div className="h-6 w-10 rounded-md bg-paper-2 animate-pulse" />
                </div>
              ))}
            </div>
          </div>
        ) : loadError ? (
          <div className="bg-card border border-sand rounded-2xl">
            <div className="flex flex-col items-center justify-center py-20 text-center">
              <div className="w-16 h-16 rounded-2xl bg-signal-50 flex items-center justify-center mb-4">
                <AlertCircle className="w-8 h-8 text-signal" />
              </div>
              <h2 className="font-display text-lg font-bold text-ink mb-1">Couldn&apos;t load your leads</h2>
              <p className="text-sm text-stone max-w-xs">
                Something went wrong while loading your pipeline. Check your connection and try again.
              </p>
              <button
                onClick={() => loadLeads()}
                className="mt-5 inline-flex items-center gap-2 bg-signal text-white text-sm font-semibold px-5 py-2.5 rounded-full hover:bg-signal-600 transition-all active:scale-95"
              >
                <RefreshCw className="w-4 h-4" />
                Retry
              </button>
            </div>
          </div>
        ) : filtered.length === 0 ? (
          <div className="bg-card border border-sand rounded-2xl">
            <div className="flex flex-col items-center justify-center py-20 text-center">
              <div className="w-16 h-16 rounded-2xl bg-signal-50 flex items-center justify-center mb-4">
                <BookmarkX className="w-8 h-8 text-signal" />
              </div>
              <h2 className="font-display text-lg font-bold text-ink mb-1">
                {leads.length === 0 ? 'No saved leads yet' : 'No leads match your filters'}
              </h2>
              <p className="text-sm text-stone max-w-xs">
                {leads.length === 0
                  ? 'Search for leads and save them to build your pipeline.'
                  : 'Try adjusting your filters or search query.'}
              </p>
              {leads.length === 0 && (
                <a
                  href="/search"
                  className="mt-5 inline-flex items-center gap-2 bg-signal text-white text-sm font-semibold px-5 py-2.5 rounded-full hover:bg-signal-600 transition-all active:scale-95"
                >
                  <Search className="w-4 h-4" />
                  Search for Leads
                </a>
              )}
            </div>
          </div>
        ) : view === 'board' ? (
          <div>
            {pipelineMigrationNeeded && useServerSavedLeads && (
              <div className="mb-4 flex items-start gap-2.5 bg-amber-50 border border-amber-200 text-amber-800 rounded-2xl px-4 py-3">
                <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
                <div className="text-sm">
                  <p className="font-semibold">Pipeline needs a one-time database migration</p>
                  <p className="text-xs mt-0.5 text-amber-700">
                    Run <span className="font-mono">supabase/migrations/20260812_pipeline.sql</span> in the Supabase SQL editor.
                    Until then, stage changes are kept on this device only.
                  </p>
                </div>
              </div>
            )}
            <PipelineBoard
              leads={filtered}
              onStageChange={handleStageChange}
              onGenerate={setProposalLead}
              onOpenDetails={openDetails}
              renderFollowUp={followUpControl}
            />
          </div>
        ) : (
          <div className="rounded-2xl border border-sand bg-card">
            <div className="md:hidden">
              <div className="flex items-center gap-1 rounded-t-2xl border-b border-sand bg-paper-2 px-3 text-sm font-medium text-ink-soft">
                <LeadCheckbox label="Select all shown leads" checked={allSelected} onChange={handleSelectAll} />
                Select all shown leads
              </div>
              <ul className="divide-y divide-sand">
                {filtered.map((lead) => <MobileLeadRow key={lead.id} {...rowProps(lead)} />)}
              </ul>
            </div>
            <div className="hidden md:block">
              <table className="w-full text-ink">
                <thead>
                  <tr className="border-b border-sand bg-paper-2 text-left text-xs font-semibold text-ink-soft">
                    <th className="w-16 rounded-tl-2xl px-3">
                      <LeadCheckbox label="Select all shown leads" checked={allSelected} onChange={handleSelectAll} />
                    </th>
                    <th className="w-1/2 px-3 py-3">Business</th>
                    <th className="px-3 py-3">Pipeline stage</th>
                    <th className="px-3 py-3">Follow-up</th>
                    <th className="rounded-tr-2xl px-3 py-3">
                      {hasCatalogRows ? (hasLegacyRows ? 'Website / score' : 'Website') : 'Score'}
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((lead) => <LeadRow key={lead.id} {...rowProps(lead)} />)}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {!loading && !loadError && hasMore && leads.length < totalLeads && (
          <div className="mt-5 flex flex-col items-center gap-2">
            <button
              onClick={() => loadLeads(savedPageOffset(leads, extraIds.current), true)}
              disabled={loadingMore || !!lookupId}
              className="inline-flex items-center gap-2 border border-sand bg-card text-ink text-sm font-semibold px-5 py-2.5 rounded-full hover:border-signal/40 hover:text-signal transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {loadingMore ? <RefreshCw className="w-4 h-4 animate-spin" /> : <ChevronDown className="w-4 h-4" />}
              {loadingMore ? 'Loading…' : `Load more (${Math.max(0, totalLeads - leads.length).toLocaleString()} remaining)`}
            </button>
            {(searchQuery || statusFilter !== 'all') && (
              <p className="text-xs text-stone">Search and filters apply to the leads currently loaded.</p>
            )}
          </div>
        )}
      {detailLead && (
        <SavedLeadDetails
          key={savedNoteKey(detailLead)}
          lead={detailLead}
          noteDraft={noteDrafts[savedNoteKey(detailLead)]}
          onClose={closeDetails}
          returnToList={detail?.linked ? listHeading : undefined}
          onStageChange={handleStageChange}
          onStatusChange={handleStatusChange}
          onNotesChange={handleNotesChange}
          onGenerate={setProposalLead}
          onDelete={handleDelete}
          followUp={followUpControl(detailLead)}
        />
      )}
      <ProposalModal lead={proposalLead} onClose={() => setProposalLead(null)} />
    </div>
  )
}
