'use client'

import dynamic from 'next/dynamic'
import { useHolidayOffer } from '@/components/HolidayOfferProvider'

// These floating widgets stay invisible until their reveal conditions fire.
// Load them after hydration so their code and motion dependencies stay out
// of the initial page bundle. Disabling SSR requires a Client Component.
const PromoPopup = dynamic(
  () => import('@/components/PromoPopup').then((m) => m.PromoPopup),
  { ssr: false }
)
const ChatWidget = dynamic(
  () => import('@/components/chat/ChatWidget').then((m) => m.ChatWidget),
  { ssr: false }
)

export function DeferredWidgets() {
  const holidayOffer = useHolidayOffer()
  return (
    <>
      {holidayOffer === 'off' && <PromoPopup />}
      <ChatWidget />
    </>
  )
}
