'use client'

import { useHolidayOffer } from '@/components/HolidayOfferProvider'
import styles from './HolidaySnowfall.module.css'

export function HolidaySnowfall() {
  const holidayOffer = useHolidayOffer()

  return holidayOffer === 'off' ? null : <div className={styles.snowfall} aria-hidden="true" />
}
