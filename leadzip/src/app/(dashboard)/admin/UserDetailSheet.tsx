'use client'

import { useState } from 'react'
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Loader2, Copy, ExternalLink, CheckCircle } from 'lucide-react'
import { cn } from '@/lib/utils'
import { PLAN_POLICY } from '@/lib/planPolicy'
import type { UserRow, AdminAction } from './types'

interface Props {
  user: UserRow | null
  open: boolean
  currentUserId: string
  onClose: () => void
  onAction: (userId: string, action: AdminAction) => Promise<void>
}

export function UserDetailSheet({ user, open, currentUserId, onClose, onAction }: Props) {
  const [loadingAction, setLoadingAction] = useState<'status' | 'plan' | 'reset' | null>(null)
  const [resetConfirming, setResetConfirming] = useState(false)
  const [copied, setCopied] = useState(false)

  async function handleStatusToggle() {
    if (!user) return
    setLoadingAction('status')
    await onAction(user.id, {
      type: 'set_status',
      status: user.status === 'active' ? 'deactivated' : 'active',
    })
    setLoadingAction(null)
  }

  async function handlePlanChange(plan: string) {
    if (!user) return
    setLoadingAction('plan')
    await onAction(user.id, { type: 'set_plan', plan: plan as 'free' | 'pro' | 'agency' })
    setLoadingAction(null)
  }

  async function handleResetUsage() {
    if (!user) return
    if (!resetConfirming) { setResetConfirming(true); return }
    setLoadingAction('reset')
    setResetConfirming(false)
    await onAction(user.id, { type: 'reset_usage' })
    setLoadingAction(null)
  }

  function copyToClipboard(text: string) {
    navigator.clipboard.writeText(text)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  if (!user) return null

  const isSelf = user.id === currentUserId
  const limits = PLAN_POLICY[user.plan] ?? PLAN_POLICY.free
  const usage = user.usage
  const sub = user.subscription
  const searchLimit = sub?.status === 'trialing' ? limits.trialLiveSearches : limits.liveSearchesPerMonth

  function periodLabel() {
    if (!sub?.current_period_start || !sub?.current_period_end) return 'N/A'
    const fmt = (d: string) => new Date(d).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
    return `${fmt(sub.current_period_start)} – ${fmt(sub.current_period_end)}`
  }

  return (
    <Sheet open={open} onOpenChange={(v) => !v && onClose()}>
      <SheetContent className="w-full sm:max-w-[440px] overflow-y-auto">
        <SheetHeader className="mb-6">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-signal to-forest flex items-center justify-center text-white text-lg font-bold shrink-0">
              {user.email.charAt(0).toUpperCase()}
            </div>
            <div className="min-w-0">
              <SheetTitle className="text-left font-display text-base font-bold text-ink truncate">
                {user.full_name || user.email}
              </SheetTitle>
              <p className="text-xs text-stone mt-0.5 truncate">{user.email}</p>
            </div>
          </div>
        </SheetHeader>

        <div className="space-y-6">
          {/* Profile */}
          <Section title="Profile">
            <Row label="Company" value={user.company_name || '—'} />
            <Row label="Role">
              <Badge cls={user.role === 'admin' ? 'bg-signal-50 text-signal-600' : 'bg-paper-2 text-ink-soft'}>
                {cap(user.role)}
              </Badge>
            </Row>
            <Row label="Plan"><PlanBadge plan={user.plan} /></Row>
            <Row label="Status">
              <Badge cls={user.status === 'active' ? 'bg-emerald-50 text-emerald-700' : 'bg-red-50 text-red-700'}>
                {cap(user.status)}
              </Badge>
            </Row>
            <Row label="Joined" value={fmtDate(user.created_at)} />
          </Section>

          {/* Usage */}
          <Section title="Account usage">
            {usage?.searches_this_month == null || user.role === 'admin'
              ? <Row label="Live searches" value={usage?.searches_this_month?.toLocaleString() ?? 'Unavailable'} />
              : <UsageStat label="Live searches" used={usage.searches_this_month} limit={searchLimit} />}
            {user.savedLeads == null || user.role === 'admin'
              ? <Row label="Saved leads" value={user.savedLeads?.toLocaleString() ?? 'Unavailable'} />
              : <UsageStat label="Saved leads" used={user.savedLeads} limit={limits.savedLeads} />}
            <Row label="Exports" value={usage?.exports_count?.toLocaleString() ?? 'Unavailable'} />
          </Section>

          {/* Subscription */}
          <Section title="Subscription">
            {sub ? (
              <>
                <Row label="Stripe Plan" value={cap(sub.plan)} />
                <Row label="Status"><StripeBadge status={sub.status} /></Row>
                <Row label="Billing Period" value={periodLabel()} />
                {sub.stripe_customer_id && (
                  <Row label="Customer ID">
                    <div className="flex items-center gap-1.5">
                      <span className="font-mono text-xs text-ink-soft truncate max-w-[140px]">
                        {sub.stripe_customer_id}
                      </span>
                      <button
                        onClick={() => copyToClipboard(sub.stripe_customer_id!)}
                        className="text-stone hover:text-ink transition-colors"
                        title="Copy"
                      >
                        {copied
                          ? <CheckCircle className="w-3.5 h-3.5 text-emerald-500" />
                          : <Copy className="w-3.5 h-3.5" />}
                      </button>
                      <a
                        href={`https://dashboard.stripe.com/customers/${sub.stripe_customer_id}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-stone hover:text-signal transition-colors"
                        title="Open in Stripe"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                    </div>
                  </Row>
                )}
              </>
            ) : (
              <p className="text-sm text-stone">No Stripe subscription on record</p>
            )}
          </Section>

          {/* Quick Actions */}
          <Section title="Quick Actions">
            <div className="space-y-3 pt-1">
              {/* Change Plan */}
              <div>
                <label className="text-xs font-medium text-stone mb-1.5 block">Change Plan</label>
                <Select
                  value={user.plan}
                  onValueChange={(v) => v && handlePlanChange(v)}
                  disabled={loadingAction === 'plan' || (isSelf)}
                >
                  <SelectTrigger className="h-9 text-sm">
                    {loadingAction === 'plan'
                      ? <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      : <SelectValue />}
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="free">Free</SelectItem>
                    <SelectItem value="pro">Pro</SelectItem>
                    <SelectItem value="agency">Agency</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              {/* Reset Usage */}
              {resetConfirming ? (
                <div className="flex gap-2">
                  <button
                    onClick={handleResetUsage}
                    disabled={loadingAction === 'reset'}
                    className="flex-1 h-9 rounded-xl border border-amber-300 bg-amber-50 text-amber-700 text-sm font-medium hover:bg-amber-100 transition-colors disabled:opacity-50 flex items-center justify-center"
                  >
                    {loadingAction === 'reset'
                      ? <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      : 'Confirm Reset'}
                  </button>
                  <button
                    onClick={() => setResetConfirming(false)}
                    className="flex-1 h-9 rounded-xl border border-sand text-ink-soft text-sm font-medium hover:bg-paper-2 transition-colors"
                  >
                    Cancel
                  </button>
                </div>
              ) : (
                <button
                  onClick={() => setResetConfirming(true)}
                  disabled={loadingAction !== null}
                  className="w-full h-9 rounded-xl border border-sand text-ink-soft text-sm font-medium hover:bg-paper-2 transition-colors disabled:opacity-50"
                >
                  Reset Monthly Usage
                </button>
              )}

              {/* Deactivate / Reactivate */}
              <button
                onClick={handleStatusToggle}
                disabled={loadingAction === 'status' || isSelf}
                className={cn(
                  'w-full h-9 rounded-xl text-sm font-medium transition-colors disabled:opacity-50 flex items-center justify-center',
                  user.status === 'active'
                    ? 'border border-red-200 bg-red-50 text-red-700 hover:bg-red-100'
                    : 'border border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                )}
              >
                {loadingAction === 'status'
                  ? <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  : user.status === 'active' ? 'Deactivate Account' : 'Reactivate Account'}
              </button>

              {isSelf && (
                <p className="text-xs text-stone text-center">Cannot modify your own account</p>
              )}
            </div>
          </Section>
        </div>
      </SheetContent>
    </Sheet>
  )
}

// ── helpers ──────────────────────────────────────────────────────────────────

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div>
      <p className="readout text-stone mb-3">{title}</p>
      <div className="space-y-1">{children}</div>
    </div>
  )
}

function Row({ label, value, children }: { label: string; value?: string; children?: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between py-1.5 border-b border-sand/70 last:border-0">
      <span className="text-xs text-stone">{label}</span>
      {children ?? <span className="text-xs font-medium text-ink">{value}</span>}
    </div>
  )
}

function Badge({ cls, children }: { cls: string; children: React.ReactNode }) {
  return <span className={cn('text-xs font-semibold px-2 py-0.5 rounded-full', cls)}>{children}</span>
}

function UsageStat({ label, used, limit }: { label: string; used: number; limit: number }) {
  const pct = limit > 0 ? Math.min(100, Math.round((used / limit) * 100)) : 0
  const hot = pct >= 90
  return (
    <div className="py-1.5">
      <div className="flex justify-between text-xs mb-1.5">
        <span className="text-stone">{label}</span>
        <span className={cn('font-mono font-medium', hot ? 'text-red-600' : 'text-ink')}>
          {used.toLocaleString()} / {limit.toLocaleString()}
        </span>
      </div>
      <div className="h-1.5 bg-paper-2 rounded-full overflow-hidden">
        <div
          className={cn('h-1.5 rounded-full transition-all', hot ? 'bg-red-400' : 'bg-signal')}
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  )
}

function PlanBadge({ plan }: { plan: string }) {
  const s: Record<string, string> = {
    free:   'bg-paper-2 text-ink-soft',
    pro:    'bg-signal-50 text-signal-600',
    agency: 'bg-forest text-lime',
  }
  return <span className={cn('text-xs font-semibold px-2 py-0.5 rounded-full', s[plan] ?? s.free)}>{cap(plan)}</span>
}

function StripeBadge({ status }: { status: string }) {
  const s: Record<string, string> = {
    active:    'bg-emerald-50 text-emerald-700',
    trialing:  'bg-signal-50 text-signal-600',
    past_due:  'bg-orange-50 text-orange-700',
    cancelled: 'bg-red-50 text-red-700',
    canceled:  'bg-red-50 text-red-700',
    unpaid:    'bg-red-50 text-red-700',
  }
  return (
    <span className={cn('text-xs font-semibold px-2 py-0.5 rounded-full', s[status] ?? 'bg-paper-2 text-ink-soft')}>
      {cap(status)}
    </span>
  )
}

function cap(s: string) { return s ? s.charAt(0).toUpperCase() + s.slice(1) : '' }
function fmtDate(d: string) {
  return new Date(d).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
}
