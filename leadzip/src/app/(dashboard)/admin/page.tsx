'use client'

import { useState, useEffect, useRef, useCallback } from 'react'
import {
  Users, Search, Bookmark, CreditCard, TrendingUp, ShieldAlert,
  MapPin, Tag, Calendar, Crown, Zap, Loader2, ChevronUp, ChevronDown,
  DollarSign, UserCheck, ChevronLeft, ChevronRight, Copy, CheckCircle,
  ExternalLink, RefreshCw,
} from 'lucide-react'
import {
  BarChart, Bar, LineChart, Line, PieChart, Pie, Cell,
  XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
} from 'recharts'
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { formatPlanPrice } from '@/lib/planPricing'
import { cn } from '@/lib/utils'
import { createClient } from '@/lib/supabase/client'
import { UserDetailSheet } from './UserDetailSheet'
import type { UserRow, UsersResponse, BillingResponse, AdminAction } from './types'

// ── types ────────────────────────────────────────────────────────────────────

interface TrendPoint { date: string; count: number }
interface AdminStats {
  totalUsers: number
  totalSearches: number
  savedLeads: number | null
  activeSubs: number | null
  planCounts: Record<string, number>
  mrr: number | null
  zipData: { zip: string; searches: number }[]
  categoryData: { name: string; searches: number }[]
  asOf: string
  recentActivity: { signups: number; searched: number; saved: number | null }
  firstDaySaves: { eligible: number; saved: number | null; percentage: number | null }
  onboardingCohort?: { since: string; size: number; goal: number; joined: number; eligible: number; saved: number | null }
  signupTrend: TrendPoint[]
  searchTrend: TrendPoint[]
}

// ── helpers ──────────────────────────────────────────────────────────────────

function cap(s: string) { return s ? s.charAt(0).toUpperCase() + s.slice(1) : '' }
function fmtDate(d: string) {
  return new Date(d).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
}
function fmtShortDate(d: string) {
  return new Date(d).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' })
}

const PLAN_COLOR: Record<string, string> = {
  free:   'bg-paper-2 text-ink-soft',
  pro:    'bg-signal-50 text-signal-600',
  agency: 'bg-forest text-lime',
}
const STRIPE_COLOR: Record<string, string> = {
  active:    'bg-emerald-50 text-emerald-700',
  trialing:  'bg-signal-50 text-signal-600',
  past_due:  'bg-orange-50 text-orange-700',
  cancelled: 'bg-red-50 text-red-700',
  canceled:  'bg-red-50 text-red-700',
  unpaid:    'bg-red-50 text-red-700',
}

function PlanBadge({ plan }: { plan: string }) {
  return (
    <span className={cn('inline-flex items-center gap-1 text-xs font-semibold px-2 py-0.5 rounded-full', PLAN_COLOR[plan] ?? PLAN_COLOR.free)}>
      {plan === 'pro' && <Zap className="w-3 h-3" />}
      {plan === 'agency' && <Crown className="w-3 h-3" />}
      {cap(plan)}
    </span>
  )
}

function StatusBadge({ status }: { status: string }) {
  return (
    <span className={cn(
      'text-xs font-semibold px-2 py-0.5 rounded-full',
      status === 'active' ? 'bg-emerald-50 text-emerald-700' : 'bg-red-50 text-red-700'
    )}>
      {cap(status)}
    </span>
  )
}

function StripeBadge({ status }: { status: string }) {
  return (
    <span className={cn('text-xs font-semibold px-2 py-0.5 rounded-full', STRIPE_COLOR[status] ?? 'bg-paper-2 text-ink-soft')}>
      {cap(status)}
    </span>
  )
}

interface StatCardProps {
  title: string
  value: string | number
  subtitle: string
  icon: React.ReactNode
  trend?: string
  trendUp?: boolean
}
function StatCard({ title, value, subtitle, icon, trend, trendUp }: StatCardProps) {
  return (
    <div className="bg-card border border-sand rounded-2xl p-5 card-lift">
      <div className="flex items-start justify-between mb-3">
        <div className="w-11 h-11 rounded-xl bg-forest text-lime flex items-center justify-center">
          {icon}
        </div>
        {trend && (
          <span className={cn(
            'inline-flex items-center gap-1 text-xs font-medium px-2 py-0.5 rounded-full',
            trendUp !== false ? 'text-signal-600 bg-signal-50' : 'text-red-700 bg-red-50'
          )}>
            <TrendingUp className="w-3 h-3" />
            {trend}
          </span>
        )}
      </div>
      <div className="font-mono text-2xl font-bold text-ink mb-0.5">
        {typeof value === 'number' ? value.toLocaleString() : value}
      </div>
      <div className="text-sm font-semibold text-ink">{title}</div>
      <div className="text-xs text-stone mt-0.5">{subtitle}</div>
    </div>
  )
}

function SortIcon({ col, sort, order }: { col: string; sort: string; order: string }) {
  if (sort !== col) return <ChevronUp className="w-3 h-3 text-stone/50 inline ml-0.5" />
  return order === 'asc'
    ? <ChevronUp className="w-3 h-3 text-signal inline ml-0.5" />
    : <ChevronDown className="w-3 h-3 text-signal inline ml-0.5" />
}

// ── main page ────────────────────────────────────────────────────────────────

export default function AdminPage() {
  const [isAdmin, setIsAdmin]       = useState<boolean | null>(null)
  const [currentUserId, setCurrentUserId] = useState('')
  const [loading, setLoading]       = useState(true)
  const [activeTab, setActiveTab]   = useState('overview')

  const [stats, setStats]           = useState<AdminStats | null>(null)

  // Users tab
  const [users, setUsers]           = useState<UsersResponse | null>(null)
  const [usersLoading, setUsersLoading] = useState(false)
  const [usersError, setUsersError] = useState(false)
  const usersRequest = useRef(0)
  const [searchInput, setSearchInput] = useState('')
  const [usersQuery, setUsersQuery] = useState({
    page: 1, limit: 25, search: '', plan: '', status: '', sort: 'created_at', order: 'desc',
  })
  const [selectedUser, setSelectedUser] = useState<UserRow | null>(null)
  const usersQueryRef = useRef(usersQuery)
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  // Billing tab
  const [billing, setBilling]       = useState<BillingResponse | null>(null)
  const [billingLoading, setBillingLoading] = useState(false)
  const [billingError, setBillingError] = useState(false)
  const [copiedId, setCopiedId]     = useState<string | null>(null)

  // ── auth check + initial stats load ──────────────────────────────────────
  useEffect(() => {
    async function load() {
      try {
        const supabase = createClient()
        const { data: { user } } = await supabase.auth.getUser()
        if (!user) { setIsAdmin(false); setLoading(false); return }
        setCurrentUserId(user.id)

        // The server checks both the platform role and the private owner
        // allowlist. A paid plan or customer workspace role is never enough.
        const res = await fetch('/api/admin/stats')
        if (res.status === 401 || res.status === 403) { setIsAdmin(false); return }
        if (!res.ok) throw new Error('Overview unavailable')

        setStats(await res.json())
        setIsAdmin(true)
      } catch {
        setIsAdmin(null)
      } finally {
        setLoading(false)
      }
    }
    load()
  }, [])

  // ── fetch users (lazy + re-fetch on query change) ─────────────────────────
  const fetchUsers = useCallback(async (query: typeof usersQuery) => {
    const request = ++usersRequest.current
    setUsersLoading(true)
    setUsersError(false)
    try {
      const p = new URLSearchParams({
        page:   String(query.page),
        limit:  String(query.limit),
        search: query.search,
        plan:   query.plan,
        status: query.status,
        sort:   query.sort,
        order:  query.order,
      })
      const res = await fetch(`/api/admin/users?${p}`)
      if (!res.ok) throw new Error('Accounts unavailable')
      const data = await res.json()
      if (request === usersRequest.current) setUsers(data)
    } catch {
      if (request === usersRequest.current) { setUsers(null); setUsersError(true) }
    } finally {
      if (request === usersRequest.current) setUsersLoading(false)
    }
  }, [])

  // Event-driven: update the query state and fetch in the same event, instead of
  // re-fetching from an effect (avoids setState-in-effect cascading renders).
  const updateUsersQuery = useCallback((update: (q: typeof usersQueryRef.current) => typeof usersQueryRef.current) => {
    const next = update(usersQueryRef.current)
    usersQueryRef.current = next
    setUsersQuery(next)
    fetchUsers(next)
  }, [fetchUsers])

  function handleSearchInput(val: string) {
    setSearchInput(val)
    if (debounceRef.current) clearTimeout(debounceRef.current)
    debounceRef.current = setTimeout(() => {
      updateUsersQuery(q => ({ ...q, search: val, page: 1 }))
    }, 300)
  }

  function handleSort(col: string) {
    updateUsersQuery(q => ({
      ...q,
      sort: col,
      order: q.sort === col && q.order === 'desc' ? 'asc' : 'desc',
      page: 1,
    }))
  }

  // ── fetch billing (lazy) ──────────────────────────────────────────────────
  const fetchBilling = useCallback(async () => {
    setBillingLoading(true)
    setBillingError(false)
    try {
      const res = await fetch('/api/admin/billing')
      if (!res.ok) throw new Error('Billing unavailable')
      const data: BillingResponse = await res.json()
      setBilling(data)
      setStats(prev => prev && ({ ...prev, mrr: data.summary.mrr, activeSubs: data.summary.totalSubscribers }))
    } catch {
      setBilling(null)
      setBillingError(true)
      setStats(prev => prev && ({ ...prev, mrr: null, activeSubs: null }))
    } finally {
      setBillingLoading(false)
    }
  }, [])

  function handleTabChange(tab: string) {
    setActiveTab(tab)
    if (tab === 'users') fetchUsers(usersQueryRef.current)
    if (tab === 'billing' && !billingLoading) fetchBilling()
  }

  // ── user action handler ───────────────────────────────────────────────────
  async function handleUserAction(userId: string, action: AdminAction) {
    const res = await fetch(`/api/admin/users/${userId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(
        action.type === 'set_status' ? { action: 'set_status', status: action.status }
        : action.type === 'set_plan'  ? { action: 'set_plan',   plan:   action.plan   }
        : { action: 'reset_usage' }
      ),
    })
    if (!res.ok) return

    // Optimistic update
    setUsers(prev => {
      if (!prev) return prev
      return {
        ...prev,
        users: prev.users.map(u => {
          if (u.id !== userId) return u
          if (action.type === 'set_status') return { ...u, status: action.status }
          if (action.type === 'set_plan')   return { ...u, plan: action.plan }
          if (action.type === 'reset_usage') return {
            ...u, usage: u.usage
              ? { ...u.usage, searches_this_month: 0, exports_count: 0 }
              : null
          }
          return u
        }),
      }
    })
    // Also update the slide-over if it's showing the same user
    setSelectedUser(prev => {
      if (!prev || prev.id !== userId) return prev
      if (action.type === 'set_status') return { ...prev, status: action.status }
      if (action.type === 'set_plan')   return { ...prev, plan: action.plan }
      if (action.type === 'reset_usage') return {
        ...prev, usage: prev.usage
          ? { ...prev.usage, searches_this_month: 0, exports_count: 0 }
          : null
      }
      return prev
    })
  }

  function copyId(id: string) {
    navigator.clipboard.writeText(id)
    setCopiedId(id)
    setTimeout(() => setCopiedId(null), 2000)
  }

  // ── loading / access denied states ───────────────────────────────────────
  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Loader2 className="w-6 h-6 animate-spin text-signal" />
      </div>
    )
  }

  if (isAdmin === null) {
    return (
      <div role="alert" className="p-8 text-center text-ink">
        <p>We couldn’t load the owner report.</p>
        <button className="mt-3 font-semibold underline" onClick={() => window.location.reload()}>Try again</button>
      </div>
    )
  }

  if (!isAdmin || !stats) {
    return (
      <div className="min-h-screen bg-paper flex items-center justify-center">
        <div className="bg-card border border-red-200 rounded-2xl p-10 max-w-sm text-center shadow-sm">
          <div className="w-16 h-16 rounded-2xl bg-red-50 flex items-center justify-center mx-auto mb-4">
            <ShieldAlert className="w-8 h-8 text-red-500" />
          </div>
          <h2 className="font-display text-xl font-bold text-ink mb-2">Access Denied</h2>
          <p className="text-sm text-stone">Platform owner access only.</p>
        </div>
      </div>
    )
  }

  const { totalUsers, planCounts, activeSubs, recentActivity, firstDaySaves, onboardingCohort: cohort } = stats
  const estimatedMrr = stats.mrr == null ? '—' : formatPlanPrice(Math.round(stats.mrr * 100))

  const planBreakdown = [
    { plan: 'Free',   users: planCounts.free   ?? 0, color: 'bg-stone',     hex: '#79705F' },
    { plan: 'Pro',    users: planCounts.pro    ?? 0, color: 'bg-signal',    hex: '#FF4D23' },
    { plan: 'Agency', users: planCounts.agency ?? 0, color: 'bg-forest',    hex: '#0C2B24' },
  ]

  return (
    <div className="min-h-screen bg-paper">
      <div className="max-w-[1400px] mx-auto px-3 sm:px-6 py-8">

        {/* Header */}
        <div className="flex items-center justify-between mb-8">
          <div>
            <div className="flex flex-wrap items-center gap-3 mb-1">
              <h1 className="font-display text-2xl font-extrabold tracking-tight text-ink">Owner Portal</h1>
              <span className="inline-flex items-center gap-1.5 bg-red-50 text-red-700 border border-red-200 text-xs font-semibold px-2.5 py-1 rounded-full">
                <ShieldAlert className="w-3 h-3" />
                Platform Owner Only
              </span>
            </div>
            <p className="text-sm text-stone">Complete platform management for LeadZipp</p>
          </div>
          <div className="text-xs text-stone bg-card border border-sand px-3 py-2 rounded-lg hidden sm:block">
            <span className="font-medium text-ink-soft">Overview updated</span> {new Date(stats.asOf).toLocaleString()}
          </div>
        </div>

        {/* Tabs */}
        <Tabs value={activeTab} onValueChange={handleTabChange}>
          <TabsList className="mb-6 w-full sm:w-fit bg-card border border-sand p-1 group-data-horizontal/tabs:h-auto rounded-full">
            <TabsTrigger value="overview"   className="px-1 sm:px-5 py-2 text-xs sm:text-sm font-medium rounded-full data-active:bg-forest data-active:text-white data-active:shadow-sm">Overview</TabsTrigger>
            <TabsTrigger value="users"      className="px-1 sm:px-5 py-2 text-xs sm:text-sm font-medium rounded-full data-active:bg-forest data-active:text-white data-active:shadow-sm">Users</TabsTrigger>
            <TabsTrigger value="billing"    className="px-1 sm:px-5 py-2 text-xs sm:text-sm font-medium rounded-full data-active:bg-forest data-active:text-white data-active:shadow-sm">Billing</TabsTrigger>
            <TabsTrigger value="analytics"  className="px-1 sm:px-5 py-2 text-xs sm:text-sm font-medium rounded-full data-active:bg-forest data-active:text-white data-active:shadow-sm">Analytics</TabsTrigger>
          </TabsList>

          {/* ── OVERVIEW ── */}
          <TabsContent value="overview">
            {/* Stat cards */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
              <StatCard title="Total Users"          value={totalUsers}              subtitle="Registered accounts"    icon={<Users      className="w-5 h-5 text-lime" />} />
              <StatCard title="Active subscribers" value={activeSubs ?? '—'} subtitle="Stripe-linked Pro and Agency"     icon={<UserCheck   className="w-5 h-5 text-lime" />} />
              <StatCard title="Estimated MRR" value={estimatedMrr} subtitle="At current list prices" icon={<DollarSign  className="w-5 h-5 text-lime" />} />
              <StatCard title="Recorded searches"       value={stats.totalSearches} subtitle="In current search history"            icon={<Search     className="w-5 h-5 text-lime" />} />
            </div>

            {activeSubs == null && (
              <p role="alert" className="mb-4 text-sm text-red-700">Subscription data is unavailable. Open Billing to retry.</p>
            )}
            {recentActivity && (
              <section className="mb-6 px-5 py-4 rounded-2xl bg-forest text-white">
                <h2 className="text-sm font-semibold">Accounts created in the last 7 days</h2>
                <dl className="mt-3 grid grid-cols-3 gap-3 text-xs sm:text-sm">
                  {[
                    ['Signups', recentActivity.signups],
                    ['Got search results', recentActivity.searched],
                    ['Have a saved lead', recentActivity.saved ?? 'Unavailable'],
                  ].map(([label, value]) => (
                    <div key={label} className="flex flex-col-reverse justify-end gap-1">
                      <dt>{label}</dt>
                      <dd className={cn('font-mono text-lime', typeof value === 'number' ? 'text-xl' : 'text-xs break-words')}>{value}</dd>
                    </div>
                  ))}
                </dl>
                <div className="mt-4 border-t border-white/20 pt-3">
                  <p className="flex flex-wrap items-baseline gap-x-3 gap-y-1 text-sm font-semibold">
                    Saved a lead in the first 24 hours
                    <span className="text-lime">
                      {firstDaySaves?.eligible === 0
                        ? 'No eligible accounts yet'
                        : firstDaySaves?.saved == null || firstDaySaves.percentage == null
                          ? 'Unavailable'
                          : <span className="font-mono">{firstDaySaves.saved} of {firstDaySaves.eligible} ({firstDaySaves.percentage}%)</span>}
                    </span>
                  </p>
                  <p className="mt-1 text-xs leading-relaxed text-white/80">
                    This rate includes only signups at least 24 hours old. Each account counts once per action. Deleted leads and cleared searches are excluded.
                  </p>
                </div>
              </section>
            )}

            {cohort && (
              <section aria-labelledby="onboarding-goal" className="mb-6 rounded-2xl border border-sand bg-card px-5 py-4">
                <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                  <h2 id="onboarding-goal" className="font-display text-lg font-bold text-ink">First-day saves after onboarding changes</h2>
                  <span className="text-sm font-semibold text-forest">Target · {cohort.goal} of {cohort.size} accounts</span>
                </div>
                <p className="mt-1 text-sm text-ink-soft">
                  First {cohort.size} signups from {new Date(cohort.since).toLocaleDateString('en-GB', { timeZone: 'UTC', day: 'numeric', month: 'short', year: 'numeric' })} UTC across all channels.
                </p>
                <dl className="my-3 grid grid-cols-3 gap-3 border-y border-sand py-3 text-xs sm:text-sm">
                  {[
                    ['Signed up', cohort.joined],
                    ['At least 24h old', cohort.eligible],
                    ['Saved on day one', cohort.saved ?? 'Unavailable'],
                  ].map(([label, value]) => (
                    <div key={label} className="flex min-w-0 flex-col-reverse justify-end gap-1">
                      <dt className="text-ink-soft">{label}</dt>
                      <dd className={cn('font-mono text-forest', typeof value === 'number' ? 'text-xl' : 'break-words text-xs')}>{value}</dd>
                    </div>
                  ))}
                </dl>
                <p className="text-xs leading-relaxed text-ink-soft">
                  {cohort.saved == null ? 'Save data is unavailable. ' : cohort.eligible < cohort.size
                    ? 'Results are preliminary. ' : cohort.saved >= cohort.goal ? 'Goal reached. ' : 'Below the goal. '}
                  Each account counts once after 24 hours if it still has a lead saved on its first day. Deleted leads are excluded.
                </p>
              </section>
            )}

            <div className="grid grid-cols-1 xl:grid-cols-3 gap-6 mb-6">
              {/* Search analytics chart */}
              <div className="xl:col-span-2 bg-card border border-sand rounded-2xl overflow-hidden">
                <SearchAnalyticsChart zipData={stats?.zipData ?? []} categoryData={stats?.categoryData ?? []} />
              </div>

              {/* Subscription breakdown */}
              <div className="bg-card border border-sand rounded-2xl overflow-hidden">
                <div className="px-5 py-4 border-b border-sand">
                  <h2 className="font-display text-base font-bold text-ink">Account plans</h2>
                  <p className="text-xs text-stone mt-0.5">Includes trials and manually assigned plans.</p>
                </div>
                <div className="p-5 space-y-4">
                  {planBreakdown.map((s) => {
                    const pct = totalUsers > 0 ? Math.round((s.users / totalUsers) * 100) : 0
                    return (
                      <div key={s.plan}>
                        <div className="flex items-center justify-between mb-1.5">
                          <div className="flex items-center gap-2">
                            <div className={cn('w-2.5 h-2.5 rounded-full', s.color)} />
                            <span className="text-sm font-medium text-ink">{s.plan}</span>
                          </div>
                          <div className="text-right">
                            <span className="font-mono text-sm font-bold text-ink">{s.users}</span>
                            <span className="font-mono text-xs text-stone ml-1">({pct}%)</span>
                          </div>
                        </div>
                        <div className="h-2 bg-paper-2 rounded-full overflow-hidden">
                          <div className={cn('h-2 rounded-full', s.color)} style={{ width: `${pct}%` }} />
                        </div>
                      </div>
                    )
                  })}
                  <div className="border-t border-sand pt-4 space-y-2">
                    <div className="flex justify-between text-xs text-stone">
                      <span>Estimated MRR</span>
                      <span className="font-mono font-semibold text-ink">{estimatedMrr}</span>
                    </div>
                    <div className="flex justify-between text-xs text-stone">
                      <span>Active subscribers</span>
                      <span className="font-mono font-semibold text-ink">{activeSubs ?? '—'}</span>
                    </div>
                    <div className="flex justify-between text-xs text-stone">
                      <span>Subscriber share</span>
                      <span className="font-mono font-semibold text-emerald-600">
                        {activeSubs == null || !totalUsers ? '—' : `${((activeSubs / totalUsers) * 100).toFixed(1)}%`}
                      </span>
                    </div>
                    <div className="flex justify-between text-xs text-stone">
                      <span>Saved leads</span>
                      <span className="font-mono font-semibold text-ink">{stats.savedLeads?.toLocaleString() ?? 'Unavailable'}</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </TabsContent>

          {/* ── USERS ── */}
          <TabsContent value="users">
            {/* Toolbar */}
            <div className="flex flex-col sm:flex-row gap-3 mb-4">
              <div className="relative flex-1">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-stone" />
                <input
                  value={searchInput}
                  onChange={e => handleSearchInput(e.target.value)}
                  aria-label="Search by email or name"
                  placeholder="Search by email or name…"
                  className="w-full pl-9 pr-4 py-2.5 text-sm border border-sand rounded-xl bg-card text-ink placeholder:text-stone outline-none focus:border-signal focus:ring-2 focus:ring-signal/15"
                />
              </div>
              <Select value={usersQuery.plan || 'all'} onValueChange={v => updateUsersQuery(q => ({ ...q, plan: v === 'all' ? '' : (v ?? ''), page: 1 }))}>
                <SelectTrigger className="w-full sm:w-36 h-[42px] text-sm border-sand">
                  <SelectValue placeholder="All Plans" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Plans</SelectItem>
                  <SelectItem value="free">Free</SelectItem>
                  <SelectItem value="pro">Pro</SelectItem>
                  <SelectItem value="agency">Agency</SelectItem>
                </SelectContent>
              </Select>
              <Select value={usersQuery.status || 'all'} onValueChange={v => updateUsersQuery(q => ({ ...q, status: v === 'all' ? '' : (v ?? ''), page: 1 }))}>
                <SelectTrigger className="w-full sm:w-36 h-[42px] text-sm border-sand">
                  <SelectValue placeholder="All Status" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Status</SelectItem>
                  <SelectItem value="active">Active</SelectItem>
                  <SelectItem value="deactivated">Deactivated</SelectItem>
                </SelectContent>
              </Select>
              <button
                aria-label="Refresh users"
                onClick={() => fetchUsers(usersQuery)}
                className="h-[42px] px-4 rounded-full border border-sand bg-card text-ink-soft hover:bg-paper-2 transition-colors flex items-center gap-2 text-sm font-medium shrink-0"
              >
                <RefreshCw className="w-4 h-4" />
                <span className="hidden sm:inline">Refresh</span>
              </button>
            </div>

            {/* Table */}
            <div className="bg-card border border-sand rounded-2xl overflow-hidden">
              {usersError ? (
                <p role="alert" className="p-5 text-sm text-red-700">Couldn’t load accounts. Refresh to try again.</p>
              ) : usersLoading ? (
                <div className="flex items-center justify-center py-16">
                  <Loader2 className="w-5 h-5 animate-spin text-signal" />
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full">
                    <thead>
                      <tr className="border-b border-sand bg-paper-2">
                        <th className="px-4 py-3 text-left readout text-stone">
                          <button onClick={() => handleSort('email')} className="flex items-center gap-0.5 hover:text-ink">
                            User <SortIcon col="email" sort={usersQuery.sort} order={usersQuery.order} />
                          </button>
                        </th>
                        <th className="px-4 py-3 text-left readout text-stone">
                          <button onClick={() => handleSort('plan')} className="flex items-center gap-0.5 hover:text-ink">
                            Plan <SortIcon col="plan" sort={usersQuery.sort} order={usersQuery.order} />
                          </button>
                        </th>
                        <th className="px-4 py-3 text-left readout text-stone">Status</th>
                        <th className="px-4 py-3 text-left readout text-stone">Searches/mo</th>
                        <th className="px-4 py-3 text-left readout text-stone">Saved leads</th>
                        <th className="px-4 py-3 text-left readout text-stone">
                          <button onClick={() => handleSort('created_at')} className="flex items-center gap-0.5 hover:text-ink">
                            Joined <SortIcon col="created_at" sort={usersQuery.sort} order={usersQuery.order} />
                          </button>
                        </th>
                        <th className="px-4 py-3 text-right readout text-stone">Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {(users?.users ?? []).length === 0 ? (
                        <tr>
                          <td colSpan={7} className="px-4 py-10 text-center text-sm text-stone">
                            {users ? 'No users match your filters' : 'Loading…'}
                          </td>
                        </tr>
                      ) : (
                        (users?.users ?? []).map((user) => (
                          <tr key={user.id} className="border-b border-sand/60 hover:bg-paper-2/60 transition-colors">
                            <td className="px-4 py-3.5">
                              <div className="flex items-center gap-2.5">
                                <div className={cn(
                                  'w-7 h-7 rounded-lg flex items-center justify-center text-white text-xs font-bold shrink-0',
                                  user.status === 'deactivated' ? 'bg-stone' : 'bg-gradient-to-br from-signal to-forest'
                                )}>
                                  {user.email.charAt(0).toUpperCase()}
                                </div>
                                <div className="min-w-0">
                                  <div className="text-sm font-medium text-ink truncate max-w-[180px]">{user.email}</div>
                                  {user.full_name && (
                                    <div className="text-xs text-stone truncate max-w-[180px]">{user.full_name}</div>
                                  )}
                                </div>
                              </div>
                            </td>
                            <td className="px-4 py-3.5"><PlanBadge plan={user.plan} /></td>
                            <td className="px-4 py-3.5"><StatusBadge status={user.status} /></td>
                            <td className="px-4 py-3.5 font-mono text-sm text-ink-soft">{user.usage?.searches_this_month ?? '—'}</td>
                            <td className="px-4 py-3.5 font-mono text-sm text-ink-soft">{user.savedLeads ?? 'Unavailable'}</td>
                            <td className="px-4 py-3.5">
                              <div className="flex items-center gap-1.5 text-xs text-stone">
                                <Calendar className="w-3 h-3" />
                                {fmtDate(user.created_at)}
                              </div>
                            </td>
                            <td className="px-4 py-3.5 text-right">
                              <button
                                onClick={() => setSelectedUser(user)}
                                className="text-xs font-semibold text-signal hover:text-signal-600 border border-signal/20 hover:border-signal/40 bg-signal-50/60 hover:bg-signal-50 px-3 py-1.5 rounded-full transition-all"
                              >
                                View
                              </button>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              )}

              {/* Pagination */}
              {(users?.totalPages ?? 0) > 1 && (
                <div className="px-4 py-3 border-t border-sand bg-paper-2 flex items-center justify-between">
                  <span className="text-xs text-stone">
                    {users?.total} users total
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      aria-label="Previous page"
                      onClick={() => updateUsersQuery(q => ({ ...q, page: q.page - 1 }))}
                      disabled={(users?.page ?? 1) <= 1}
                      className="w-8 h-8 rounded-lg border border-sand bg-card flex items-center justify-center text-ink-soft hover:bg-paper-2 disabled:opacity-40 transition-colors"
                    >
                      <ChevronLeft className="w-4 h-4" />
                    </button>
                    <span className="font-mono text-xs text-ink-soft font-medium px-2">
                      {users?.page} / {users?.totalPages}
                    </span>
                    <button
                      aria-label="Next page"
                      onClick={() => updateUsersQuery(q => ({ ...q, page: q.page + 1 }))}
                      disabled={(users?.page ?? 1) >= (users?.totalPages ?? 1)}
                      className="w-8 h-8 rounded-lg border border-sand bg-card flex items-center justify-center text-ink-soft hover:bg-paper-2 disabled:opacity-40 transition-colors"
                    >
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              )}

              {!((users?.totalPages ?? 0) > 1) && users && (
                <div className="px-4 py-2 border-t border-sand bg-paper-2">
                  <span className="text-xs text-stone">{users?.total ?? 0} users</span>
                </div>
              )}
            </div>

            {/* User detail sheet */}
            <UserDetailSheet
              user={selectedUser}
              open={!!selectedUser}
              currentUserId={currentUserId}
              onClose={() => setSelectedUser(null)}
              onAction={handleUserAction}
            />
          </TabsContent>

          {/* ── BILLING ── */}
          <TabsContent value="billing">
            {billingError ? (
              <p role="alert" className="mb-6 text-sm text-red-700">
                Couldn’t load Stripe subscription records. <button className="font-semibold underline" onClick={fetchBilling}>Try again</button>
              </p>
            ) : billingLoading || !billing ? (
              <p role="status" className="py-8 text-center text-sm text-stone">Loading subscriptions…</p>
            ) : (
              <>
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-3">
                  <StatCard title="Estimated MRR" value={formatPlanPrice(Math.round(billing.summary.mrr * 100))} subtitle="At current list prices" icon={<DollarSign className="w-5 h-5 text-lime" />} />
                  <StatCard title="Active subscribers" value={billing.summary.totalSubscribers} subtitle="Stripe-linked Pro and Agency" icon={<CreditCard className="w-5 h-5 text-lime" />} />
                  <StatCard title="New active records" value={billing.summary.newThisMonth} subtitle="Created this month" icon={<TrendingUp className="w-5 h-5 text-lime" />} />
                  <StatCard title="Cancelled records" value={billing.summary.churnedThisMonth} subtitle="Updated this month" icon={<Bookmark className="w-5 h-5 text-lime" />} />
                </div>
                <p className="mb-6 text-sm text-ink-soft">Estimates use synced subscription records and exclude trials. Annual plans are spread over 12 months. Check Stripe for payments, discounts and refunds.</p>

                {/* Subscriptions table */}
                <div className="bg-card border border-sand rounded-2xl overflow-hidden">
                  <div className="px-5 py-4 border-b border-sand flex flex-wrap gap-2 items-center justify-between">
                    <div>
                      <h2 className="font-display text-base font-bold text-ink">Stripe subscriptions</h2>
                      <p className="text-xs text-stone mt-0.5">
                        Subscriber share <span className="font-mono font-semibold text-emerald-600">{billing.summary.conversionRate}%</span>
                        {' '}· Pro: {billing.summary.proCount} · Agency: {billing.summary.agencyCount}
                      </p>
                    </div>
                    <button
                      onClick={fetchBilling}
                      className="h-9 px-3 rounded-full border border-sand bg-card text-ink-soft hover:bg-paper-2 transition-colors flex items-center gap-1.5 text-sm"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      Refresh
                    </button>
                  </div>

                  <div className="overflow-x-auto">
                    <table className="w-full">
                      <thead>
                        <tr className="border-b border-sand bg-paper-2">
                          <th className="px-4 py-3 text-left readout text-stone">User</th>
                          <th className="px-4 py-3 text-left readout text-stone">Plan</th>
                          <th className="px-4 py-3 text-left readout text-stone">Stripe Status</th>
                          <th className="px-4 py-3 text-left readout text-stone">Billing Period</th>
                          <th className="px-4 py-3 text-left readout text-stone">Customer ID</th>
                          <th className="px-4 py-3 text-left readout text-stone">Record created</th>
                        </tr>
                      </thead>
                      <tbody>
                        {billing.subscriptions.length === 0 ? (
                          <tr>
                            <td colSpan={6} className="px-4 py-10 text-center text-sm text-stone">
                              No Stripe-linked subscriptions on record
                            </td>
                          </tr>
                        ) : (
                          billing.subscriptions.map((s) => {
                            const period = s.currentPeriodStart && s.currentPeriodEnd
                              ? `${fmtShortDate(s.currentPeriodStart)} – ${fmtShortDate(s.currentPeriodEnd)}`
                              : '—'
                            return (
                              <tr key={s.id} className="border-b border-sand/60 hover:bg-paper-2/60 transition-colors">
                                <td className="px-4 py-3.5">
                                  <div className="text-sm font-medium text-ink truncate max-w-[180px]">{s.email}</div>
                                  {s.fullName && <div className="text-xs text-stone">{s.fullName}</div>}
                                </td>
                                <td className="px-4 py-3.5"><PlanBadge plan={s.plan} /></td>
                                <td className="px-4 py-3.5"><StripeBadge status={s.status} /></td>
                                <td className="px-4 py-3.5 text-xs text-ink-soft">{period}</td>
                                <td className="px-4 py-3.5">
                                  {s.stripeCustomerId ? (
                                    <div className="flex items-center gap-1.5">
                                      <span className="font-mono text-xs text-stone truncate max-w-[100px]">{s.stripeCustomerId}</span>
                                      <button onClick={() => copyId(s.stripeCustomerId!)} className="text-stone hover:text-ink transition-colors" title="Copy">
                                        {copiedId === s.stripeCustomerId
                                          ? <CheckCircle className="w-3 h-3 text-emerald-500" />
                                          : <Copy className="w-3 h-3" />}
                                      </button>
                                      <a href={`https://dashboard.stripe.com/customers/${s.stripeCustomerId}`} target="_blank" rel="noopener noreferrer" className="text-stone hover:text-signal transition-colors">
                                        <ExternalLink className="w-3 h-3" />
                                      </a>
                                    </div>
                                  ) : <span className="text-xs text-stone/60">—</span>}
                                </td>
                                <td className="px-4 py-3.5 text-xs text-stone">{fmtDate(s.createdAt)}</td>
                              </tr>
                            )
                          })
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              </>
            )}
          </TabsContent>

          {/* ── ANALYTICS ── */}
          <TabsContent value="analytics">
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-6">
              {/* Signups trend */}
              <div className="bg-card border border-sand rounded-2xl overflow-hidden">
                <div className="px-5 py-4 border-b border-sand">
                  <h2 className="font-display text-base font-bold text-ink">New Signups</h2>
                  <p className="text-xs text-stone mt-0.5">Last 30 days</p>
                </div>
                <div className="p-5">
                  <TrendChart data={stats?.signupTrend ?? []} color="#FF4D23" label="Signups" />
                </div>
              </div>

              {/* Search volume trend */}
              <div className="bg-card border border-sand rounded-2xl overflow-hidden">
                <div className="px-5 py-4 border-b border-sand">
                  <h2 className="font-display text-base font-bold text-ink">Search Volume</h2>
                  <p className="text-xs text-stone mt-0.5">Last 30 days</p>
                </div>
                <div className="p-5">
                  <TrendChart data={stats?.searchTrend ?? []} color="#0C2B24" label="Searches" />
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              {/* Plan distribution pie */}
              <div className="bg-card border border-sand rounded-2xl overflow-hidden">
                <div className="px-5 py-4 border-b border-sand">
                  <h2 className="font-display text-base font-bold text-ink">Plan Distribution</h2>
                  <p className="text-xs text-stone mt-0.5"><span className="font-mono">{totalUsers}</span> total users</p>
                </div>
                <div className="p-5">
                  <ResponsiveContainer width="100%" height={220}>
                    <PieChart>
                      <Pie
                        data={planBreakdown.filter(p => p.users > 0)}
                        dataKey="users"
                        nameKey="plan"
                        cx="50%"
                        cy="50%"
                        outerRadius={80}
                        label={({ name, percent }: { name?: string; percent?: number }) => `${name ?? ''} ${((percent ?? 0) * 100).toFixed(0)}%`}
                        labelLine={false}
                      >
                        {planBreakdown.filter(p => p.users > 0).map((entry) => (
                          <Cell key={entry.plan} fill={entry.hex} />
                        ))}
                      </Pie>
                      <Tooltip
                        formatter={(v) => [`${v} users`]}
                        contentStyle={{ fontSize: 12, borderRadius: 12, border: '1px solid #E7E1D4' }}
                      />
                    </PieChart>
                  </ResponsiveContainer>
                  <div className="flex justify-center gap-4 mt-2">
                    {planBreakdown.map(p => (
                      <div key={p.plan} className="flex items-center gap-1.5">
                        <div className={cn('w-2.5 h-2.5 rounded-full', p.color)} />
                        <span className="text-xs text-ink-soft">{p.plan}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* Top ZIPs + Categories */}
              <div className="lg:col-span-2">
                <SearchAnalyticsChart zipData={stats?.zipData ?? []} categoryData={stats?.categoryData ?? []} />
              </div>
            </div>
          </TabsContent>
        </Tabs>
      </div>
    </div>
  )
}

// ── chart components ──────────────────────────────────────────────────────────

function TrendChart({ data, color, label }: { data: TrendPoint[]; color: string; label: string }) {
  if (data.length === 0) {
    return <div className="h-[200px] flex items-center justify-center text-sm text-stone">No data yet</div>
  }
  return (
    <ResponsiveContainer width="100%" height={200}>
      <LineChart data={data} margin={{ top: 4, right: 4, left: -24, bottom: 0 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="#E7E1D4" />
        <XAxis
          dataKey="date"
          tick={{ fontSize: 10, fill: '#79705F' }}
          interval={4}
          tickFormatter={(d) => fmtShortDate(d)}
        />
        <YAxis tick={{ fontSize: 10, fill: '#79705F' }} allowDecimals={false} />
        <Tooltip
          contentStyle={{ fontSize: 12, borderRadius: 12, border: '1px solid #E7E1D4' }}
          labelFormatter={(d) => fmtShortDate(d)}
          formatter={(v) => [`${v}`, label]}
        />
        <Line type="monotone" dataKey="count" stroke={color} strokeWidth={2} dot={false} activeDot={{ r: 4 }} />
      </LineChart>
    </ResponsiveContainer>
  )
}

function SearchAnalyticsChart({
  zipData,
  categoryData,
}: {
  zipData: { zip: string; searches: number }[]
  categoryData: { name: string; searches: number }[]
}) {
  const [activeChart, setActiveChart] = useState<'zip' | 'category'>('zip')
  return (
    <div>
      <div className="px-5 py-4 border-b border-sand flex flex-wrap gap-2 items-center justify-between">
        <h2 className="font-display text-base font-bold text-ink">Search Analytics</h2>
        <div className="flex gap-1 bg-paper-2 p-1 rounded-full">
          <button
            onClick={() => setActiveChart('zip')}
            className={cn('px-3 py-1.5 rounded-full text-xs font-medium transition-all', activeChart === 'zip' ? 'bg-card text-ink shadow-sm' : 'text-stone hover:text-ink')}
          >
            <MapPin className="w-3 h-3 inline mr-1" />ZIP Codes
          </button>
          <button
            onClick={() => setActiveChart('category')}
            className={cn('px-3 py-1.5 rounded-full text-xs font-medium transition-all', activeChart === 'category' ? 'bg-card text-ink shadow-sm' : 'text-stone hover:text-ink')}
          >
            <Tag className="w-3 h-3 inline mr-1" />Categories
          </button>
        </div>
      </div>
      <div className="p-5">
        {activeChart === 'zip' ? (
          <>
            <p className="text-xs text-stone mb-4">Most searched ZIP codes</p>
            {zipData.length === 0 ? (
              <div className="h-[260px] flex items-center justify-center text-sm text-stone">No data yet</div>
            ) : (
              <ResponsiveContainer width="100%" height={260}>
                <BarChart data={zipData} margin={{ top: 0, right: 0, left: -20, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E7E1D4" />
                  <XAxis dataKey="zip" tick={{ fontSize: 11, fill: '#79705F' }} />
                  <YAxis tick={{ fontSize: 11, fill: '#79705F' }} />
                  <Tooltip contentStyle={{ fontSize: 12, borderRadius: 12, border: '1px solid #E7E1D4' }} formatter={(v) => [`${v} searches`, 'Volume']} />
                  <Bar dataKey="searches" fill="#FF4D23" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </>
        ) : (
          <>
            <p className="text-xs text-stone mb-4">Most searched business categories</p>
            {categoryData.length === 0 ? (
              <div className="h-[260px] flex items-center justify-center text-sm text-stone">No data yet</div>
            ) : (
              <ResponsiveContainer width="100%" height={260}>
                <BarChart data={categoryData} layout="vertical" margin={{ top: 0, right: 10, left: 60, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E7E1D4" horizontal={false} />
                  <XAxis type="number" tick={{ fontSize: 11, fill: '#79705F' }} />
                  <YAxis dataKey="name" type="category" tick={{ fontSize: 11, fill: '#79705F' }} width={80} />
                  <Tooltip contentStyle={{ fontSize: 12, borderRadius: 12, border: '1px solid #E7E1D4' }} formatter={(v) => [`${v} searches`, 'Volume']} />
                  <Bar dataKey="searches" fill="#0C2B24" radius={[0, 4, 4, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </>
        )}
      </div>
    </div>
  )
}
