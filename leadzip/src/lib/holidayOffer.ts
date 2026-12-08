export const HOLIDAY_OFFER_PERCENT = 50
export const HOLIDAY_OFFER_STARTS_AT = Date.parse('2026-12-08T00:00:00-08:00')
export const HOLIDAY_OFFER_ENDS_AT = Date.parse('2027-01-01T00:00:00-08:00')
export const HOLIDAY_OFFER_END_LABEL = 'Dec 31'

export type HolidayOfferMode = 'off' | 'preview' | 'checkout'

export function isHolidayOfferWindow(now = Date.now()): boolean {
  return now >= HOLIDAY_OFFER_STARTS_AT && now < HOLIDAY_OFFER_ENDS_AT
}
