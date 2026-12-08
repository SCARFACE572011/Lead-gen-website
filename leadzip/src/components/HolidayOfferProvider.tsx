'use client'

import { createContext, useContext, useSyncExternalStore, type ReactNode } from 'react'
import {
  HOLIDAY_OFFER_ENDS_AT,
  HOLIDAY_OFFER_STARTS_AT,
  isHolidayOfferWindow,
  type HolidayOfferMode,
} from '@/lib/holidayOffer'

const HolidayOfferContext = createContext<HolidayOfferMode>('off')

function subscribeToOfferWindow(onChange: () => void) {
  let timer: number | undefined

  function scheduleUpdate() {
    const now = Date.now()
    if (now >= HOLIDAY_OFFER_ENDS_AT) return

    const boundary = now < HOLIDAY_OFFER_STARTS_AT ? HOLIDAY_OFFER_STARTS_AT : HOLIDAY_OFFER_ENDS_AT
    timer = window.setTimeout(() => {
      onChange()
      scheduleUpdate()
    }, Math.min(boundary - now, 2_147_483_647))
  }

  scheduleUpdate()
  return () => window.clearTimeout(timer)
}

export function HolidayOfferProvider({ mode, children }: { mode: HolidayOfferMode; children: ReactNode }) {
  // Prerender the regular prices so a cached page cannot advertise an expired offer.
  const active = useSyncExternalStore(subscribeToOfferWindow, isHolidayOfferWindow, () => false)
  return <HolidayOfferContext.Provider value={active ? mode : 'off'}>{children}</HolidayOfferContext.Provider>
}

export function useHolidayOffer() {
  return useContext(HolidayOfferContext)
}
