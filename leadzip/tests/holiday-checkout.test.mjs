import assert from 'node:assert/strict'
import test from 'node:test'
import { loadModuleGraph, repoPath } from './helpers/load-module-graph.mjs'

process.env.STRIPE_SECRET_KEY = 'sk_test_unit'
process.env.STRIPE_PROMO_COUPON = 'welcome15'
process.env.STRIPE_RECURRING_PRICE_PRO_MONTHLY = 'price_recurring_pro_monthly'
process.env.STRIPE_RECURRING_PRICE_PRO_ANNUAL = 'price_recurring_pro_annual'
process.env.STRIPE_RECURRING_PRICE_AGENCY_MONTHLY = 'price_recurring_agency_monthly'
process.env.STRIPE_RECURRING_PRICE_AGENCY_ANNUAL = 'price_recurring_agency_annual'
process.env.STRIPE_PRICE_PRO_MONTHLY = 'price_pro_monthly'
process.env.STRIPE_PRICE_PRO_ANNUAL = 'price_pro_annual'
process.env.STRIPE_PRICE_AGENCY_MONTHLY = 'price_agency_monthly'
process.env.STRIPE_PRICE_AGENCY_ANNUAL = 'price_agency_annual'
process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://example.test'
process.env.SUPABASE_SERVICE_ROLE_KEY = 'unit-test-only'

const { HOLIDAY_OFFER_STARTS_AT, HOLIDAY_OFFER_ENDS_AT } = await loadModuleGraph(
  repoPath('src/lib/holidayOffer.ts')
)
const { POST } = await loadModuleGraph(repoPath('src/app/api/stripe/checkout/route.ts'), {
  'next/server': repoPath('tests/helpers/stubs/next-server.ts'),
  stripe: repoPath('tests/helpers/stubs/stripe-client.ts'),
  '@supabase/supabase-js': repoPath('tests/helpers/stubs/supabase-service.ts'),
  '@/lib/supabase/server': repoPath('tests/helpers/stubs/supabase-service.ts'),
  'server-only': repoPath('tests/helpers/stubs/stripe.ts'),
})
const { confirmCheckoutSession } = await loadModuleGraph(repoPath('src/lib/stripe/subscriptionSync.ts'), {
  stripe: repoPath('tests/helpers/stubs/stripe-client.ts'),
  '@supabase/supabase-js': repoPath('tests/helpers/stubs/supabase-service.ts'),
})

function setup(t, { invoicePrice, existing, subscriptionLookupError } = {}) {
  t.mock.method(Date, 'now', () => HOLIDAY_OFFER_STARTS_AT + 60_000)
  const sessions = []
  globalThis.__leadzipSupabaseStub = {
    auth: { async getUser() { return { data: { user: { id: 'test-user' } }, error: null } } },
    from(table) {
      return {
        select() { return this },
        eq() { return this },
        order() { return this },
        limit() { return this },
        async insert() { return { error: null } },
        update() { return { async eq() { return { error: null } } } },
        async maybeSingle() {
          return table === 'subscriptions'
            ? { data: existing ?? null, error: subscriptionLookupError ?? null }
            : { data: { status: 'active' }, error: null }
        },
      }
    },
  }
  globalThis.__leadzipStripeStub = {
    'prices.retrieve': (id) => ({
      active: true,
      type: 'recurring',
      billing_scheme: 'per_unit',
      currency: 'usd',
      product: 'test_product',
      unit_amount: {
        price_recurring_pro_monthly: 1_250,
        price_recurring_pro_annual: 12_000,
        price_recurring_agency_monthly: 2_500,
        price_recurring_agency_annual: 24_000,
      }[id],
      recurring: { interval: id.endsWith('_annual') ? 'year' : 'month', interval_count: 1, usage_type: 'licensed' },
      livemode: false,
      ...invoicePrice,
    }),
    'subscriptions.retrieve': () => ({ status: 'canceled', customer: 'test_customer' }),
    'checkout.sessions.create': (params, options) => {
      sessions.push({ params, options })
      return { url: 'https://checkout.stripe.com/c/pay/cs_test_example' }
    },
  }
  return sessions
}

function post(body) {
  return POST({ json: async () => body, nextUrl: new URL('http://localhost:3000/api/stripe/checkout') })
}

test('older holiday links use the new recurring Stripe price after the seasonal badge ends', async (t) => {
  const sessions = setup(t)
  Date.now.mock.mockImplementation(() => HOLIDAY_OFFER_ENDS_AT)
  for (const [plan, billing] of [['pro', 'monthly'], ['agency', 'annual']]) {
    const response = await post({ plan, billing, offer: 'holiday', promo: true })
    assert.equal(response.status, 200)
    const { params, options } = sessions.at(-1)
    assert.deepEqual(params.line_items, [{ price: `price_recurring_${plan}_${billing}`, quantity: 1 }])
    assert.equal(params.discounts, undefined)
    assert.deepEqual(params.adaptive_pricing, { enabled: false })
    assert.equal(params.allow_promotion_codes, true)
    assert.equal(params.subscription_data.trial_period_days, undefined)
    assert.equal(params.metadata.offer, undefined)
    assert.match(params.cancel_url, new RegExp(`[?&]plan=${plan}&billing=${billing}$`))
    assert.match(options.idempotencyKey, /:price_recurring_/)
  }
})

test('checkout confirmation preserves existing trials and distinguishes a direct payment', async (t) => {
  setup(t)
  let paymentStatus = 'unpaid'
  let subscriptionStatus = 'active'
  const stripe = globalThis.__leadzipStripeStub
  stripe['checkout.sessions.retrieve'] = () => ({
    mode: 'subscription',
    status: 'complete',
    customer: 'test_customer',
    subscription: 'test_subscription',
    metadata: { user_id: 'test-user' },
    payment_status: paymentStatus,
  })
  stripe['subscriptions.retrieve'] = () => ({
    id: 'test_subscription',
    status: subscriptionStatus,
    items: { data: [{ price: { id: 'price_pro_monthly' } }] },
  })

  assert.deepEqual(await confirmCheckoutSession('unpaid_checkout', 'test-user'), {
    activated: false, reason: 'payment_pending',
  })
  paymentStatus = 'paid'
  assert.deepEqual(await confirmCheckoutSession('paid_checkout', 'test-user'), {
    activated: true, plan: 'pro', trialStarted: false,
  })
  subscriptionStatus = 'trialing'
  assert.deepEqual(await confirmCheckoutSession('existing_trial_checkout', 'test-user'), {
    activated: true, plan: 'pro', trialStarted: true,
  })

  // A webhook that wins the update already activated this checkout.
  subscriptionStatus = 'active'
  const supabase = globalThis.__leadzipSupabaseStub
  const originalFrom = supabase.from
  supabase.from = (table) => {
    const query = originalFrom(table)
    if (table === 'subscriptions') {
      query.maybeSingle = async () => ({
        data: {
          id: 'stored_subscription', plan: 'pro', status: 'active',
          stripe_subscription_id: 'test_subscription', stripe_state_version: 1,
        },
        error: null,
      })
    }
    return query
  }
  assert.deepEqual(await confirmCheckoutSession('webhook_first_checkout', 'test-user'), {
    activated: true, plan: 'pro', trialStarted: false,
  })
})

test('an invalid recurring price never opens Checkout', async (t) => {
  for (const [label, overrides] of [
    ['original higher rate', { unit_amount: 2_500 }],
    ['wrong currency', { currency: 'cad' }],
    ['wrong billing interval', { recurring: { interval: 'year', interval_count: 1, usage_type: 'licensed' } }],
    ['metered price', { recurring: { interval: 'month', interval_count: 1, usage_type: 'metered' } }],
    ['inactive price', { active: false }],
  ]) {
    await t.test(label, async (caseTest) => {
      const sessions = setup(caseTest, { invoicePrice: overrides })
      const response = await post({ plan: 'pro' })
      assert.equal(response.status, 503)
      assert.equal(sessions.length, 0)
    })
  }
})

test('returning customers can use the recurring price while unchecked subscriptions block Checkout', async (t) => {
  const sessions = setup(t, { existing: { stripe_subscription_id: 'previous', status: 'canceled' } })
  assert.equal((await post({ promo: true })).status, 200)
  assert.deepEqual(sessions[0].params.line_items, [{ price: 'price_recurring_pro_monthly', quantity: 1 }])
  assert.equal(sessions[0].params.discounts, undefined)

  const unavailable = setup(t, { subscriptionLookupError: new Error('database unavailable') })
  assert.equal((await post({ plan: 'pro' })).status, 503)
  assert.equal(unavailable.length, 0)
})

test('missing current Price does not fall back to the old subscription Price', async (t) => {
  const sessions = setup(t)
  const key = 'STRIPE_RECURRING_PRICE_PRO_MONTHLY'
  const currentPrice = process.env[key]
  try {
    delete process.env[key]
    assert.equal((await post({ plan: 'pro' })).status, 503)
    assert.equal(sessions.length, 0)
  } finally {
    process.env[key] = currentPrice
  }
})

test('local checkout requires a test key', async (t) => {
  const sessions = setup(t)
  const originalKey = process.env.STRIPE_SECRET_KEY
  try {
    process.env.STRIPE_SECRET_KEY = 'sk_live_unit'
    assert.equal((await post({ offer: 'holiday' })).status, 503)
    assert.equal((await post({ plan: 'pro' })).status, 503)
  } finally {
    process.env.STRIPE_SECRET_KEY = originalKey
  }
  assert.equal(sessions.length, 0)
})

test('new standard subscriptions charge at checkout, with or without the welcome coupon', async (t) => {
  const sessions = setup(t)
  for (const plan of ['pro', 'agency']) {
    for (const billing of ['monthly', 'annual']) {
      for (const promo of [false, true]) {
        assert.equal((await post({ plan, billing, promo })).status, 200)
        const { params, options } = sessions.at(-1)
        assert.deepEqual(params.line_items, [{ price: `price_recurring_${plan}_${billing}`, quantity: 1 }])
        assert.deepEqual(params.subscription_data, { metadata: { plan, billing, user_id: 'test-user' } })
        assert.equal(params.payment_method_collection, 'always')
        assert.equal(params.currency, 'usd')
        assert.deepEqual(params.discounts, promo ? [{ coupon: 'welcome15' }] : undefined)
        assert.equal(params.allow_promotion_codes, promo ? undefined : true)
        assert.match(params.success_url, /^http:\/\/localhost:3000\/dashboard\?/)
        assert.match(options.idempotencyKey, promo ? /:welcome:welcome15:/ : /:standard:/)
      }
    }
  }
})

test('an older active subscription goes to hosted plan confirmation without starting another subscription', async (t) => {
  const sessions = setup(t, { existing: { stripe_subscription_id: 'current', status: 'active' } })
  const stripe = globalThis.__leadzipStripeStub
  stripe['subscriptions.retrieve'] = () => ({
    id: 'current', status: 'active', customer: 'test_customer',
    items: { data: [{ id: 'item_one', price: { id: 'price_pro_monthly' } }] },
  })
  const portals = []
  stripe['billingPortal.sessions.create'] = (params) => {
    portals.push(params)
    return { url: 'https://billing.stripe.com/p/session/test' }
  }
  const response = await post({ plan: 'pro', billing: 'monthly' })
  assert.equal(response.status, 200)
  assert.equal(sessions.length, 0)
  assert.deepEqual(portals[0].flow_data.subscription_update_confirm, {
    subscription: 'current', items: [{ id: 'item_one', price: 'price_recurring_pro_monthly', quantity: 1 }],
  })
})
