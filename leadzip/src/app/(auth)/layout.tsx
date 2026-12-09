import type { Metadata } from 'next'
import Link from 'next/link'
import { Bookmark, MapPin, CalendarDays } from 'lucide-react'
import { BrandLink } from '@/components/BrandLink'

export const metadata: Metadata = {
  title: 'Sign in',
  robots: { index: false, follow: false },
}

const WORKFLOW = [
  { label: 'Search a city or postal code', icon: MapPin },
  { label: 'Save the businesses worth contacting', icon: Bookmark },
  { label: 'Set a follow-up date', icon: CalendarDays },
]

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="grid min-h-dvh bg-paper lg:grid-cols-[minmax(22rem,.86fr)_minmax(0,1.14fr)]">
      <aside aria-label="About LeadZipp" className="topo hidden flex-col justify-between gap-12 px-10 py-8 text-white lg:flex xl:px-16">
        <BrandLink dark />
        <div>
          <p className="max-w-sm font-display text-4xl leading-[1.05] font-extrabold tracking-tight text-white xl:text-5xl">
            Find local leads worth a closer look
          </p>
          <ul className="mt-7 max-w-sm divide-y divide-white/15 border-y border-white/15">
            {WORKFLOW.map(({ label, icon: Icon }) => (
              <li key={label} className="flex items-center gap-3 py-3.5 text-sm font-semibold text-white/90">
                <Icon className="size-4 shrink-0 text-lime" aria-hidden="true" />
                {label}
              </li>
            ))}
          </ul>
        </div>
        <div className="flex items-center gap-5 text-sm text-white/75">
          <Link href="/privacy" className="inline-flex min-h-11 items-center rounded-sm hover:text-white">Privacy</Link>
          <Link href="/terms" className="inline-flex min-h-11 items-center rounded-sm hover:text-white">Terms</Link>
        </div>
      </aside>

      <main id="main-content" className="flex flex-col items-center justify-center px-4 py-7 sm:px-8 sm:py-12">
        <BrandLink className="mb-5 lg:hidden" />
        <div className="w-full max-w-[29rem] rounded-2xl border border-sand bg-card p-5 sm:p-8">
          {children}
        </div>
      </main>
    </div>
  )
}
