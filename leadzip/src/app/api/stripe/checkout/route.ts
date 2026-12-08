import { NextRequest, NextResponse } from 'next/server'
import Stripe from 'stripe'
import { getPlanPriceCents } from '@/lib/planPricing'
import { createClient } from '@/lib/supabase/server'
import { SITE_URL } from '@/lib/siteUrl'
import { getStripeSubscriptionPriceMapping, mapPaidPlanFromPriceId } from '@/lib/stripe/pricePolicy'
import { STRIPE_API_VERSION } from '@/lib/stripe/subscriptionSync'

function planUnavailable() {
  return NextResponse.json(
    { error: 'That plan is not available for checkout right now. Please try again later.' },
    { status: 503 }
  )
}

export async function POST(request: NextRequest) {
  // Check Stripe is configured. The response never names the missing env var:
  // config state is operator information, so it goes to the server log only.
  const stripeKey = process.env.STRIPE_SECRET_KEY
  const localCheckout = ['localhost', '127.0.0.1', '[::1]'].includes(request.nextUrl.hostname)
  const requiresTestKey = localCheckout || process.env.NODE_ENV === 'development'
  if (!stripeKey || stripeKey.startsWith('sk_placeholder') || (requiresTestKey && !/^(sk|rk)_test_/.test(stripeKey))) {
    console.error('stripe/checkout: Stripe billing is not configured for this environment')
    return NextResponse.json(
      { error: 'Billing is temporarily unavailable. Please try again later.' },
      { status: 503 }
    )
  }

  // Checkout must belong to a logged-in user so the webhook can link the payment
  const supabase = await createClient()
  const { data: { user }, error: authError } = await supabase.auth.getUser()
  if (authError || !user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  // Deactivated accounts keep a valid session until it expires, so every
  // route re-checks status rather than trusting middleware alone.
  const { data: profile } = await supabase
    .from('users_profile')
    .select('status')
    .eq('id', user.id)
    .maybeSingle()
  if (profile?.status === 'deactivated') {
    return NextResponse.json({ error: 'Account deactivated' }, { status: 403 })
  }

  // `promo` says the visitor came through the 15%-off popup. It can only ever
  // NARROW eligibility: the server decides who qualifies, and this flag decides
  // whether an otherwise-eligible visitor actually claimed the offer. Setting it
  // by hand grants nothing.
  let body: { plan?: string; billing?: string; promo?: boolean; offer?: 'holiday' }
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 })
  }

  const { plan = 'pro', billing = 'monthly', promo: claimedPromo, offer } = body ?? {}

  if (plan !== 'pro' && plan !== 'agency') {
    return NextResponse.json({ error: 'Invalid plan' }, { status: 400 })
  }
  if (billing !== 'monthly' && billing !== 'annual') {
    return NextResponse.json({ error: 'Invalid billing interval' }, { status: 400 })
  }
  if (offer !== undefined && offer !== 'holiday') {
    return NextResponse.json({ error: 'Invalid offer' }, { status: 400 })
  }

  const mapping = getStripeSubscriptionPriceMapping()
  const priceId = plan === 'pro'
    ? (billing === 'annual' ? mapping.proAnnual : mapping.proMonthly)
    : (billing === 'annual' ? mapping.agencyAnnual : mapping.agencyMonthly)
  if (!priceId || mapPaidPlanFromPriceId(priceId, mapping) !== plan) {
    console.error(`stripe/checkout: recurring Price mapping is invalid for plan=${plan} billing=${billing}`)
    return planUnavailable()
  }

  const stripe = new Stripe(stripeKey, { apiVersion: STRIPE_API_VERSION })

  try {
    const price = await stripe.prices.retrieve(priceId)
    if (
      !price.active ||
      price.type !== 'recurring' ||
      price.billing_scheme !== 'per_unit' ||
      price.currency !== 'usd' ||
      price.unit_amount !== getPlanPriceCents(plan, billing) ||
      price.recurring?.interval !== (billing === 'annual' ? 'year' : 'month') ||
      price.recurring.interval_count !== 1 ||
      price.recurring.usage_type !== 'licensed'
    ) {
      console.error(`stripe/checkout: Price does not match the advertised rate for plan=${plan} billing=${billing}`)
      return planUnavailable()
    }
  } catch (error) {
    console.error('stripe/checkout: could not verify the recurring Price', error)
    return planUnavailable()
  }

  // First-time offers are only for customers who have never had a Stripe
  // subscription. Check both signals before applying an offer:
  //   1. Our own subscriptions table: a row with a stripe_subscription_id
  //      means this user has subscribed before.
  //   2. Stripe itself: if we know their customer id, list subscriptions with
  //      status 'all' (read-only) — catches subs our DB missed.
  // RLS allows a user to read their own subscriptions row, so the session
  // client is fine here.
  let existingCustomerId: string | null = null
  let existingSubscriptionId: string | null = null
  let recordedSubscriptionStatus: string | null = null
  let customerLookupFailed = false
  let hadSubscription = false
  let activeSubscription: Stripe.Subscription | null = null
  {
    const { data: subRow, error: subscriptionLookupError } = await supabase
      .from('subscriptions')
      .select('stripe_customer_id, stripe_subscription_id, status')
      .eq('user_id', user.id)
      .order('updated_at', { ascending: false })
      .limit(1)
      .maybeSingle()
    if (subscriptionLookupError) {
      console.warn('stripe/checkout: subscription lookup failed', subscriptionLookupError)
      return planUnavailable()
    }
    if (subRow?.stripe_subscription_id) hadSubscription = true
    if (subRow?.stripe_subscription_id) existingSubscriptionId = subRow.stripe_subscription_id
    if (subRow?.status) recordedSubscriptionStatus = subRow.status
    if (subRow?.stripe_customer_id) existingCustomerId = subRow.stripe_customer_id
  }

  if (existingCustomerId) {
    try {
      const customer = await stripe.customers.retrieve(existingCustomerId)
      if (customer.deleted) {
        existingCustomerId = null
      } else {
        const subs = await stripe.subscriptions.list({
          customer: existingCustomerId,
          status: 'all',
          limit: 10,
        })
        if (subs.data.length > 0) hadSubscription = true
        activeSubscription =
          subs.data.find((subscription) =>
            subscription.status === 'active' || subscription.status === 'trialing'
          ) ?? null
      }
    } catch (error) {
      // A failed customer lookup is not permission to create another
      // subscription. The subscription-id fallback below gets one more chance
      // to resolve Stripe's authoritative state.
      console.warn('stripe/checkout: customer subscription lookup failed', error)
      customerLookupFailed = true
    }
  }

  if (!activeSubscription && existingSubscriptionId) {
    try {
      const subscription = await stripe.subscriptions.retrieve(existingSubscriptionId)
      hadSubscription = true
      existingCustomerId =
        typeof subscription.customer === 'string'
          ? subscription.customer
          : subscription.customer.id
      if (subscription.status === 'active' || subscription.status === 'trialing') {
        activeSubscription = subscription
      }
    } catch (error) {
      console.warn('stripe/checkout: recorded subscription lookup failed', error)
      if (recordedSubscriptionStatus === 'active' || recordedSubscriptionStatus === 'trialing') {
        return NextResponse.json(
          { error: 'We could not verify your current subscription. Please try again or contact support.' },
          { status: 503 }
        )
      }
      existingCustomerId = null
    }
  }

  if (customerLookupFailed && !activeSubscription) return planUnavailable()

  const returnOrigin = localCheckout ? request.nextUrl.origin : SITE_URL

  // Never create a second subscription for an active customer. Plan changes
  // go through Stripe's hosted confirmation flow, which previews the billing
  // impact and replaces the existing subscription item. This prevents a
  // Pro-to-Agency click from double-billing the customer and stops competing
  // webhooks from fighting over one local subscription row.
  if (activeSubscription && existingCustomerId) {
    const currentItem = activeSubscription.items.data[0]
    if (!currentItem) {
      console.error(`stripe/checkout: active subscription ${activeSubscription.id} has no item`)
      return NextResponse.json(
        { error: 'We could not update this subscription. Please contact support.' },
        { status: 409 }
      )
    }

    try {
      let portal: Stripe.BillingPortal.Session
      if (currentItem.price.id === priceId) {
        portal = await stripe.billingPortal.sessions.create({
          customer: existingCustomerId,
          return_url: `${returnOrigin}/settings`,
        })
      } else {
        portal = await stripe.billingPortal.sessions.create({
          customer: existingCustomerId,
          return_url: `${returnOrigin}/settings`,
          flow_data: {
            type: 'subscription_update_confirm',
            after_completion: {
              type: 'redirect',
              redirect: {
                return_url: `${returnOrigin}/dashboard?payment=success&plan=${plan}&billing=${billing}`,
              },
            },
            subscription_update_confirm: {
              subscription: activeSubscription.id,
              items: [{
                id: currentItem.id,
                price: priceId,
                quantity: 1,
              }],
            },
          },
        })
      }

      return NextResponse.json({
        url: portal.url,
        action: currentItem.price.id === priceId ? 'manage_existing' : 'update_existing',
      })
    } catch (err) {
      // A portal configuration can omit subscription switching. Fall back to
      // the regular portal instead of ever falling through to a second Checkout
      // subscription. The customer can manage/cancel there or contact support.
      console.error('stripe/checkout: plan-update portal flow unavailable, opening portal home', err)
      try {
        const portal = await stripe.billingPortal.sessions.create({
          customer: existingCustomerId,
          return_url: `${returnOrigin}/settings`,
        })
        return NextResponse.json({ url: portal.url, action: 'manage_existing' })
      } catch (portalError) {
        console.error('stripe/checkout: customer portal unavailable', portalError)
        return NextResponse.json(
          { error: 'Could not open subscription management. Please try again.' },
          { status: 500 }
        )
      }
    }
  }

  // The 15%-off welcome offer applies to first-time subscribers who claim it.
  // Stripe accepts either an applied discount or a promo-code box.
  // Accept the old holiday request format for clients that still have it open.
  // It uses the same recurring Price as every new subscription.
  const welcomeCouponId = offer !== 'holiday' && !hadSubscription && claimedPromo === true
    ? process.env.STRIPE_PROMO_COUPON
    : undefined
  const discountConfig = welcomeCouponId
    ? { discounts: [{ coupon: welcomeCouponId }] }
    : { allow_promotion_codes: true }
  const metadata = { plan, billing, user_id: user.id }

  try {
    const session = await stripe.checkout.sessions.create({
      mode: 'subscription',
      currency: 'usd',
      payment_method_types: ['card'],
      adaptive_pricing: { enabled: false },
      payment_method_collection: 'always',
      line_items: [{ price: priceId, quantity: 1 }],
      // Reuse the known Stripe customer for returning buyers (keeps their
      // billing history in one place); Stripe forbids passing customer AND
      // customer_email together, so email is the new-customer path only.
      ...(existingCustomerId
        ? { customer: existingCustomerId }
        : { customer_email: user.email || undefined }),
      client_reference_id: user.id,
      success_url: `${returnOrigin}/dashboard?payment=success&plan=${plan}&billing=${billing}&session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${returnOrigin}/pricing?payment=cancelled&plan=${plan}&billing=${billing}`,
      metadata,
      ...discountConfig,
      subscription_data: { metadata },
    }, {
      // Collapses rapid double-clicks/retries into one Checkout Session. The
      // ten-minute bucket still lets a customer intentionally retry later.
      idempotencyKey: [
        'subscription-checkout',
        user.id,
        priceId,
        welcomeCouponId ? `welcome:${welcomeCouponId}` : 'standard',
        Math.floor(Date.now() / 600_000),
      ].join(':'),
    })

    if (!session.url) return planUnavailable()
    return NextResponse.json({ url: session.url })
  } catch (err: unknown) {
    // Stripe error text names price ids, customer ids, coupon ids and account
    // state, so it stays server-side.
    console.error('stripe/checkout: failed to create checkout session', err)
    return NextResponse.json(
      { error: 'Could not start checkout. Please try again.' },
      { status: 500 }
    )
  }
}
