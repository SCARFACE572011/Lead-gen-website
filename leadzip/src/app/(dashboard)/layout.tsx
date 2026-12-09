'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { Dialog } from '@base-ui/react/dialog'
import {
  Bell, Bookmark, Clock, Download, LayoutDashboard, LogOut,
  Menu, Search, Settings, TrendingUp, Wrench, X,
} from 'lucide-react'
import { BrandLink } from '@/components/BrandLink'
import { cn } from '@/lib/utils'
import { MOCK_PROFILE } from '@/lib/mock-auth'

const PRIMARY_LINKS = [
  { label: 'Overview', href: '/dashboard', icon: LayoutDashboard },
  { label: 'Find leads', href: '/search', icon: Search },
  { label: 'Saved leads', href: '/saved', icon: Bookmark },
  { label: 'Saved searches', href: '/saved-searches', icon: Bell },
]

const OTHER_LINKS = [
  { label: 'Market gaps', href: '/market-gaps', icon: TrendingUp },
  { label: 'History', href: '/history', icon: Clock },
  { label: 'Exports', href: '/exports', icon: Download },
]

const SETTINGS_LINK = { label: 'Settings', href: '/settings', icon: Settings }
const ADMIN_LINK = { label: 'Owner', href: '/admin', icon: Wrench }

const isSupabaseConfigured =
  typeof process !== 'undefined' &&
  process.env.NEXT_PUBLIC_SUPABASE_URL !== 'https://placeholder.supabase.co'

async function signOut() {
  try {
    const { createClient } = await import('@/lib/supabase/client')
    await createClient().auth.signOut()
  } catch {
    // The redirect still clears the app shell if the local client is unavailable.
  }
  window.location.href = '/login'
}

function NavLink({ item, pathname, variant = 'rail', onClick }: {
  item: (typeof PRIMARY_LINKS)[number]
  pathname: string
  variant?: 'rail' | 'bar' | 'drawer'
  onClick?: () => void
}) {
  const Icon = item.icon
  const active = pathname === item.href || pathname.startsWith(`${item.href}/`)
  const dark = variant !== 'drawer'
  return (
    <Link
      href={item.href}
      onClick={onClick}
      aria-current={active ? 'page' : undefined}
      className={cn(
        'relative flex min-h-11 items-center gap-2 rounded-lg font-semibold',
        variant === 'bar' ? 'flex-auto justify-center whitespace-nowrap px-1 text-[0.72rem] min-[375px]:px-2 min-[375px]:text-[0.8125rem]' : 'px-3 text-sm',
        dark
          ? active ? 'bg-white/12 text-white' : 'text-white/80 hover:bg-white/8 hover:text-white'
          : active ? 'bg-forest/8 text-forest' : 'text-ink-soft hover:bg-paper-2 hover:text-ink'
      )}
    >
      <Icon aria-hidden="true" className={cn('size-4 shrink-0', variant === 'bar' && 'hidden sm:block', active && dark && 'text-lime')} />
      <span>{item.label}</span>
    </Link>
  )
}

interface AccountState {
  name: string
  email: string
  plan: string
  isPlatformAdmin: boolean
}

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname()
  const [menuOpen, setMenuOpen] = useState(false)
  const [account, setAccount] = useState<AccountState>({
    name: isSupabaseConfigured ? '' : MOCK_PROFILE.fullName,
    email: isSupabaseConfigured ? '' : MOCK_PROFILE.email,
    plan: isSupabaseConfigured ? 'free' : MOCK_PROFILE.plan,
    isPlatformAdmin: !isSupabaseConfigured && MOCK_PROFILE.role === 'admin',
  })

  useEffect(() => {
    if (!isSupabaseConfigured) return
    let active = true

    async function fetchAccount() {
      try {
        const { createClient } = await import('@/lib/supabase/client')
        const supabase = createClient()
        const { data: { user } } = await supabase.auth.getUser()
        if (!user || !active) return

        const [profile, owner] = await Promise.all([
          supabase.from('users_profile').select('plan, full_name').eq('id', user.id).maybeSingle(),
          fetch('/api/admin/access', { cache: 'no-store' })
            .then(async (response) => response.ok && (await response.json()).isPlatformAdmin === true)
            .catch(() => false),
        ])
        if (!active) return
        const email = user.email ?? ''
        setAccount({
          email,
          name: profile.data?.full_name || (email ? email.split('@')[0] : 'Account'),
          plan: profile.data?.plan ?? 'free',
          isPlatformAdmin: owner,
        })
      } catch {
        // The shell remains usable and owner navigation stays hidden.
      }
    }

    void fetchAccount()
    return () => { active = false }
  }, [])

  useEffect(() => {
    if (!menuOpen) return
    const desktop = window.matchMedia('(min-width: 64rem)')
    function closeOnDesktop(event: MediaQueryListEvent) {
      if (event.matches) setMenuOpen(false)
    }
    desktop.addEventListener('change', closeOnDesktop)
    return () => desktop.removeEventListener('change', closeOnDesktop)
  }, [menuOpen])

  const plan = account.plan === 'agency' ? 'Agency' : account.plan === 'pro' ? 'Pro' : 'Free'
  const accountName = account.name || 'Your account'
  const mobileLinks = [
    ...PRIMARY_LINKS,
    ...OTHER_LINKS,
    SETTINGS_LINK,
    ...(account.isPlatformAdmin ? [ADMIN_LINK] : []),
  ]

  return (
    <div className="grid h-dvh grid-rows-[auto_minmax(0,1fr)] overflow-hidden bg-paper lg:grid-cols-[202px_minmax(0,1fr)] lg:grid-rows-1 xl:grid-cols-[218px_minmax(0,1fr)]">
      <aside className="hidden min-h-0 flex-col overflow-y-auto bg-forest px-4 pb-4 pt-6 text-white lg:flex" aria-label="Workspace">
        <BrandLink href="/dashboard" label="LeadZipp dashboard" dark className="mx-2" />
        <nav className="mt-7 grid gap-1" aria-label="Workspace navigation">
          {PRIMARY_LINKS.map((item) => <NavLink key={item.href} item={item} pathname={pathname} />)}
          <div className="my-2 border-t border-white/15" />
          {OTHER_LINKS.map((item) => <NavLink key={item.href} item={item} pathname={pathname} />)}
          {account.isPlatformAdmin && <NavLink item={ADMIN_LINK} pathname={pathname} />}
        </nav>
        <div className="mt-auto pt-6">
          <div className="mb-2 border-t border-white/15 px-3 pt-4">
            <p className="truncate text-sm font-semibold" title={accountName}>{accountName}</p>
            <p className="mt-0.5 text-xs text-white/70">{plan} plan</p>
          </div>
          <NavLink item={SETTINGS_LINK} pathname={pathname} />
          <button type="button" onClick={signOut} className="flex min-h-11 w-full items-center gap-2 rounded-lg px-3 text-left text-sm font-semibold text-white/80 hover:bg-white/8 hover:text-white">
            <LogOut className="size-4" aria-hidden="true" /> Sign out
          </button>
        </div>
      </aside>

      <header className="bg-forest px-3 pb-1 text-white lg:hidden">
        <div className="flex min-h-14 items-center justify-between gap-3 px-1">
          <BrandLink href="/dashboard" label="LeadZipp dashboard" dark />
          <Dialog.Root open={menuOpen} onOpenChange={setMenuOpen}>
            <Dialog.Trigger type="button" aria-label="Open workspace menu" className="flex size-11 shrink-0 items-center justify-center rounded-lg text-white hover:bg-white/12">
              <Menu className="size-5" aria-hidden="true" />
            </Dialog.Trigger>
            <Dialog.Portal>
              <Dialog.Backdrop className="fixed inset-0 z-50 bg-forest-900/55" />
              <Dialog.Popup className="fixed inset-y-0 right-0 z-50 w-full max-w-[22rem] overflow-y-auto border-l border-sand bg-paper p-4 text-ink shadow-xl">
                <div className="flex items-start justify-between gap-3 border-b border-sand pb-3">
                  <div className="min-w-0 pt-1">
                    <Dialog.Title className="font-display text-lg font-bold">Workspace</Dialog.Title>
                    <Dialog.Description className="mt-0.5 truncate text-sm text-stone">
                      {account.email || accountName} · {plan} plan
                    </Dialog.Description>
                  </div>
                  <Dialog.Close type="button" aria-label="Close workspace menu" className="flex size-11 shrink-0 items-center justify-center rounded-lg hover:bg-paper-2">
                    <X className="size-5" aria-hidden="true" />
                  </Dialog.Close>
                </div>
                <nav className="grid gap-1 py-3" aria-label="All workspace pages">
                  {mobileLinks.map((item) => <NavLink key={item.href} item={item} pathname={pathname} variant="drawer" onClick={() => setMenuOpen(false)} />)}
                </nav>
                <button type="button" onClick={signOut} className="flex min-h-11 w-full items-center gap-2 rounded-lg border-t border-sand px-3 text-left text-sm font-semibold text-ink-soft hover:bg-paper-2">
                  <LogOut className="size-4" aria-hidden="true" /> Sign out
                </button>
              </Dialog.Popup>
            </Dialog.Portal>
          </Dialog.Root>
        </div>

        <nav className="flex gap-0.5" aria-label="Workspace navigation">
          {PRIMARY_LINKS.map((item) => <NavLink key={item.href} item={item} pathname={pathname} variant="bar" />)}
        </nav>
      </header>

      <main id="main-content" className="min-w-0 overflow-y-auto px-4 py-5 sm:px-6 xl:px-8 xl:py-7" tabIndex={-1}>
        {children}
      </main>
    </div>
  )
}
