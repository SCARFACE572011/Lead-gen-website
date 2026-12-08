import 'server-only'
import type { HolidayOfferMode } from './holidayOffer'
import { getStripeSubscriptionPriceMapping, mapPaidPlanFromPriceId } from './stripe/pricePolicy'

export function getHolidayOfferMode(): HolidayOfferMode {
  const stripeKey = process.env.STRIPE_SECRET_KEY ?? ''
  const development = process.env.NODE_ENV === 'development'
  const testBilling = /^(sk|rk)_test_/.test(stripeKey)
  const liveBilling = /^(sk|rk)_live_/.test(stripeKey)

  const mapping = getStripeSubscriptionPriceMapping()
  const prices = [mapping.proMonthly, mapping.proAnnual, mapping.agencyMonthly, mapping.agencyAnnual]
  const checkoutConfigured = prices.every((id) => id && mapPaidPlanFromPriceId(id, mapping))

  if (checkoutConfigured && (testBilling || (liveBilling && !development))) return 'checkout'
  return development ? 'preview' : 'off'
}
