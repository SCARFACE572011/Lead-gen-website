const planPrices = {
  pro: { monthly: 1_250, annual: 12_000 },
  agency: { monthly: 2_500, annual: 24_000 },
} as const

export type PaidPlan = keyof typeof planPrices
export type PlanBilling = keyof typeof planPrices.pro

export function getPlanPriceCents(plan: PaidPlan, billing: PlanBilling): number {
  return planPrices[plan][billing]
}

export function formatPlanPrice(cents: number): string {
  return `$${(cents / 100).toFixed(cents % 100 === 0 ? 0 : 2)}`
}
