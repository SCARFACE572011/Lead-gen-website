'use client'

import { useState } from 'react'
import {
  Bookmark,
  BookmarkCheck,
  Phone,
  Globe,
  MapPin,
  Star,
  MessageSquare,
  AlertCircle,
  Users,
  Mail,
  Loader2,
  Zap,
  FileText,
  BarChart3,
  Copy,
  Check,
  ExternalLink,
  ChevronDown,
  MoreHorizontal,
} from 'lucide-react'
import { cn, formatDistance, type DistanceUnit } from '@/lib/utils'
import { Lead, DigitalHealthDetails } from '@/types/lead'
import { isOvertureLeadId, isOverturePilotUi } from '@/lib/providers/overturePilotCoverage'
import { LeadScore } from './LeadScore'
import { HealthScoreBadge } from './HealthScoreBadge'
import { CompetitorsPanel } from './CompetitorsPanel'
import type { LeadEmailFound } from '@/lib/leadEmail'
import { hasCurrentWebsiteCheck, requestWebsiteCheck, type WebsiteCheckResult, websiteUrl } from '@/lib/leadOpportunity'
import { WebsiteCheckSummary } from './WebsiteCheckSummary'
import { LeadOutreachReason, type RankedOutreachOpportunity } from './LeadOutreachReason'

interface LeadCardProps {
  lead: Lead
  onSave: (lead: Lead) => void
  onEmailFound: LeadEmailFound
  onWebsiteCheck?: (lead: Lead, result: WebsiteCheckResult) => void
  isSaved?: boolean
  isSelected?: boolean
  onSelect?: (id: string) => void
  distanceUnit?: DistanceUnit
  outreach?: RankedOutreachOpportunity
}

function StarRating({ rating, reviewCount }: { rating: number | null; reviewCount: number | null }) {
  if (rating === null) return <span className="text-xs text-stone">Reviews unavailable</span>

  const full = Math.floor(rating)
  const partial = rating % 1

  return (
    <div className="flex items-center gap-1.5">
      <div className="flex items-center gap-0.5">
        {Array.from({ length: 5 }).map((_, i) => {
          const filled = i < full
          const isPartial = i === full && partial >= 0.5
          return (
            <Star
              key={i}
              className={cn(
                'h-3.5 w-3.5 shrink-0',
                filled || isPartial
                  ? 'fill-amber-400 text-amber-400'
                  : 'fill-sand text-sand'
              )}
            />
          )
        })}
      </div>
      <span className="text-xs font-medium text-ink-soft font-mono tabular-nums">
        {rating.toFixed(1)}
      </span>
      {reviewCount !== null && (
        <span className="text-xs text-stone font-mono tabular-nums">({reviewCount})</span>
      )}
    </div>
  )
}

function formatWebsite(url: string): string {
  return url.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '').slice(0, 32) + (url.replace(/^https?:\/\/(www\.)?/, '').length > 32 ? '…' : '')
}

export function LeadCard({
  lead,
  onSave,
  onEmailFound,
  onWebsiteCheck,
  isSaved = false,
  isSelected = false,
  onSelect,
  distanceUnit = 'mi',
  outreach,
}: LeadCardProps) {
  const [noteOpen, setNoteOpen] = useState(false)
  const [moreActionsOpen, setMoreActionsOpen] = useState(false)
  const [noteDraft, setNoteDraft] = useState(lead.notes ?? '')
  const hasWebsite = Boolean(lead.website && lead.website.trim() !== '')
  const distance = lead.distanceMiles != null && lead.distanceMiles >= 0.05
    ? formatDistance(lead.distanceMiles, distanceUnit) : ''
  const { email: foundEmail, emailConfidence } = lead
  const socialProfiles = ([
    ['Facebook', lead.facebookUrl],
    ['Instagram', lead.instagramUrl],
    ['LinkedIn', lead.linkedinUrl],
  ] as const).flatMap(([platform, url]) => {
    const profile = url && websiteUrl(url)
    return profile ? [{ platform, url: profile.href }] : []
  })
  const socialLinks = socialProfiles.length > 0 && (
    <ul aria-label="Listed social profiles" className="flex flex-wrap items-center gap-x-3">
      {socialProfiles.map(({ platform, url }) => (
        <li key={platform}>
          <a
            href={url}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={`${platform} profile listed for ${lead.businessName} (opens in a new tab)`}
            className="inline-flex min-h-11 items-center rounded-sm text-xs font-medium text-signal underline underline-offset-2 hover:text-signal-600 lg:min-h-8"
          >
            {platform}
          </a>
        </li>
      ))}
    </ul>
  )

  // "Not found" is a claim about the prospect, so it is reserved for a lookup
  // that actually ran. Credit exhaustion, outages and rate limits each get
  // their own state so we never tell an agency a real business has no email.
  type EmailState =
    | 'idle'
    | 'loading'
    | 'not_found'
    | 'upgrade'
    | 'rate_limited'
    | 'unavailable'
  const [emailState, setEmailState] = useState<EmailState>('idle')
  const [emailNote, setEmailNote] = useState<string>('')

  async function handleFindEmail() {
    if (!lead.website) return
    setEmailState('loading')
    setEmailNote('')
    try {
      const res = await fetch('/api/leads/enrich/email', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ domain: lead.website, leadId: lead.id }),
      })
      let data: {
        email?: string
        confidence?: 'verified' | 'likely' | 'guessed'
        error?: string
        creditsRequired?: boolean
        upgradeRequired?: boolean
      } = {}
      try {
        data = await res.json()
      } catch {
        // A non-JSON body means the lookup broke, not that the address is missing.
      }

      if (res.ok && data.email) {
        onEmailFound(lead, { email: data.email, emailConfidence: data.confidence ?? 'guessed' })
        setEmailState('idle')
        return
      }
      if (res.ok) {
        // The lookup ran and came back empty. This is the only honest "not found".
        setEmailState('not_found')
        return
      }
      if (res.status === 402 || (res.status === 403 && (data.creditsRequired || data.upgradeRequired))) {
        setEmailNote(data.error || 'You have used your email finder credits.')
        setEmailState('upgrade')
        return
      }
      if (res.status === 401 || res.status === 403) {
        setEmailNote(res.status === 401 ? 'Sign in to find emails.' : data.error || 'Email finder is not available on this account.')
        setEmailState('unavailable')
        return
      }
      if (res.status === 429 || res.status === 409) {
        setEmailNote(data.error || 'Too many lookups right now. Try again in a moment.')
        setEmailState('rate_limited')
        return
      }
      if (res.status === 400 || res.status === 422) {
        // No lookup ran, so this says nothing about whether an address exists.
        setEmailNote('We could not read this business website, so no lookup ran.')
        setEmailState('unavailable')
        return
      }
      console.error(`[LeadCard] email lookup responded ${res.status}`)
      setEmailNote('Email finder is temporarily unavailable. Try again shortly.')
      setEmailState('unavailable')
    } catch (error) {
      console.error('[LeadCard] email lookup request failed', error)
      setEmailNote('Could not reach the email finder. Check your connection and try again.')
      setEmailState('unavailable')
    }
  }

  const confidenceBadgeClass = {
    verified: 'bg-green-50 text-green-700',
    likely: 'bg-amber-50 text-amber-700',
    guessed: 'bg-paper-2 text-stone',
  }[emailConfidence ?? 'guessed']

  const [checkingWebsite, setCheckingWebsite] = useState(false)
  const [checkUnavailable, setCheckUnavailable] = useState(false)
  const [localCheck, setLocalCheck] = useState<{ website: string; result: WebsiteCheckResult } | null>(null)
  const [breakdownOpen, setBreakdownOpen] = useState(false)
  const [hoursOpen, setHoursOpen] = useState(false)

  const checkResult = localCheck?.website === lead.website ? localCheck.result : undefined
  const checkedLead = checkResult
    ? {
        ...lead,
        digitalHealthScore: checkResult.score,
        digitalHealthDetails: checkResult.details,
        opportunityEvidence: checkResult.opportunityEvidence,
      }
    : lead
  const healthScore = checkedLead.digitalHealthScore
  const healthDetails = checkedLead.digitalHealthDetails
  const completedCheck = hasCurrentWebsiteCheck(checkedLead)

  async function handleCheckHealth() {
    if (!lead.website || checkingWebsite) return
    setCheckingWebsite(true)
    setCheckUnavailable(false)
    const result = await requestWebsiteCheck(lead.website)
    setCheckingWebsite(false)
    if (!result?.opportunityEvidence) setCheckUnavailable(true)
    if (!result) return
    setLocalCheck({ website: lead.website, result })
    onWebsiteCheck?.(lead, result)
  }

  // Health results created in this card are included when saving the lead.
  function handleSaveClick() {
    onSave({
      ...checkedLead,
      notes: noteDraft,
    })
  }

  function healthColor(score: number) {
    if (score <= 30) return { label: 'text-red-700', bar: 'bg-red-500' }
    if (score <= 60) return { label: 'text-amber-700', bar: 'bg-amber-400' }
    return { label: 'text-green-700', bar: 'bg-green-500' }
  }

  // Audit report generation (shareable public link)
  type AuditState = 'idle' | 'loading' | 'done' | 'error'
  const [auditState, setAuditState] = useState<AuditState>('idle')
  const [auditUrl, setAuditUrl] = useState('')
  const [auditError, setAuditError] = useState('')
  const [auditCopied, setAuditCopied] = useState(false)

  async function handleGenerateAudit() {
    setAuditState('loading')
    setAuditError('')
    try {
      const res = await fetch('/api/leads/audit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ lead }),
      })
      const data = await res.json()
      if (res.ok && data.url) {
        setAuditUrl(data.url)
        setAuditState('done')
      } else {
        setAuditError(
          res.status === 401
            ? 'Sign in to generate audits.'
            : res.status === 429
              ? 'Rate limit reached. Try again in a minute.'
              : data.error || 'Could not generate audit.'
        )
        setAuditState('error')
      }
    } catch {
      setAuditError('Could not generate audit.')
      setAuditState('error')
    }
  }

  async function handleCopyAuditLink() {
    try {
      await navigator.clipboard.writeText(`${window.location.origin}${auditUrl}`)
      setAuditCopied(true)
      setTimeout(() => setAuditCopied(false), 2000)
    } catch {
      /* clipboard unavailable */
    }
  }

  // Competitor analysis — lazy: the panel mounts (and fetches) only when opened
  const [competitorsOpen, setCompetitorsOpen] = useState(false)

  const VISIBLE_SIGNALS: { key: keyof DigitalHealthDetails; label: string; pts: number; caveat?: string }[] = [
    { key: 'hasHttps', label: 'SSL / HTTPS', pts: 5 },
    { key: 'mobileResponsive', label: 'Mobile viewport tag', pts: 10 },
    { key: 'hasAnalytics', label: 'Google Analytics', pts: 10 },
    { key: 'hasGoogleAds', label: 'Google Ads', pts: 15 },
    { key: 'hasFacebookAds', label: 'Facebook Ads', pts: 15 },
    { key: 'hasGBP', label: 'Google Maps link', pts: 15, caveat: 'detected from site' },
    { key: 'hasContactForm', label: 'Form or email in page source', pts: 10 },
    { key: 'fastLoad', label: 'Check completed in under 3 seconds', pts: 10 },
  ]

  return (
    <div
      className={cn(
        'group relative flex flex-col gap-3 rounded-2xl border bg-card p-4 card-lift',
        isSelected
          ? 'border-signal ring-2 ring-signal/20'
          : 'border-sand'
      )}
    >
      {/* Selection checkbox — desktop only; the mobile layout renders its own
          inline checkbox so it can't overlap the business name */}
      {onSelect && (
        <div className="absolute left-3 top-3 hidden lg:block">
          <input
            type="checkbox"
            checked={isSelected}
            onChange={() => onSelect(lead.id)}
            aria-label={`Select ${lead.businessName}`}
            className="h-4 w-4 cursor-pointer rounded border-sand accent-signal"
          />
        </div>
      )}

      {/* Compact layout — mobile only */}
      <div className="lg:hidden">
        <div className="flex items-start gap-2.5">
          {onSelect && (
            <input
              type="checkbox"
              checked={isSelected}
              onChange={() => onSelect(lead.id)}
              aria-label={`Select ${lead.businessName}`}
              className="mt-1 h-4 w-4 shrink-0 cursor-pointer rounded border-sand accent-signal"
            />
          )}
          <div className="flex-1 min-w-0">
            <h3 className="truncate text-[15px] font-semibold font-display text-ink leading-snug">{lead.businessName}</h3>
            <div className="mt-1.5 flex flex-wrap items-center gap-x-1.5 gap-y-1">
              {lead.category && <span className="text-xs font-medium text-ink-soft">{lead.category}</span>}
              {lead.rating !== null && (
                <span className="text-xs text-amber-600 font-medium font-mono">
                  ★ {lead.rating?.toFixed(1)}
                  {lead.reviewCount != null && <span className="text-stone"> ({lead.reviewCount})</span>}
                </span>
              )}
              {distance && (
                <span className="text-xs text-stone font-mono">· {distance}</span>
              )}
              {!lead.website && !outreach && (
                <span className="rounded-full bg-paper-2 px-2 py-0.5 text-xs font-medium text-ink-soft">Website unlisted</span>
              )}
              {lead.openNow === false && (
                <span className="rounded-full bg-paper-2 px-2 py-0.5 text-xs font-medium text-stone">Closed now</span>
              )}
              <HealthScoreBadge lead={lead} size="sm" />
            </div>
            {lead.address && (
              <p className="mt-1 truncate text-xs text-stone">
                {lead.address}
                {lead.city ? `, ${lead.city}` : ''}
              </p>
            )}
          </div>
          {!isOvertureLeadId(lead.id) && <LeadScore score={lead.leadScore} size="sm" />}
        </div>

        {outreach && (
          <LeadOutreachReason outreach={outreach} businessName={lead.businessName} className="mt-3 border-t border-sand pt-2.5" />
        )}
        {socialLinks}

        <div className="mt-3 flex items-center gap-2">
          <button
            onClick={handleSaveClick}
            className={cn(
              'flex-1 flex items-center justify-center gap-1.5 rounded-full px-3 py-2.5 text-xs font-semibold min-h-[44px] transition-all duration-150',
              isSaved ? 'bg-signal-50 text-signal-600' : 'bg-ink text-paper hover:bg-ink/90'
            )}
          >
            {isSaved ? <BookmarkCheck className="h-4 w-4 shrink-0" /> : <Bookmark className="h-4 w-4 shrink-0" />}
            {isSaved ? 'Saved' : 'Save Lead'}
          </button>
          {lead.phone && (
            <a
              href={`tel:${lead.phone.replace(/\D/g, '')}`}
              className="flex items-center justify-center rounded-full bg-paper-2 p-2.5 text-ink-soft hover:bg-sand transition-colors min-h-[44px] min-w-[44px]"
              aria-label={`Call ${lead.businessName}`}
            >
              <Phone className="h-4 w-4" />
            </a>
          )}
          {lead.website && (
            <a
              href={lead.website.startsWith('http') ? lead.website : `https://${lead.website}`}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center justify-center rounded-full bg-paper-2 p-2.5 text-ink-soft hover:bg-sand transition-colors min-h-[44px] min-w-[44px]"
              aria-label={`Visit ${lead.businessName} website`}
            >
              <Globe className="h-4 w-4" />
            </a>
          )}
          {(hasWebsite || foundEmail) && (
            foundEmail ? (
              <a
                href={`mailto:${foundEmail}`}
                title={foundEmail}
                className="flex items-center justify-center rounded-full bg-signal-50 p-2.5 text-signal-600 hover:bg-signal-50 transition-colors min-h-[44px] min-w-[44px]"
                aria-label={`Email ${lead.businessName}`}
              >
                <Mail className="h-4 w-4" />
              </a>
            ) : (
              <button
                onClick={handleFindEmail}
                disabled={emailState === 'loading'}
                title={emailNote || undefined}
                className="flex items-center justify-center rounded-full bg-paper-2 p-2.5 text-ink-soft hover:bg-sand transition-colors min-h-[44px] min-w-[44px] disabled:opacity-60"
                aria-label={
                  emailState === 'rate_limited' || emailState === 'unavailable'
                    ? `${emailNote || 'The email lookup did not finish.'} Tap to try again.`
                    : emailState === 'upgrade'
                      ? emailNote
                      : emailState === 'not_found'
                        ? 'No email found for this business'
                        : 'Find email'
                }
              >
                {emailState === 'loading'
                  ? <Loader2 className="h-4 w-4 animate-spin" />
                  : <Mail className="h-4 w-4" />}
              </button>
            )
          )}
        </div>
      </div>

      {/* Full layout — desktop only */}
      <div className="hidden lg:flex flex-col gap-3">

      {/* Header */}
      <div className={cn('flex items-start justify-between gap-2', onSelect && 'pl-6')}>
        <div className="flex-1 min-w-0">
          <h3 className="truncate text-sm font-semibold font-display text-ink leading-snug">
            {lead.businessName}
          </h3>
          <div className="mt-0.5 flex flex-wrap items-center gap-1.5">
            <span className="inline-block rounded-full bg-signal-50 px-2 py-0.5 text-xs font-medium text-signal-600">
              {lead.category}
            </span>
            {lead.sourceZip && (
              <span className="inline-block rounded-full bg-paper-2 px-2 py-0.5 text-xs font-medium font-mono text-stone">
                {lead.sourceZip}
              </span>
            )}
            {lead.openNow === true && (
              <span className="inline-block rounded-full bg-forest/10 px-2 py-0.5 text-xs font-medium text-forest">
                Open Now
              </span>
            )}
            {lead.openNow === false && (
              <span className="inline-block rounded-full bg-paper-2 px-2 py-0.5 text-xs font-medium text-stone">
                Closed now
              </span>
            )}
            {lead.priceLevel != null && lead.priceLevel > 0 && (
              <span className="inline-block rounded-full bg-amber-50 px-2 py-0.5 text-xs font-medium font-mono text-amber-700">
                {'$'.repeat(lead.priceLevel)}
              </span>
            )}
          </div>
        </div>
        <div className="flex flex-col items-end gap-1.5">
          {!isOvertureLeadId(lead.id) && <LeadScore score={lead.leadScore} size="sm" />}
          <HealthScoreBadge lead={lead} />
        </div>
      </div>

      {outreach && (
        <LeadOutreachReason outreach={outreach} businessName={lead.businessName} className="border-t border-sand pt-2.5" />
      )}

      {/* Rating */}
      <StarRating rating={lead.rating} reviewCount={lead.reviewCount} />

      {/* Address & Distance */}
      <div className="flex items-start gap-1.5 text-xs text-stone">
        <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-signal" />
        <span className="leading-relaxed">
          {[lead.address, lead.city, [lead.state, lead.zipCode].filter(Boolean).join(' ')].filter(Boolean).join(', ')}
          {distance && (
            <span className="ml-1 font-medium font-mono text-ink-soft">
              · {distance}
            </span>
          )}
          {lead.nearbyCompetitorCount != null && lead.nearbyCompetitorCount > 0 && (
            <span className="ml-1 text-stone">
              · {lead.nearbyCompetitorCount} competitor{lead.nearbyCompetitorCount !== 1 ? 's' : ''} nearby
            </span>
          )}
        </span>
      </div>

      {/* Business hours (collapsible) */}
      {lead.businessHours && lead.businessHours.length > 0 && (
        <div>
          <button
            type="button"
            onClick={() => setHoursOpen(o => !o)}
            className="text-xs text-stone hover:text-ink-soft transition-colors"
          >
            {hoursOpen ? '▴ hide hours' : '▾ show hours'}
          </button>
          {hoursOpen && (
            <div className="mt-1.5 rounded-lg bg-paper-2 p-2 space-y-0.5">
              {lead.businessHours.map((h, i) => (
                <p key={i} className="text-xs text-ink-soft">{h}</p>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Phone */}
      {lead.phone ? (
        <a
          href={`tel:${lead.phone.replace(/\D/g, '')}`}
          className="flex items-center gap-1.5 text-xs font-medium font-mono text-signal hover:text-signal-600 transition-colors w-fit"
        >
          <Phone className="h-3.5 w-3.5 shrink-0" />
          {lead.phone}
        </a>
      ) : (
        <span className="flex items-center gap-1.5 text-xs text-stone">
          <Phone className="h-3.5 w-3.5 shrink-0" />
          No phone listed
        </span>
      )}

      {/* Website */}
      {hasWebsite ? (
        <a
          href={lead.website.startsWith('http') ? lead.website : `https://${lead.website}`}
          target="_blank"
          rel="noopener noreferrer"
          className="flex items-center gap-1.5 text-xs font-medium text-signal hover:text-signal-600 transition-colors w-fit"
        >
          <Globe className="h-3.5 w-3.5 shrink-0" />
          {formatWebsite(lead.website)}
        </a>
      ) : !outreach && (
        <span className="inline-flex w-fit items-center gap-1.5 rounded-full bg-paper-2 px-2.5 py-0.5 text-xs font-medium text-ink-soft">
          <AlertCircle className="h-3 w-3 shrink-0" />
          Website unlisted
        </span>
      )}

      {/* Employee count + revenue */}
      {lead.employeeCount != null && (
        <div className="flex items-center gap-3">
          <span className="inline-flex items-center gap-1 rounded-full bg-paper-2 px-2.5 py-0.5 text-xs font-medium text-ink-soft">
            <Users className="h-3 w-3 shrink-0" />
            <span className="font-mono">{lead.employeeCount}</span> emp.
          </span>
          {lead.revenueEstimate && (
            <span className="text-xs text-stone">{lead.revenueEstimate}</span>
          )}
        </div>
      )}

      {socialLinks}

      {/* Primary actions stay predictable; enrichment tools are tucked under
          More so a card reads like a lead, not a toolbar. */}
      <div className="mt-1 flex flex-wrap items-center gap-2 border-t border-sand pt-3">
        <button
          onClick={handleSaveClick}
          aria-label={isSaved ? 'Remove from saved' : 'Save lead'}
          className={cn(
            'flex items-center gap-1.5 rounded-full px-2.5 py-1.5 text-xs font-medium transition-all duration-150',
            isSaved
              ? 'bg-signal-50 text-signal-600 hover:bg-signal-50'
              : 'bg-paper-2 text-ink-soft hover:bg-sand'
          )}
        >
          {isSaved ? (
            <BookmarkCheck className="h-3.5 w-3.5 shrink-0" />
          ) : (
            <Bookmark className="h-3.5 w-3.5 shrink-0" />
          )}
          {isSaved ? 'Saved' : 'Save'}
        </button>

        {(hasWebsite || foundEmail) && (
          <>
            {emailState === 'idle' && !foundEmail && (
              <button
                onClick={handleFindEmail}
                aria-label="Find email"
                className="flex items-center gap-1.5 rounded-full bg-paper-2 px-2.5 py-1.5 text-xs font-medium text-ink-soft transition-colors hover:bg-sand"
              >
                <Mail className="h-3.5 w-3.5 shrink-0" />
                Find Email
              </button>
            )}

            {emailState === 'loading' && (
              <span className="flex items-center gap-1.5 rounded-full bg-paper-2 px-2.5 py-1.5 text-xs font-medium text-stone cursor-not-allowed">
                <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin" />
                Finding…
              </span>
            )}

            {foundEmail && (
              <div className="flex items-center gap-1.5">
                <a
                  href={`mailto:${foundEmail}`}
                  className="max-w-[160px] truncate text-xs font-medium font-mono text-signal hover:text-signal-600 transition-colors"
                >
                  {foundEmail}
                </a>
                {emailConfidence && (
                  <span className={cn('rounded-full px-1.5 py-0.5 text-xs font-semibold', confidenceBadgeClass)}>
                    {emailConfidence}
                  </span>
                )}
              </div>
            )}

            {emailState === 'not_found' && (
              <span className="text-xs text-stone">No email found</span>
            )}

            {(emailState === 'rate_limited' || emailState === 'unavailable') && (
              <span className="flex flex-wrap items-center gap-1.5">
                <span className="text-xs text-stone">{emailNote}</span>
                <button
                  onClick={handleFindEmail}
                  className="text-xs font-medium text-signal hover:text-signal-600 transition-colors"
                >
                  Try again
                </button>
              </span>
            )}

            {emailState === 'upgrade' && (
              <a
                href="/pricing"
                className="text-xs font-medium text-signal hover:text-signal-600 transition-colors"
              >
                {emailNote}
              </a>
            )}
          </>
        )}

        <button
          onClick={() => setMoreActionsOpen((open) => !open)}
          aria-expanded={moreActionsOpen}
          aria-controls={`lead-tools-${lead.id}`}
          className={cn(
            'ml-auto flex items-center gap-1.5 rounded-full px-2.5 py-1.5 text-xs font-medium transition-colors',
            moreActionsOpen ? 'bg-signal-50 text-signal-600' : 'bg-paper-2 text-ink-soft hover:bg-sand'
          )}
        >
          <MoreHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
          More
          <ChevronDown className={cn('h-3 w-3 transition-transform', moreActionsOpen && 'rotate-180')} aria-hidden="true" />
        </button>
      </div>

      {moreActionsOpen && (
        <div id={`lead-tools-${lead.id}`} className="flex flex-wrap items-center gap-2 rounded-xl border border-sand bg-paper-2 p-2.5">
          <button
            onClick={() => setNoteOpen(!noteOpen)}
            className="flex items-center gap-1.5 rounded-full bg-card px-2.5 py-1.5 text-xs font-medium text-ink-soft hover:text-ink"
          >
            <MessageSquare className="h-3.5 w-3.5" aria-hidden="true" />
            {noteOpen ? 'Hide note' : 'Add note'}
          </button>

          {!isOverturePilotUi() && (auditState === 'idle' || auditState === 'error') && (
            <button onClick={handleGenerateAudit} className="flex items-center gap-1.5 rounded-full bg-card px-2.5 py-1.5 text-xs font-medium text-ink-soft hover:text-ink">
              <FileText className="h-3.5 w-3.5" aria-hidden="true" />
              Create audit
            </button>
          )}
          {auditState === 'loading' && (
            <span className="flex items-center gap-1.5 rounded-full bg-card px-2.5 py-1.5 text-xs text-stone">
              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />Generating…
            </span>
          )}
          {auditState === 'done' && (
            <span className="flex items-center gap-1">
              <a href={auditUrl} target="_blank" rel="noopener noreferrer" className="flex items-center gap-1.5 rounded-full bg-card px-2.5 py-1.5 text-xs font-medium text-signal-600">
                <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />View audit
              </a>
              <button onClick={handleCopyAuditLink} aria-label="Copy audit link" className="rounded-full bg-card p-1.5 text-ink-soft">
                {auditCopied ? <Check className="h-3.5 w-3.5 text-green-600" /> : <Copy className="h-3.5 w-3.5" />}
              </button>
            </span>
          )}

          <button
            onClick={() => setCompetitorsOpen((open) => !open)}
            aria-expanded={competitorsOpen}
            className={cn(
              'flex items-center gap-1.5 rounded-full bg-card px-2.5 py-1.5 text-xs font-medium',
              competitorsOpen ? 'text-signal-600' : 'text-ink-soft hover:text-ink'
            )}
          >
            <BarChart3 className="h-3.5 w-3.5" aria-hidden="true" />
            Competitors
          </button>

          {hasWebsite && healthScore !== undefined && !isOvertureLeadId(lead.id) && (
            <span className={cn('rounded-full bg-card px-2.5 py-1.5 font-mono text-xs font-bold', healthColor(healthScore).label)}>
              Website {healthScore}/100
            </span>
          )}
        </div>
      )}

      {auditState === 'error' && auditError && (
        <p className="text-xs text-red-600">{auditError}</p>
      )}

      {/* Competitor comparison — mounts (and fetches) only when expanded */}
      {competitorsOpen && <CompetitorsPanel lead={lead} />}

      {/* Health result */}
      {hasWebsite && healthScore !== undefined && !isOvertureLeadId(lead.id) && (
        <div className="mt-1">
          <div className="flex items-center gap-2 flex-wrap">
            <span className={cn('text-sm font-bold font-mono tabular-nums', healthColor(healthScore).label)}>
              {healthScore}/100
            </span>
            <div className="h-1.5 w-20 rounded-full bg-sand overflow-hidden">
              <div
                className={cn('h-full rounded-full', healthColor(healthScore).bar)}
                style={{ width: `${healthScore}%` }}
              />
            </div>
            <button
              onClick={() => setBreakdownOpen((o) => !o)}
              className="text-xs text-stone hover:text-ink-soft transition-colors"
            >
              {breakdownOpen ? '▴ hide' : '▾ breakdown'}
            </button>
          </div>

          {breakdownOpen && healthDetails && (
            <div className="mt-2 space-y-2">
              {/* Website screenshot */}
              {hasWebsite && (
                <div className="rounded-lg overflow-hidden border border-sand bg-paper-2 h-28 relative">
                  {/* Deliberately a plain img, not next/image. The source is a
                      third-party screenshot service rendering an arbitrary
                      prospect URL, so the remote host is unbounded and cannot be
                      declared in remotePatterns, and routing it through the Next
                      optimizer would bill us for images we neither control nor
                      cache. Lazy-loaded, and hidden on error. */}
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={`https://api.microlink.io/?url=${encodeURIComponent(lead.website)}&screenshot=true&embed=screenshot.url&type=jpeg&meta=false`}
                    alt={`${lead.businessName} website`}
                    className="w-full h-full object-cover object-top"
                    loading="lazy"
                    onError={(e) => { (e.target as HTMLImageElement).style.display = 'none' }}
                  />
                </div>
              )}
              <div className="rounded-lg bg-paper-2 p-2 text-xs">
                {VISIBLE_SIGNALS.map(({ key, label, pts, caveat }) => (
                  <div key={key} className="flex items-center justify-between border-b border-sand py-1 last:border-0">
                    <span className="text-ink-soft">
                      {label}
                      {caveat && <span className="ml-1 italic text-stone">({caveat})</span>}
                      <span className="ml-1 font-mono text-stone">+{pts}</span>
                    </span>
                    <span className={healthDetails[key] ? 'font-bold text-green-600' : 'font-bold text-red-500'}>
                      {healthDetails[key] ? '✓' : '✗'}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Note area */}
      {noteOpen && (
        <textarea
          value={noteDraft}
          onChange={(e) => setNoteDraft(e.target.value)}
          placeholder="Add a note about this lead..."
          rows={2}
          className="w-full resize-none rounded-lg border border-sand bg-paper-2 px-3 py-2 text-xs text-ink-soft placeholder:text-stone focus:border-signal focus:outline-none focus:ring-2 focus:ring-signal/20"
        />
      )}
      </div>{/* end full layout */}
      {hasWebsite && !outreach?.checkedAt && (
        <div className="border-t border-sand pt-2">
          {completedCheck ? (
            <WebsiteCheckSummary lead={checkedLead} />
          ) : (
            <div className="flex flex-wrap items-center gap-x-2">
              <button
                type="button"
                onClick={handleCheckHealth}
                disabled={checkingWebsite}
                aria-label={`${checkUnavailable ? 'Retry website check' : 'Check website'} for ${lead.businessName}`}
                className="inline-flex min-h-11 items-center gap-1.5 text-xs font-semibold text-signal hover:text-signal-600 disabled:text-stone lg:min-h-8"
              >
                {checkingWebsite
                  ? <Loader2 className="h-3.5 w-3.5 motion-safe:animate-spin" aria-hidden="true" />
                  : <Zap className="h-3.5 w-3.5" aria-hidden="true" />}
                {checkingWebsite ? 'Checking website…' : checkUnavailable ? 'Retry website check' : 'Check website'}
              </button>
              {checkUnavailable && <span role="status" className="text-xs text-stone">Website check inconclusive</span>}
            </div>
          )}
        </div>
      )}
    </div>
  )
}
