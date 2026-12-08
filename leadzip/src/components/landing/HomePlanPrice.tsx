'use client'

import Link from 'next/link'
import { ArrowRight } from 'lucide-react'
import { useHolidayOffer } from '@/components/HolidayOfferProvider'
import { HOLIDAY_OFFER_PERCENT } from '@/lib/holidayOffer'
import { formatPlanPrice, getPlanPriceCents } from '@/lib/planPricing'

type Plan = 'free' | 'pro' | 'agency'

export function HomePlanPrice({ plan, highlighted }: { plan: Plan; highlighted: boolean }) {
  const holidayOffer = useHolidayOffer()
  const subtle = highlighted ? 'text-white/75' : 'text-stone'
  const monthly = plan === 'free' ? 0 : getPlanPriceCents(plan, 'monthly')
  const isOnSale = plan !== 'free' && holidayOffer !== 'off'

  return (
    <div className="mt-5">
      <div className="flex flex-wrap items-baseline gap-x-1.5 gap-y-1">
        <div className="inline-flex items-baseline gap-1.5 whitespace-nowrap">
          <span className="font-display text-4xl font-extrabold">{formatPlanPrice(monthly)}</span>
          <span className={`text-sm ${subtle}`}>/mo</span>
        </div>
        {isOnSale && (
          <span className="ml-1 shrink-0 self-center rounded-full bg-[#F3D58E] px-2.5 py-1 text-xs font-bold text-[#662431]">
            {HOLIDAY_OFFER_PERCENT}% off
          </span>
        )}
      </div>
    </div>
  )
}

export function HomePlanLink({
  plan,
  href,
  label,
  highlighted,
}: { plan: Plan; href: string; label: string; highlighted: boolean }) {
  const holidayOffer = useHolidayOffer()
  const isOnSale = plan !== 'free' && holidayOffer !== 'off'

  return (
    <Link
      href={isOnSale ? `/pricing?plan=${plan}` : href}
      className={`mt-7 inline-flex items-center justify-center gap-2 rounded-full px-5 py-3 font-semibold transition-all active:scale-95 ${highlighted ? 'bg-signal-bright text-ink hover:bg-[#FF6240]' : 'bg-ink text-paper hover:bg-ink-soft'}`}
    >
      {isOnSale ? 'View holiday offer' : label} <ArrowRight className="h-4 w-4" aria-hidden="true" />
    </Link>
  )
}
