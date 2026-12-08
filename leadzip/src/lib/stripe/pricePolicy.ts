export type PaidStripePlan = 'pro' | 'agency'

interface SubscriptionPriceIds {
  proMonthly?: string
  proAnnual?: string
  agencyMonthly?: string
  agencyAnnual?: string
}

export interface SubscriptionPriceMapping extends SubscriptionPriceIds {
  legacy?: SubscriptionPriceIds
}

export function getStripeSubscriptionPriceMapping(): SubscriptionPriceMapping {
  return {
    proMonthly: process.env.STRIPE_RECURRING_PRICE_PRO_MONTHLY,
    proAnnual: process.env.STRIPE_RECURRING_PRICE_PRO_ANNUAL,
    agencyMonthly: process.env.STRIPE_RECURRING_PRICE_AGENCY_MONTHLY,
    agencyAnnual: process.env.STRIPE_RECURRING_PRICE_AGENCY_ANNUAL,
    legacy: {
      proMonthly: process.env.STRIPE_PRICE_PRO_MONTHLY,
      proAnnual: process.env.STRIPE_PRICE_PRO_ANNUAL,
      agencyMonthly: process.env.STRIPE_PRICE_AGENCY_MONTHLY,
      agencyAnnual: process.env.STRIPE_PRICE_AGENCY_ANNUAL,
    },
  }
}

/**
 * Resolve a paid plan from a server-owned Stripe Price catalog. Unknown,
 * placeholder and duplicate mappings fail closed.
 */
export function mapPaidPlanFromPriceId(
  priceId: string,
  mapping: SubscriptionPriceMapping
): PaidStripePlan | null {
  const candidates = [mapping, mapping.legacy ?? {}].flatMap(
    (ids): Array<{ plan: PaidStripePlan; priceId: string | undefined }> => [
      { plan: 'pro', priceId: ids.proMonthly },
      { plan: 'pro', priceId: ids.proAnnual },
      { plan: 'agency', priceId: ids.agencyMonthly },
      { plan: 'agency', priceId: ids.agencyAnnual },
    ]
  )
  const matches = candidates.filter(
    (candidate) =>
      candidate.priceId?.startsWith('price_') &&
      !candidate.priceId.includes('placeholder') &&
      candidate.priceId === priceId
  )
  return matches.length === 1 ? matches[0].plan : null
}
