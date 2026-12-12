'use client'

import { useState, type ReactNode } from 'react'
import { Star, Wand2, GripVertical } from 'lucide-react'
import { cn } from '@/lib/utils'
import {
  Lead,
  PipelineStage,
  PIPELINE_STAGES,
  PIPELINE_STAGE_LABELS,
} from '@/types/lead'

const STAGE_ACCENTS: Record<PipelineStage, string> = {
  new: 'bg-blue-500',
  contacted: 'bg-amber-500',
  replied: 'bg-violet-500',
  meeting: 'bg-cyan-600',
  proposal: 'bg-orange-500',
  won: 'bg-emerald-600',
  lost: 'bg-stone/60',
}

function stageOf(lead: Lead): PipelineStage {
  return lead.pipelineStage ?? 'new'
}

export function LeadStageSelect({ lead, onChange }: { lead: Lead; onChange: (id: string, stage: PipelineStage) => void }) {
  return (
    <select
      value={stageOf(lead)}
      onChange={(event) => onChange(lead.id, event.target.value as PipelineStage)}
      className="focus-signal min-h-11 max-w-full cursor-pointer rounded-lg border border-sand bg-paper-2 px-2 py-1 text-base font-medium text-ink sm:text-sm"
      aria-label={`Pipeline stage for ${lead.businessName}`}
    >
      {PIPELINE_STAGES.map((stage) => <option key={stage} value={stage}>{PIPELINE_STAGE_LABELS[stage]}</option>)}
    </select>
  )
}

export function SavedWebsiteBadge({ lead }: { lead: Lead }) {
  return (
    <span className="inline-flex max-w-28 shrink-0 rounded-md border border-sand bg-paper-2 px-2 py-0.5 text-center text-xs font-semibold text-ink-soft">
      {lead.website?.trim() ? 'Website listed' : 'Website unlisted'}
    </span>
  )
}

function BoardCard({
  lead,
  onGenerate,
  onOpenDetails,
  onStageChange,
  draggable = false,
  onDragStart,
  onDragEnd,
  dragging,
  followUp,
}: {
  lead: Lead
  onGenerate: (lead: Lead) => void
  onOpenDetails: (id: string) => void
  onStageChange: (id: string, stage: PipelineStage) => void
  draggable?: boolean
  onDragStart?: (e: React.DragEvent, id: string) => void
  onDragEnd?: () => void
  dragging?: boolean
  followUp: ReactNode
}) {
  const catalogLead = lead.listingSource === 'overture_places'
  return (
    <div
      draggable={draggable}
      onDragStart={onDragStart && ((e) => onDragStart(e, lead.id))}
      onDragEnd={onDragEnd}
      className={cn(
        'group rounded-xl border border-sand bg-card p-3',
        draggable && 'cursor-grab active:cursor-grabbing select-none',
        dragging && 'opacity-40'
      )}
    >
      <div className="flex items-start gap-1.5">
        {draggable && <GripVertical className="mt-2 size-3.5 shrink-0 text-stone/50" aria-hidden="true" />}
        <div className="min-w-0 flex-1">
          <button type="button" onClick={() => onOpenDetails(lead.id)} className="focus-signal min-h-8 max-w-full break-words rounded-sm text-left text-sm font-semibold leading-tight text-ink hover:text-signal pointer-coarse:min-h-11">{lead.businessName}</button>
          <p className="text-xs text-stone mt-0.5 truncate">
            {lead.category}
            {lead.city ? ` · ${lead.city}${lead.state ? `, ${lead.state}` : ''}` : ''}
          </p>
        </div>
        {!catalogLead && (
          <span
            className={cn(
              'shrink-0 inline-flex items-center px-1.5 py-0.5 rounded-md text-[11px] font-mono font-semibold border',
              lead.leadScore >= 80
                ? 'bg-signal-50 text-signal border-signal/20'
                : lead.leadScore >= 50
                  ? 'bg-amber-50 text-amber-700 border-amber-200'
                  : 'bg-paper-2 text-stone border-sand'
            )}
          >
            {lead.leadScore}
          </span>
        )}
      </div>
      <div className="mt-1.5 flex flex-wrap items-center justify-between gap-x-2">
        {catalogLead ? <SavedWebsiteBadge lead={lead} /> : (
          <span className="inline-flex items-center gap-1 text-[11px] font-mono text-stone">
            {lead.rating != null ? (
              <>
                <Star className="w-3 h-3 text-amber-400 fill-amber-400" />
                {lead.rating}
                {lead.reviewCount != null && <span className="text-stone/60">({lead.reviewCount})</span>}
              </>
            ) : (
              <span className="text-stone/50">No rating</span>
            )}
            {!lead.website && <span className="ml-1 rounded bg-paper-2 px-1.5 py-0.5 font-sans font-medium text-ink-soft">{lead.websiteStatus === 'unknown' ? 'Website unlisted' : 'No site'}</span>}
          </span>
        )}
        <button
          onClick={() => onGenerate(lead)}
          className="focus-signal inline-flex min-h-8 items-center gap-1 rounded-sm text-xs font-semibold text-signal hover:text-signal-600 pointer-coarse:min-h-11"
          title="Generate outreach"
        >
          <Wand2 className="w-3 h-3" />
          Outreach
        </button>
      </div>
      <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1">
        <LeadStageSelect lead={lead} onChange={onStageChange} />
        {followUp}
      </div>
    </div>
  )
}

export default function PipelineBoard({
  leads,
  onStageChange,
  onGenerate,
  onOpenDetails,
  renderFollowUp,
}: {
  leads: Lead[]
  onStageChange: (id: string, stage: PipelineStage) => void
  onGenerate: (lead: Lead) => void
  onOpenDetails: (id: string) => void
  renderFollowUp: (lead: Lead) => ReactNode
}) {
  const [draggingId, setDraggingId] = useState<string | null>(null)
  const [overStage, setOverStage] = useState<PipelineStage | null>(null)
  const [shownStage, setShownStage] = useState<PipelineStage>(() => leads[0] ? stageOf(leads[0]) : 'new')
  const columns = PIPELINE_STAGES.map((stage) => ({ stage, leads: leads.filter((lead) => stageOf(lead) === stage) }))
  const mobileLeads = columns.find(({ stage }) => stage === shownStage)?.leads ?? []

  const handleDragStart = (e: React.DragEvent, id: string) => {
    e.dataTransfer.setData('text/plain', id)
    e.dataTransfer.effectAllowed = 'move'
    setDraggingId(id)
  }

  const handleDrop = (e: React.DragEvent, stage: PipelineStage) => {
    e.preventDefault()
    const id = e.dataTransfer.getData('text/plain') || draggingId
    setOverStage(null)
    setDraggingId(null)
    if (!id) return
    const lead = leads.find((l) => l.id === id)
    if (lead && stageOf(lead) !== stage) {
      onStageChange(id, stage)
    }
  }

  return (
    <>
      <div className="space-y-3 lg:hidden">
        <label className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-sand bg-paper-2 p-3 text-sm font-semibold text-ink">
          Show stage
          <select value={shownStage} onChange={(event) => setShownStage(event.target.value as PipelineStage)} className="focus-signal min-h-11 min-w-36 max-w-full rounded-lg border border-sand bg-card px-2 text-base">
            {columns.map(({ stage, leads }) => <option key={stage} value={stage}>{PIPELINE_STAGE_LABELS[stage]} ({leads.length})</option>)}
          </select>
        </label>
        {mobileLeads.length === 0
          ? <p className="rounded-xl border border-sand bg-card px-4 py-6 text-sm text-ink-soft">No leads in this stage.</p>
          : mobileLeads.map((lead) => <BoardCard key={lead.id} lead={lead} onGenerate={onGenerate} onOpenDetails={onOpenDetails} onStageChange={onStageChange} followUp={renderFollowUp(lead)} />)}
      </div>
      <div className="hidden gap-3 overflow-x-auto pb-4 lg:flex">
        {columns.map(({ stage, leads: column }) => (
          <div
            key={stage}
            onDragOver={(e) => {
              e.preventDefault()
              e.dataTransfer.dropEffect = 'move'
              if (overStage !== stage) setOverStage(stage)
            }}
            onDragLeave={(e) => {
              if (!e.currentTarget.contains(e.relatedTarget as Node)) setOverStage(null)
            }}
            onDrop={(e) => handleDrop(e, stage)}
            className={cn(
              'snap-start shrink-0 w-[272px] rounded-2xl border transition-colors flex flex-col max-h-[70vh]',
              overStage === stage
                ? 'border-signal bg-signal-50/50'
                : 'border-sand bg-paper-2/50'
            )}
          >
            <div className="flex items-center gap-2 px-3 py-2.5 border-b border-sand/70">
              <span className={cn('w-2 h-2 rounded-full', STAGE_ACCENTS[stage])} />
              <span className="text-xs font-semibold tracking-wide uppercase text-ink-soft">
                {PIPELINE_STAGE_LABELS[stage]}
              </span>
              <span className="ml-auto text-xs font-mono font-semibold text-stone bg-card border border-sand px-1.5 py-0.5 rounded-md">
                {column.length}
              </span>
            </div>
            <div className="flex flex-col gap-2 p-2 overflow-y-auto">
              {column.length === 0 ? (
                <p className="text-[11px] text-stone/60 text-center py-6 px-2">
                  {stage === 'new' ? 'Saved leads start here' : 'No leads in this stage'}
                </p>
              ) : (
                column.map((lead) => (
                  <BoardCard
                    key={lead.id}
                    lead={lead}
                    onGenerate={onGenerate}
                    onOpenDetails={onOpenDetails}
                    onStageChange={onStageChange}
                    draggable
                    onDragStart={handleDragStart}
                    onDragEnd={() => { setDraggingId(null); setOverStage(null) }}
                    dragging={draggingId === lead.id}
                    followUp={renderFollowUp(lead)}
                  />
                ))
              )}
            </div>
          </div>
        ))}
      </div>
    </>
  )
}
