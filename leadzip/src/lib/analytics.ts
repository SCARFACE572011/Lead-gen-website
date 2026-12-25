'use client'

import { useEffect } from 'react'
import type { Example } from './outreachExamples'
import { WEB_DESIGN_PILOT_CAMPAIGN } from './pilotAcquisition.mjs'

/**
 * Conversion tracking for LeadZipp.
 *
 * Everything funnels through `track()`. With Google Tag Manager configured it
 * pushes a flat event object onto `window.dataLayer`; with direct GA4 configured
 * it sends the equivalent `gtag('event', ...)` command. Call sites never need
 * to know which installation is active.
 *
 * Hard rules for this file:
 *   - Never throws. Analytics failing must never break the product.
 *   - No-ops during SSR (no window).
 *   - No-ops until the visitor explicitly accepts analytics cookies.
 *   - Never carries PII. No email addresses, no names, no raw search queries.
 *     Only fixed labels, booleans and coarse count buckets.
 */

/* ------------------------------------------------------------------ *
 * Event catalog
 * ------------------------------------------------------------------ */

type WebsiteCheckerEvent =
  | 'website_checker_compared'
  | 'website_checker_copied'
  | 'website_checker_search_clicked'

type WebsiteCheckerProps = { checker_input: 'example' | 'custom' }

/**
 * The only event names that may be pushed. Adding a name here is the one place
 * a new event gets defined, so a typo at a call site is a compile error.
 */
export type AnalyticsEvent =
  | WebsiteCheckerEvent
  | 'outreach_question_copied'
  | 'outreach_example_csv_clicked'
  | 'territory_search_setup'
  | 'territory_preview_completed'
  | 'territory_preview_signup_clicked'
  | 'signup_completed'
  | 'trial_started'
  | 'search_run'
  | 'first_lead_search'
  | 'first_nonempty_lead_search'
  | 'first_lead_saved'
  | 'first_verified_lead_saved'
  | 'lead_save_attempted'
  | 'lead_save_outcome'
  | 'lead_saved'
  | 'follow_up_completed'
  | 'checkout_started'
  | 'first_territory_request_submitted'
  | 'free_audit_started'
  | 'free_audit_completed'
  | 'free_audit_cta_clicked'

export type PlanName = 'pro' | 'agency'

/** 'unknown' is used when the billing period cannot be resolved server side. */
export type BillingPeriod = 'monthly' | 'annual' | 'unknown'

/** Coarse buckets so result counts are usable in reports without being noisy. */
export type ResultBucket = '0' | '1-10' | '11-25' | '26-50' | '51-100' | '100+'

/**
 * Props allowed per event. `track` is generic over the event name, so passing
 * the wrong shape for an event is a compile error.
 */
export interface AnalyticsEventProps {
  outreach_question_copied: { example_task: Example['id'] }
  outreach_example_csv_clicked: { example_task: Example['id'] }
  /** Checker milestones carry no domains, list sizes or clipboard contents. */
  website_checker_compared: WebsiteCheckerProps
  website_checker_copied: WebsiteCheckerProps
  website_checker_search_clicked: WebsiteCheckerProps
  /** A visitor submitted a marketing search form. */
  territory_search_setup: {
    location_type: 'us_zip' | 'city_or_postal'
    category_selected: boolean
    entry_page?: 'home' | 'web_design_leads'
  }
  /** Guest results rendered. Keep separate from signed-in search activation. */
  territory_preview_completed: {
    entry_page: 'home' | 'web_design_leads'
    found: boolean
  }
  territory_preview_signup_clicked: {
    entry_page: 'home' | 'web_design_leads'
    preview_shown: boolean
  }
  /** Fired once a signup succeeds, before any redirect to Stripe. */
  signup_completed: {
    /** True when the visitor arrived from a trial CTA and a plan was preselected. */
    trial_selected: boolean
    plan?: PlanName | null
    billing?: BillingPeriod
  }
  /**
   * Fired once per Stripe Checkout session that confirms an existing trial.
   * Paid subscriptions are measured via Stripe's invoice.paid event.
   */
  trial_started: {
    plan: string
    billing: BillingPeriod
  }
  /** Fired on a successful lead search. Never carries the raw query. */
  search_run: {
    /**
     * Whether the API served the shared cached pool. Null when the response
     * does not expose it (bulk searches merge several responses).
     */
    from_cache: boolean | null
    result_bucket: ResultBucket
  }
  /** First successful Find Leads search observed in this browser. */
  first_lead_search: Record<string, never>
  /** First current, nonempty Find Leads result observed in this browser. */
  first_nonempty_lead_search: Record<string, never>
  /** First confirmed new save after that search, including saves without a website check. */
  first_lead_saved: { within_24_hours: boolean }
  /** First saved prospect with a fresh website finding after the measured search. */
  first_verified_lead_saved: { within_five_minutes: boolean }
  /** Confirmed prospecting actions for measuring repeat use. */
  lead_save_attempted: { bulk: boolean }
  lead_save_outcome: {
    bulk: boolean
    outcome: 'saved' | 'existing' | 'partial' | 'limit' | 'auth' | 'rate_limit' | 'unconfirmed' | 'error'
  }
  lead_saved: Record<string, never>
  follow_up_completed: Record<string, never>
  /**
   * Owned by the pricing page. Fired when the visitor clicks a plan CTA and we
   * are about to hand off to Stripe Checkout, BEFORE the redirect.
   *
   * Call signature for the pricing page:
   *
   *   import { track } from '@/lib/analytics'
   *   track('checkout_started', {
   *     plan: 'pro',            // 'pro' | 'agency'
   *     billing: 'monthly',     // 'monthly' | 'annual'
   *     promo: false,           // optional, true when the 15% welcome coupon applies
   *   })
   *
   * Fire it before `window.location.href = payload.url` so the push lands while
   * the page is still alive. Do not pass an email, a name or a customer id.
   */
  checkout_started: {
    plan: PlanName
    billing: BillingPeriod
    promo?: boolean
  }
  /** Public founder-help form. Never carries the territory, name, or email. */
  first_territory_request_submitted: {
    has_notes: boolean
  }
  /** Anonymous checker at /free-audit. Never carries the business name. */
  free_audit_started: {
    has_city: boolean
  }
  /** Fired when a report renders (found) or the lookup returns nothing. */
  free_audit_completed: {
    found: boolean
  }
  /** The signup CTA inside a rendered free-audit report. */
  free_audit_cta_clicked: {
    placement: 'result' | 'empty_state'
  }
}

/* ------------------------------------------------------------------ *
 * Consent
 * ------------------------------------------------------------------ */

export const ANALYTICS_CONSENT_KEY = 'leadzip_cookie_consent'
export const ANALYTICS_CONSENT_EVENT = 'leadzip:analytics-consent-changed'
const FIRST_PROSPECT_SEARCH_STORAGE_KEY = 'leadzip_first_prospect_search'
const FIRST_NONEMPTY_SEARCH_STORAGE_KEY = 'leadzip_first_nonempty_search'
const FIRST_SAVE_WINDOW_MS = 5 * 60_000
const ACTIVATION_WINDOW_MS = 24 * 60 * 60_000

export type AnalyticsConsent = 'all' | 'necessary'

// Session fallback for browsers that block Web Storage. It is intentionally
// not persisted; those visitors are asked again after a full reload.
let memoryConsent: AnalyticsConsent | null = null

/**
 * Read the stored choice. Unknown/legacy values are deliberately treated as
 * no choice so analytics stays off and the banner can ask again.
 */
export function readAnalyticsConsent(): AnalyticsConsent | null {
  if (typeof window === 'undefined') return null
  try {
    const value = window.localStorage.getItem(ANALYTICS_CONSENT_KEY)
    return value === 'all' || value === 'necessary' ? value : memoryConsent
  } catch {
    return memoryConsent
  }
}

export function hasAnalyticsConsent(): boolean {
  return readAnalyticsConsent() === 'all'
}

/**
 * Persist a choice, update Google Consent Mode when its bootstrap is present,
 * then notify the consent-gated script loader. Storage can be unavailable in
 * hardened browsers; the in-page update still works for the current visit.
 */
export function setAnalyticsConsent(choice: AnalyticsConsent): void {
  if (typeof window === 'undefined') return
  memoryConsent = choice

  try {
    window.localStorage.setItem(ANALYTICS_CONSENT_KEY, choice)
  } catch {
    // The banner still closes and the current page can honor the user's choice.
  }

  if (choice === 'necessary') {
    clearGclid()
    for (const getStore of [() => window.localStorage, () => window.sessionStorage]) {
      try {
        getStore().removeItem(FIRST_PROSPECT_SEARCH_STORAGE_KEY)
        getStore().removeItem(FIRST_NONEMPTY_SEARCH_STORAGE_KEY)
      } catch {
        // Storage may be blocked.
      }
    }
  }

  try {
    const w = window as WindowWithAnalytics
    w.gtag?.('consent', 'update', {
      analytics_storage: choice === 'all' ? 'granted' : 'denied',
      // Advertising storage follows the same explicit choice: Accept All
      // grants it (required for Google Ads conversion measurement and
      // remarketing); Necessary-only keeps every signal denied.
      ad_storage: choice === 'all' ? 'granted' : 'denied',
      ad_user_data: choice === 'all' ? 'granted' : 'denied',
      ad_personalization: choice === 'all' ? 'granted' : 'denied',
    })
    if (choice === 'all') configureDirectGa4(w)
  } catch {
    // A broken Google queue must not prevent the app from honoring the choice.
  }

  try {
    window.dispatchEvent(
      new CustomEvent<AnalyticsConsent>(ANALYTICS_CONSENT_EVENT, {
        detail: choice,
      }),
    )
  } catch {
    // Consent signaling must never break the product.
  }
}

/* ------------------------------------------------------------------ *
 * dataLayer plumbing
 * ------------------------------------------------------------------ */

type DataLayerRecord = Record<string, unknown>

// Declared locally rather than as a `declare global` so this file cannot
// collide with a dataLayer typing added elsewhere in the app.
type WindowWithAnalytics = Window & {
  dataLayer?: unknown[]
  gtag?: (...args: unknown[]) => void
  __leadzipGa4Configured?: boolean
}

const GTM_ID = process.env.NEXT_PUBLIC_GTM_ID
const GA4_ID = process.env.NEXT_PUBLIC_GA4_ID || process.env.NEXT_PUBLIC_GA

function getDataLayer(): unknown[] | null {
  if (typeof window === 'undefined') return null
  try {
    const w = window as WindowWithAnalytics
    if (!Array.isArray(w.dataLayer)) w.dataLayer = []
    return w.dataLayer
  } catch {
    return null
  }
}

function getGtag(): WindowWithAnalytics['gtag'] {
  if (typeof window === 'undefined') return undefined
  try {
    return (window as WindowWithAnalytics).gtag
  } catch {
    return undefined
  }
}

function configureDirectGa4(w: WindowWithAnalytics): void {
  if (GTM_ID || !GA4_ID || !w.gtag || w.__leadzipGa4Configured) return
  w.__leadzipGa4Configured = true
  w.gtag('js', new Date())
  w.gtag('config', GA4_ID)
}

/**
 * Send a typed event through the configured Google analytics installation.
 *
 * No-ops during SSR and never throws. Props are optional so a bare
 * `track('some_event')` stays legal, but every event above defines the shape it
 * expects and TypeScript enforces it when props are supplied.
 */
export function track<E extends AnalyticsEvent>(
  event: E,
  props?: AnalyticsEventProps[E],
): void {
  try {
    if (!hasAnalyticsConsent()) return

    // Safety net: an ad click can land on a page that soft-navigates before the
    // startup hook runs, so re-check the URL on every event. No-op when the URL
    // carries no gclid.
    captureGclid()

    if (GTM_ID) {
      const dataLayer = getDataLayer()
      if (!dataLayer) return
      const payload: DataLayerRecord = { event, ...(props ?? {}) }
      dataLayer.push(payload)
      return
    }

    if (GA4_ID) {
      // Queue config before the event when consent was granted during this
      // visit. (For a saved grant, the root bootstrap already did this.)
      configureDirectGa4(window as WindowWithAnalytics)
      getGtag()?.('event', event, props ?? {})
    }
  } catch {
    // Swallowed on purpose. Broken analytics must never break a signup.
  }
}

/**
 * Count each consented step once per checker mount and input mode. Editing
 * the example starts the custom path. Nothing is stored across visits.
 */
export function createWebsiteCheckerTracker() {
  const recorded = new Set<string>()
  return (event: WebsiteCheckerEvent, isExample: boolean) => {
    if (!hasAnalyticsConsent()) return
    const mode = isExample ? 'example' : 'custom'
    const key = `${event}:${mode}`
    if (recorded.has(key)) return
    recorded.add(key)
    track(event, { checker_input: mode })
  }
}

/** Map a raw result count onto a reporting bucket. */
export function bucketResultCount(count: number): ResultBucket {
  if (!Number.isFinite(count) || count <= 0) return '0'
  if (count <= 10) return '1-10'
  if (count <= 25) return '11-25'
  if (count <= 50) return '26-50'
  if (count <= 100) return '51-100'
  return '100+'
}

/* ------------------------------------------------------------------ *
 * GCLID capture (Google Ads offline conversion import)
 * ------------------------------------------------------------------ */

/** First-party cookie holding the Google click id. */
export const GCLID_COOKIE = 'lz_gclid'

// Bind the pilot to one click so a later Google Ads click cannot inherit it.
const WEB_DESIGN_PILOT_CLICK_COOKIE = 'lz_web_design_pilot_click'

/** 90 days, matching the default Google Ads click-through conversion window. */
const GCLID_MAX_AGE_SECONDS = 60 * 60 * 24 * 90

/**
 * Google click ids are url-safe base64-ish. Anything outside this set is
 * rejected rather than sanitized, so nothing can be smuggled into the cookie
 * header or into a log line downstream.
 */
const GCLID_PATTERN = /^[A-Za-z0-9._-]{1,512}$/

/**
 * Read the gclid query param off the current URL and persist it to a
 * first-party cookie for 90 days, SameSite=Lax.
 *
 * Returns the gclid now in storage (the freshly captured one, or the previously
 * stored one when the URL has none). Safe to call on every page and on every
 * event: it is a no-op when there is nothing new to capture.
 */
export function captureGclid(): string | null {
  return captureGoogleAdsAttribution()?.gclid ?? null
}

/** Read the allowlisted pilot campaign for signup, including a freshly tagged URL. */
export function readPilotAcquisitionCampaign(): typeof WEB_DESIGN_PILOT_CAMPAIGN | null {
  return captureGoogleAdsAttribution()?.campaign ?? null
}

function captureGoogleAdsAttribution(): { gclid: string | null; campaign: typeof WEB_DESIGN_PILOT_CAMPAIGN | null } | null {
  if (typeof window === 'undefined' || !hasAnalyticsConsent()) return null
  try {
    const params = new URLSearchParams(window.location.search)
    const fromUrl = params.get('gclid')
    const pilotClick = readClickIdCookie(WEB_DESIGN_PILOT_CLICK_COOKIE)
    if (!fromUrl || !GCLID_PATTERN.test(fromUrl)) {
      const gclid = readGclid()
      return { gclid, campaign: gclid && gclid === pilotClick ? WEB_DESIGN_PILOT_CAMPAIGN : null }
    }

    const source = params.get('utm_source')
    const medium = params.get('utm_medium')
    const campaign = params.get('utm_campaign')
    const taggedPilot = source === 'google' && medium === 'cpc' && campaign === WEB_DESIGN_PILOT_CAMPAIGN
    const samePilotClick = fromUrl === pilotClick && source === null && medium === null && campaign === null
    const isPilot = taggedPilot || samePilotClick

    if (isPilot) writeClickIdCookie(WEB_DESIGN_PILOT_CLICK_COOKIE, fromUrl, GCLID_MAX_AGE_SECONDS)
    else if (pilotClick) writeClickIdCookie(WEB_DESIGN_PILOT_CLICK_COOKIE, '', 0)
    writeClickIdCookie(GCLID_COOKIE, fromUrl, GCLID_MAX_AGE_SECONDS)
    return { gclid: fromUrl, campaign: isPilot ? WEB_DESIGN_PILOT_CAMPAIGN : null }
  } catch {
    return null
  }
}

/** Remove attribution storage when analytics consent is denied or withdrawn. */
export function clearGclid(): void {
  writeClickIdCookie(GCLID_COOKIE, '', 0)
  writeClickIdCookie(WEB_DESIGN_PILOT_CLICK_COOKIE, '', 0)
}

function writeClickIdCookie(name: string, clickId: string, maxAge: number): void {
  if (typeof document === 'undefined') return
  try {
    const secure = typeof window !== 'undefined' && window.location.protocol === 'https:' ? '; Secure' : ''
    document.cookie = `${name}=${encodeURIComponent(clickId)}; Max-Age=${maxAge}; Path=/; SameSite=Lax${secure}`
  } catch {
    // Attribution is best effort when cookies are unavailable.
  }
}

/** Read the stored gclid, or null when there is none. */
export function readGclid(): string | null {
  return readClickIdCookie(GCLID_COOKIE)
}

function readClickIdCookie(name: string): string | null {
  if (typeof document === 'undefined') return null
  try {
    for (const part of document.cookie.split(';')) {
      const [rawName, ...rest] = part.split('=')
      if (rawName.trim() !== name) continue
      const value = decodeURIComponent(rest.join('=').trim())
      return GCLID_PATTERN.test(value) ? value : null
    }
    return null
  } catch {
    return null
  }
}

/* ------------------------------------------------------------------ *
 * Once-per-token dedupe
 * ------------------------------------------------------------------ */

/** One bounded key rather than one key per token, so storage cannot grow forever. */
const DEDUPE_STORAGE_KEY = 'lz_analytics_seen'
const DEDUPE_MAX_TOKENS = 50

/** Last resort when both web storages are blocked (private mode, hardened browsers). */
const memorySeen = new Set<string>()

/**
 * localStorage first, sessionStorage second.
 *
 * localStorage matters here: the checkout success URL can be reopened in a new
 * tab, restored by session restore, or bookmarked, and sessionStorage would be
 * empty in all three cases and let the primary conversion double count.
 */
function pickStore(): Storage | null {
  if (typeof window === 'undefined') return null
  const probe = '__lz_probe__'
  for (const read of [() => window.localStorage, () => window.sessionStorage]) {
    try {
      const store = read()
      store.setItem(probe, '1')
      store.removeItem(probe)
      return store
    } catch {
      // Blocked. Fall through to the next candidate.
    }
  }
  return null
}

function markInMemory(token: string): boolean {
  if (memorySeen.has(token)) return false
  memorySeen.add(token)
  return true
}

/**
 * Returns true the FIRST time a token is seen on this device and false forever
 * after. Used to make a conversion event fire exactly once.
 */
export function markOnce(token: string): boolean {
  if (typeof window === 'undefined' || !token) return false

  const store = pickStore()
  if (!store) return markInMemory(token)

  try {
    const raw = store.getItem(DEDUPE_STORAGE_KEY)
    const parsed: unknown = raw ? JSON.parse(raw) : []
    const seen = Array.isArray(parsed)
      ? parsed.filter((entry): entry is string => typeof entry === 'string')
      : []

    if (seen.includes(token)) return false

    seen.unshift(token)
    store.setItem(DEDUPE_STORAGE_KEY, JSON.stringify(seen.slice(0, DEDUPE_MAX_TOKENS)))
    return true
  } catch {
    // Corrupt JSON or a quota error. Degrade to in-memory rather than re-firing.
    return markInMemory(token)
  }
}

/** Record the first successful search and retain only its start time in the browser. */
export function recordFirstLeadSearch(startedAt: number): void {
  recordSearchStart(FIRST_PROSPECT_SEARCH_STORAGE_KEY, 'first_lead_search', startedAt)
}

export function recordFirstNonemptyLeadSearch(startedAt: number): void {
  recordSearchStart(FIRST_NONEMPTY_SEARCH_STORAGE_KEY, 'first_nonempty_lead_search', startedAt)
}

function recordSearchStart(
  storageKey: string,
  event: 'first_lead_search' | 'first_nonempty_lead_search',
  startedAt: number,
): void {
  if (!hasAnalyticsConsent() || !Number.isFinite(startedAt) || startedAt > Date.now()) return
  const store = pickStore()
  if (!store) return
  try {
    if (store.getItem(storageKey)) return
    store.setItem(storageKey, String(startedAt))
    track(event)
  } catch {
    // A failed measurement must not affect a search.
  }
}

/** Call only after the save API confirms a newly inserted prospect. */
export function recordFirstLeadSave(): void {
  recordSaveAfterSearch(FIRST_NONEMPTY_SEARCH_STORAGE_KEY, (elapsed) => {
    track('first_lead_saved', { within_24_hours: elapsed <= ACTIVATION_WINDOW_MS })
  })
}

/** Call after a newly saved prospect has fresh checked website evidence. */
export function recordFirstVerifiedLeadSave(): void {
  recordSaveAfterSearch(FIRST_PROSPECT_SEARCH_STORAGE_KEY, (elapsed) => {
    track('first_verified_lead_saved', { within_five_minutes: elapsed <= FIRST_SAVE_WINDOW_MS })
  })
}

function recordSaveAfterSearch(storageKey: string, report: (elapsed: number) => void): void {
  if (!hasAnalyticsConsent()) return
  const store = pickStore()
  if (!store) return
  try {
    const startedAt = Number(store.getItem(storageKey) ?? Number.NaN)
    const elapsed = Date.now() - startedAt
    if (!Number.isFinite(elapsed) || elapsed < 0) return
    store.setItem(storageKey, 'saved')
    report(elapsed)
  } catch {
    // A failed measurement must not affect a save.
  }
}

/* ------------------------------------------------------------------ *
 * Existing trial conversion
 * ------------------------------------------------------------------ */

/**
 * Fire `trial_started` at most once per Stripe Checkout session.
 *
 * The dashboard is a normal page: it can be refreshed, back-navigated to, or
 * reopened from history with `?payment=success&session_id=...` still attached.
 * Dedupe is keyed on the Stripe session id and persisted, so only the first
 * arrival for a given checkout counts.
 *
 * Returns true when the event was actually pushed, which is what the dedupe
 * test asserts on.
 */
export function trackTrialStartedOnce(
  sessionId: string | null | undefined,
  plan: string,
  billing: BillingPeriod,
): boolean {
  if (typeof window === 'undefined') return false
  if (!hasAnalyticsConsent()) return false
  // Without a session id there is nothing stable to dedupe on, and firing would
  // risk double counting the conversion. Stripe's success_url always
  // includes it, so this only skips hand-crafted URLs.
  if (!sessionId) return false
  if (!markOnce(`trial_started:${sessionId}`)) return false

  track('trial_started', { plan, billing })
  return true
}

/**
 * Renders nothing. Exists so a server component (the dashboard page) can fire
 * `trial_started` on the client without becoming a client component itself.
 */
export function TrialStartedTracker({
  sessionId,
  plan,
  billing,
}: {
  sessionId: string | null
  plan: string
  billing: BillingPeriod
}): null {
  useEffect(() => {
    const send = () => trackTrialStartedOnce(sessionId, plan, billing)
    const sendAfterGrant = (event: Event) => {
      if ((event as CustomEvent<AnalyticsConsent>).detail === 'all') send()
    }

    send()
    window.addEventListener(ANALYTICS_CONSENT_EVENT, sendAfterGrant)
    return () => window.removeEventListener(ANALYTICS_CONSENT_EVENT, sendAfterGrant)
  }, [sessionId, plan, billing])

  return null
}
