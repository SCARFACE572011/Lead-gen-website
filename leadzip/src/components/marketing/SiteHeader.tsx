'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { Dialog } from '@base-ui/react/dialog'
import { ArrowUpRight, Menu, Snowflake, X } from 'lucide-react'
import { BrandLink } from '@/components/BrandLink'
import { useHolidayOffer } from '@/components/HolidayOfferProvider'
import { HOLIDAY_OFFER_PERCENT } from '@/lib/holidayOffer'
import { cn } from '@/lib/utils'
import backdrop from './SeasonalBackdrop.module.css'

const NAV_LINKS = [
  { label: 'How it works', href: '/#how' },
  { label: 'Features', href: '/#features' },
  { label: 'Free audit', href: '/free-audit' },
  { label: 'Compare', href: '/compare' },
  { label: 'Pricing', href: '/pricing' },
  { label: 'Blog', href: '/blog' },
]

export function SiteHeader({ redirectTo }: { redirectTo?: string }) {
  const [mobileOpen, setMobileOpen] = useState(false)
  const pathname = usePathname()
  const holidayOffer = useHolidayOffer()
  const authQuery = redirectTo ? `?${new URLSearchParams({ redirectTo })}` : ''
  const startFree = `/signup${authQuery}`
  const logIn = `/login${authQuery}`

  useEffect(() => {
    if (!mobileOpen) return
    const desktop = window.matchMedia('(min-width: 64rem)')
    const onResize = (event: MediaQueryListEvent) => {
      if (event.matches) setMobileOpen(false)
    }
    desktop.addEventListener('change', onResize)
    return () => desktop.removeEventListener('change', onResize)
  }, [mobileOpen])

  const links = NAV_LINKS.map((link) => ({
    ...link,
    active: pathname === link.href || pathname.startsWith(`${link.href}/`),
  }))

  return (
    <header className="sticky top-0 z-40 border-b border-sand bg-paper">
      {holidayOffer !== 'off' && (
        <div className={`${backdrop.holidayRibbon} border-b border-[#e5c27e]/40 text-[#fff7e9]`}>
          <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-center gap-x-3 px-3 sm:gap-x-5 sm:px-6">
            <p className="flex items-center gap-2 text-xs leading-snug sm:text-sm">
              <Snowflake aria-hidden="true" className="hidden size-3.5 shrink-0 text-[#ffe4a9] min-[380px]:block" />
              <span><strong className="font-bold text-[#ffe4a9]">{HOLIDAY_OFFER_PERCENT}% off</strong> Pro and Agency</span>
            </p>
            <Link
              href="/pricing#holiday-offer"
              className="inline-flex min-h-11 items-center gap-1.5 rounded-sm text-xs font-semibold text-[#ffe4a9] underline decoration-[#ffe4a9]/65 underline-offset-4 hover:decoration-[#ffe4a9] focus-visible:outline-[#ffe4a9] sm:text-sm"
            >
              Holiday pricing <ArrowUpRight aria-hidden="true" className="size-3.5" />
            </Link>
          </div>
        </div>
      )}

      <nav aria-label="Main" className="mx-auto flex min-h-16 max-w-6xl items-center justify-between gap-2 px-4 sm:px-6">
        <BrandLink />
        <div className="hidden items-center gap-1 lg:flex">
          {links.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              aria-current={link.active ? 'page' : undefined}
              className={cn(
                'inline-flex min-h-11 items-center rounded-lg px-3 text-sm font-semibold',
                link.active ? 'bg-forest/8 text-forest' : 'text-ink-soft hover:bg-paper-2 hover:text-ink'
              )}
            >
              {link.label}
            </Link>
          ))}
        </div>
        <div className="flex items-center gap-1 sm:gap-3">
          <Link href={logIn} className="hidden min-h-11 items-center rounded-lg px-2 text-sm font-semibold text-ink hover:bg-paper-2 lg:inline-flex">
            Log in
          </Link>
          <Link href={startFree} className="inline-flex min-h-11 items-center rounded-lg bg-signal px-3.5 text-sm font-bold text-white hover:bg-signal-600 sm:px-4">
            Start free
          </Link>

          <Dialog.Root open={mobileOpen} onOpenChange={setMobileOpen}>
            <Dialog.Trigger
              type="button"
              className="flex size-11 shrink-0 items-center justify-center rounded-lg text-ink-soft hover:bg-paper-2 lg:hidden"
              aria-label="Open main menu"
            >
              <Menu className="size-5" aria-hidden="true" />
            </Dialog.Trigger>
            <Dialog.Portal>
              <Dialog.Backdrop className="fixed inset-0 z-50 bg-forest-900/55" />
              <Dialog.Popup className="fixed inset-y-0 right-0 z-50 w-full max-w-[22rem] overflow-y-auto border-l border-sand bg-paper p-4 text-ink shadow-xl">
                <div className="flex items-center justify-between border-b border-sand pb-3">
                  <Dialog.Title className="font-display text-lg font-bold">Explore LeadZipp</Dialog.Title>
                  <Dialog.Close type="button" aria-label="Close main menu" className="flex size-11 items-center justify-center rounded-lg hover:bg-paper-2">
                    <X className="size-5" aria-hidden="true" />
                  </Dialog.Close>
                </div>
                <nav aria-label="All public pages" className="grid gap-1 py-3">
                  {links.map((link) => (
                    <Link
                      key={link.href}
                      href={link.href}
                      onClick={() => setMobileOpen(false)}
                      aria-current={link.active ? 'page' : undefined}
                      className={cn('flex min-h-11 items-center rounded-lg px-3 text-sm font-semibold', link.active ? 'bg-forest/8 text-forest' : 'text-ink-soft hover:bg-paper-2')}
                    >
                      {link.label}
                    </Link>
                  ))}
                </nav>
                <div className="grid grid-cols-2 gap-2 border-t border-sand pt-4">
                  <Link href={logIn} onClick={() => setMobileOpen(false)} className="inline-flex min-h-11 items-center justify-center rounded-lg border border-sand bg-card px-3 text-sm font-bold hover:bg-paper-2">
                    Log in
                  </Link>
                  <Link href={startFree} onClick={() => setMobileOpen(false)} className="inline-flex min-h-11 items-center justify-center rounded-lg bg-signal px-3 text-sm font-bold text-white hover:bg-signal-600">
                    Start free
                  </Link>
                </div>
              </Dialog.Popup>
            </Dialog.Portal>
          </Dialog.Root>
        </div>
      </nav>
    </header>
  )
}
