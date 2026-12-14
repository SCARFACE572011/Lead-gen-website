"use client";

import { useState, useEffect, Suspense } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  Check,
  X,
  ArrowRight,
  Shield,
  CreditCard,
  Loader2,
  Snowflake,
  ChevronDown,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { useHolidayOffer } from "@/components/HolidayOfferProvider";
import { SiteHeader, SiteFooter } from "@/components/marketing/MarketingChrome";
import backdrop from "@/components/marketing/SeasonalBackdrop.module.css";
import { cn } from "@/lib/utils";
import { track } from "@/lib/analytics";
import { HOLIDAY_OFFER_PERCENT } from "@/lib/holidayOffer";
import { formatPlanPrice, getPlanPriceCents } from "@/lib/planPricing";
import { PLAN_POLICY } from "@/lib/planPolicy";
import { isOverturePilotUi } from "@/lib/providers/overturePilotCoverage";

/* ─── Types ─── */
type BillingCycle = "monthly" | "annual";
type PaidPlan = "pro" | "agency";

interface PlanFeature {
  label: string;
  included: boolean;
  note?: string;
  legacyOnly?: boolean;
}

interface Plan {
  name: string;
  description: string;
  cta: string;
  ctaHref: string;
  popular: boolean;
  /** Same four rows on every card so plans can be diffed straight across. */
  readouts: { label: string; value: string }[];
  features: PlanFeature[];
  accentColor: string;
}

/* ─── Plan data ───
   The limits below reflect the policies enforced by the routes and SQL.
   Feature lists are derived from
   the shipped code, not from aspiration: the only limits marked "not included"
   are the ones a route actually enforces. Everything listed as included is
   live today. If a policy value changes, change it there first and mirror it
   here, in src/app/pricing/layout.tsx, and in src/app/api/chat/knowledge.ts. */
const PLANS: Plan[] = [
  {
    name: "Free",
    description: "Build your first shortlist by saving one lead at a time.",
    cta: "Get Started Free",
    ctaHref: "/signup",
    popular: false,
    accentColor: "#79705F",
    readouts: [
      { label: "Live searches", value: `${PLAN_POLICY.free.liveSearchesPerMonth} / mo` },
      { label: "Email credits", value: "5 lifetime" },
      { label: "Saved leads", value: "25" },
      { label: "Seats", value: "1" },
    ],
    features: [
      { label: `${PLAN_POLICY.free.liveSearchesPerMonth} new live territory searches per month`, included: true },
      { label: "25 saved leads and 3 saved searches", included: true },
      { label: "5 welcome email credits", included: true },
      { label: "Lead scoring and Digital Health Scores", included: true, legacyOnly: true },
      { label: "3 shareable audit reports per month", included: true, legacyOnly: true },
      { label: "Every search filter and quick preset", included: true },
      { label: "CSV export", included: true, note: "First 25 rows" },
      { label: "Cached reruns and filter refinements stay free", included: true },
      { label: "Bulk ZIP search", included: false },
      { label: "New-business alert emails", included: false },
    ],
  },
  {
    name: "Pro",
    description: "Select several leads and save them together.",
    cta: "Choose Pro",
    ctaHref: "/signup?plan=pro",
    popular: true,
    accentColor: "#FF4D23",
    readouts: [
      { label: "Live searches", value: "100 / mo" },
      { label: "Email credits", value: "100 / mo" },
      { label: "Saved leads", value: "1,000" },
      { label: "Seats", value: "1" },
    ],
    features: [
      { label: "Everything in Free, plus:", included: true },
      {
        label: "100 new live territory searches per month; cached reruns stay free",
        included: true,
      },
      {
        label: "100 business email credits per calendar month",
        included: true,
      },
      {
        label:
          "Full CSV, white-label PDF, and CRM push to HubSpot, Pipedrive or GoHighLevel",
        included: true,
      },
      {
        // FEATURE_MONTHLY_LIMITS.audit_reports caps Pro at 25/mo — say so.
        label: "25 shareable audit reports per month",
        included: true,
        legacyOnly: true,
      },
      {
        label:
          "Outreach in 5 formats: cold email, proposal, WhatsApp, LinkedIn, call script",
        included: true,
      },
      {
        label: "Map view, pipeline board, and Market Gap Finder",
        included: true,
      },
      {
        label: "Bulk search up to 10 ZIP codes at once",
        included: true,
      },
      {
        label: "1,000 saved leads, 25 saved searches, and 10 active alerts",
        included: true,
      },
    ],
  },
  {
    name: "Agency",
    description: "Save leads in bulk and share a workspace with your team.",
    cta: "Choose Agency",
    ctaHref: "/signup?plan=agency",
    popular: false,
    accentColor: "#0C2B24",
    readouts: [
      { label: "Live searches", value: "300 / mo pooled" },
      { label: "Email credits", value: "500 / mo pooled" },
      { label: "Saved leads", value: "10,000" },
      { label: "Seats", value: "5" },
    ],
    features: [
      { label: "Everything in Pro", included: true },
      { label: "300 pooled live searches and 500 pooled email credits per month", included: true },
      { label: "10,000 saved leads", included: true },
      { label: "100 shared saved searches and 50 active alerts", included: true },
      {
        label: "Team workspace with 5 total seats and shared usage",
        included: true,
      },
      { label: "Bulk search up to 25 ZIP codes at once", included: true },
      { label: "Public API access with 500 requests per day", included: true },
      { label: "Up to 3 CRM connections", included: true },
      { label: "Priority support and onboarding", included: true },
    ],
  },
];

/* ─── Pricing FAQ ───
   Mirrored verbatim into the FAQPage JSON-LD in src/app/pricing/layout.tsx.
   If you edit this copy, edit that list too or the rich result drifts from
   the page. */
const PRICING_FAQS = [
  {
    q: "Can I switch plans later?",
    a: "Yes. You can upgrade or downgrade your plan at any time. Changes take effect at the start of your next billing cycle.",
  },
  {
    q: "When will I be charged?",
    a: "New Pro and Agency subscriptions start when you pay at checkout. They renew at the end of each billing period until canceled. You can use the Free plan without a card.",
  },
  {
    q: "What payment methods do you accept?",
    a: "All major credit and debit cards, processed by Stripe. Checkout is card only.",
  },
];

/* ─── Plan card ─── */
function PlanCard({
  plan,
  billing,
  holidayOffer,
  onUpgrade,
  pendingCheckout,
  checkoutError,
  highlighted,
}: {
  plan: Plan;
  billing: BillingCycle;
  holidayOffer: ReturnType<typeof useHolidayOffer>;
  onUpgrade: (plan: PaidPlan, billing: BillingCycle) => void;
  pendingCheckout: PaidPlan | null;
  /** Checkout failure for THIS plan, rendered inline beside its CTA. */
  checkoutError: string | null;
  /** ?plan= named this card — ring it and let the mount effect scroll to it. */
  highlighted: boolean;
}) {
  const planKey = plan.name.toLowerCase();
  const paidPlan = planKey === "pro" || planKey === "agency" ? planKey : null;
  const priceCents = paidPlan ? getPlanPriceCents(paidPlan, billing) : 0;
  const showDiscount = !!paidPlan && holidayOffer !== "off";
  const isLoading = pendingCheckout === planKey;
  const localPreview = holidayOffer === "preview" || (process.env.NODE_ENV === "development" && holidayOffer === "off");

  /* Pro is the highlighted, dark map-green tier */
  const onDark = plan.popular;

  /* CTA rendering */
  let ctaButton: React.ReactNode;

  if (!paidPlan) {
    ctaButton = (
      <Link href={plan.ctaHref} className="mb-6 inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-lg border border-ink/25 bg-white text-sm font-bold text-ink hover:bg-paper-2">
        {plan.cta}
        <ArrowRight className="size-3.5" aria-hidden="true" />
      </Link>
    );
  } else {
    const checkoutClass = cn(
      "h-11 w-full rounded-lg text-sm font-bold disabled:opacity-70",
      // Signal bright is reserved for forest. Agency stays grounded in ink.
      onDark ? "bg-signal-bright text-forest-900 hover:bg-[#FF6A45]" : "bg-ink text-paper hover:bg-ink-soft"
    );
    const planParams = new URLSearchParams({ plan: paidPlan, billing });
    ctaButton = (
      <div className="mb-6">
        {localPreview ? (
          <Link
            href={`/signup?${planParams.toString()}`}
            className={cn(checkoutClass, "inline-flex items-center justify-center gap-2")}
          >
            {plan.cta} <ArrowRight aria-hidden="true" className="size-4" />
          </Link>
        ) : (
          <Button
            onClick={() => onUpgrade(paidPlan, billing)}
            disabled={!!pendingCheckout}
            className={checkoutClass}
          >
            {isLoading ? (
              <><Loader2 aria-hidden="true" className="mr-1.5 h-3.5 w-3.5 motion-safe:animate-spin" /> Redirecting…</>
            ) : (
              <>{plan.cta}<ArrowRight aria-hidden="true" className="ml-1.5 h-3.5 w-3.5" /></>
            )}
          </Button>
        )}
        {checkoutError && (
          <p
            role="alert"
            className="mt-2 rounded-xl bg-signal-50 px-3 py-2 text-center text-xs font-medium text-signal-600"
          >
            {checkoutError}
          </p>
        )}
        <p
          className={cn(
            "mt-2 text-center text-xs",
            onDark ? "text-white/60" : "text-stone"
          )}
        >
          Stripe shows your first charge and renewal terms at checkout.
        </p>
      </div>
    );
  }

  return (
    <div
      id={`plan-${planKey}`}
      className={cn(
        "relative flex min-w-0 scroll-mt-32 flex-col rounded-2xl border p-5 sm:p-6",
        onDark
          ? "border-forest bg-forest text-white"
          : "border-sand bg-white",
        highlighted && "ring-2 ring-signal-bright ring-offset-2 ring-offset-paper"
      )}
    >
      <div className="mb-6">
        <div className="mb-3 flex min-h-7 flex-wrap items-center justify-between gap-x-2">
          <h3 className={cn("font-display text-lg font-extrabold", onDark ? "text-lime" : "text-ink")}>
            {plan.name}
          </h3>
          {plan.popular && <span className="text-xs font-bold text-white/80">Most popular</span>}
        </div>
        <div className="mb-2 flex flex-wrap items-baseline gap-x-2 gap-y-1">
          <div className="inline-flex items-baseline gap-1 whitespace-nowrap">
            <span className={cn("font-display text-[2.5rem] leading-none font-extrabold tracking-tight xl:text-5xl", onDark ? "text-white" : "text-ink")}>
              {formatPlanPrice(priceCents)}
            </span>
            <span className={cn("text-sm", onDark ? "text-white/60" : "text-stone")}>
              {paidPlan && billing === "annual" ? "/yr" : "/mo"}
            </span>
          </div>
          {showDiscount && (
            <Badge className="shrink-0 self-center rounded-full border-0 bg-[#F3D58E] px-2.5 py-1 text-xs font-bold text-[#662431]">
              {HOLIDAY_OFFER_PERCENT}% off
            </Badge>
          )}
        </div>
        <p className={cn("text-sm font-medium", onDark ? "text-white/85" : "text-ink-soft")}>
          {paidPlan ? `Billed ${billing === "annual" ? "yearly" : "monthly"}.` : "No credit card required."}
        </p>
        <p
          className={cn(
            "mt-3 text-sm leading-relaxed lg:min-h-[2lh]",
            onDark ? "text-white/70" : "text-ink-soft"
          )}
        >
          {plan.description}
        </p>
      </div>

      {/* Cross-tier readout: the same four rows on every card, in the mono
          instrument voice, so the eye can diff plans straight across.
          Values mirror PLAN_POLICY (planPolicy.ts). Hairlines follow the
          card's surface: sand on light, translucent paper on forest
          (DESIGN.md border rule). */}
      <dl
        className={cn(
          "mb-6 divide-y border-y",
          onDark ? "divide-white/12 border-white/12" : "divide-sand border-sand"
        )}
      >
        {plan.readouts.map((row) => (
          <div
            key={row.label}
            className="flex items-baseline justify-between gap-3 py-2"
          >
            <dt
              className={cn("text-sm", onDark ? "text-white/75" : "text-stone")}
            >
              {row.label}
            </dt>
            <dd
              className={cn(
                "text-right text-sm font-bold tabular-nums",
                onDark ? "text-white" : "text-ink"
              )}
            >
              {row.value}
            </dd>
          </div>
        ))}
      </dl>

      {/* CTA */}
      {ctaButton}

      {/* Divider */}
      <div
        className={cn(
          "mb-5 border-t",
          onDark ? "border-white/12" : "border-sand"
        )}
      />

      {/* Features */}
      <ul className="flex-1 space-y-3">
        {plan.features.map((f, i) => (
          <li key={i} className="flex items-start gap-2.5">
            {f.included ? (
              <Check
                className={cn(
                  "mt-0.5 h-4 w-4 shrink-0",
                  onDark ? "text-lime" : "text-signal"
                )}
              />
            ) : (
              <X
                className={cn(
                  // this glyph is the only VISUAL "not included" marker
                  // (screen readers get the sr-only prefix below), so it
                  // needs the 3:1 non-text minimum. sand measured 1.30:1 on
                  // the white card — invisible; stone is 5.59:1. white/60 on
                  // forest is 6.32:1.
                  "mt-0.5 h-4 w-4 shrink-0",
                  onDark ? "text-white/60" : "text-stone"
                )}
              />
            )}
            <span
              className={cn(
                "text-sm",
                f.included
                  ? onDark
                    ? "text-white/90"
                    : "text-ink-soft"
                  : onDark
                    ? // the label of a feature you do NOT get is still
                      // content: /70 measures 8.06:1 on forest, still clearly
                      // quieter than included rows' /90 (12.51:1)
                      "text-white/70"
                    : "text-stone"
              )}
            >
              {!f.included && <span className="sr-only">Not included: </span>}
              {f.label}
              {f.note && (
                <span
                  className={cn(
                    "ml-1.5 rounded-full px-1.5 py-0.5 text-[11px] font-semibold",
                    onDark
                      ? "bg-white/10 text-white/70"
                      : "bg-paper-2 text-stone"
                  )}
                >
                  {f.note}
                </span>
              )}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/* ─── Payment banner (uses useSearchParams — must be inside Suspense) ─── */
function PaymentBanner() {
  // Next captured the search params at navigation time, so this banner keeps
  // rendering even after the URL bar is cleaned. The cleanup itself lives in
  // PricingPage's mount effect, AFTER ?plan= and ?billing= have been read —
  // this component used to delete ?plan= unread.
  const searchParams = useSearchParams();
  const paymentStatus = searchParams.get("payment");

  if (paymentStatus === "success") {
    return (
      <div className="mb-8 rounded-2xl border border-forest/20 bg-lime/20 p-4 text-center font-medium text-forest">
        Payment successful! Welcome to LeadZipp — your plan is active.
      </div>
    );
  }
  if (paymentStatus === "cancelled") {
    return (
      <div className="mb-8 rounded-2xl border border-signal/25 bg-signal-50 p-4 text-center text-signal-600">
        Payment canceled. You can upgrade anytime from the pricing page.
      </div>
    );
  }
  return null;
}

/* ─── Main pricing page ─── */
export default function PricingPage() {
  const pilot = isOverturePilotUi();
  const holidayOffer = useHolidayOffer();
  const holidayActive = holidayOffer !== "off";
  const [billing, setBilling] = useState<BillingCycle>("monthly");
  const [pendingCheckout, setPendingCheckout] = useState<PaidPlan | null>(null);
  const [highlightedPlan, setHighlightedPlan] = useState<PaidPlan | null>(
    null
  );
  const [checkoutError, setCheckoutError] = useState<{
    plan: PaidPlan;
    message: string;
  } | null>(null);

  useEffect(() => {
    // Read ?plan= and ?billing= BEFORE cleaning the URL. Pricing links can
    // name a plan (marketing pages, the signup round trip): honor the choice
    // by lighting up that card and matching the billing toggle. Reading
    // window.location keeps the page body out of a Suspense boundary; a
    // checkout return (?payment=...) is not a preselection, so it only shows
    // the banner.
    const params = new URLSearchParams(window.location.search);
    const plan = params.get("plan");
    if (!params.has("payment") && (plan === "pro" || plan === "agency")) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setHighlightedPlan(plan);
      if (params.get("billing") === "annual") setBilling("annual");
    }
    // Preserve explicit holiday selections so this landing link can be
    // reopened after email confirmation or after choosing to log in.
    const transientKeys = params.get("offer") === "holiday"
      ? ["payment"]
      : ["payment", "plan", "billing"];
    if (transientKeys.some((key) => params.has(key))) {
      const url = new URL(window.location.href);
      for (const key of transientKeys) url.searchParams.delete(key);
      window.history.replaceState({}, "", url.toString());
    }
  }, []);

  useEffect(() => {
    if (!highlightedPlan) return;
    const holidaySelection = new URLSearchParams(window.location.search).get("offer") === "holiday";
    document.getElementById(`plan-${highlightedPlan}`)?.scrollIntoView({
      block: holidaySelection ? "start" : "center",
      behavior: holidaySelection || window.matchMedia("(prefers-reduced-motion: reduce)").matches
        ? "auto"
        : "smooth",
    });
  }, [highlightedPlan, holidayOffer]);

  async function handleUpgrade(plan: PaidPlan, billingCycle: BillingCycle) {
    setPendingCheckout(plan)
    setCheckoutError(null)
    try {
      // Visitors who claimed the 15%-off welcome offer carry a flag in
      // localStorage; pass it so checkout auto-applies the coupon.
      const promo =
        typeof window !== "undefined" &&
        window.localStorage.getItem("leadzipp_promo15") === "1"
      // Fired before the redirect so the push lands while the page is alive.
      track("checkout_started", { plan, billing: billingCycle, promo })
      const res = await fetch("/api/stripe/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ plan, billing: billingCycle, promo }),
      })
      if (res.status === 401) {
        // No account yet. /login?redirectTo=/pricing would drop the choice
        // they just made; signup reads the plan and billing period and opens Stripe Checkout
        // once the account exists — so send the choice along.
        const qs = new URLSearchParams({ plan })
        if (billingCycle === "annual") qs.set("billing", "annual")
        window.location.href = `/signup?${qs.toString()}`
        return
      }
      const data = await res.json()
      if (res.ok && typeof data.url === "string" && data.url) {
        window.location.href = data.url
      } else {
        setCheckoutError({
          plan,
          message:
            typeof data.error === "string"
              ? data.error
              : "Something went wrong. Please try again.",
        })
      }
    } catch {
      setCheckoutError({
        plan,
        message: "Something went wrong. Please try again.",
      })
    } finally {
      setPendingCheckout(null)
    }
  }

  return (
    <div className="flex min-h-screen flex-col bg-paper text-ink">
      <SiteHeader />

      <main id="main-content">
      {/* ── Header ── */}
      <section id="holiday-offer" className={cn(
        "relative isolate scroll-mt-36 border-b",
        holidayActive ? `${backdrop.forest} border-[#dbbb7e]/50 bg-forest text-[#fff8e9]` : "border-sand bg-paper-2 text-ink"
      )}>
        {holidayActive && <div className={`${backdrop.contours} ${backdrop.compact}`} aria-hidden="true" />}
        <div className="relative mx-auto flex max-w-6xl flex-col items-start justify-between gap-5 px-4 py-8 sm:px-6 sm:py-10 lg:flex-row lg:items-end">
          <div>
            <h1 className="font-display text-4xl leading-[1.05] font-extrabold tracking-tight sm:text-5xl">
              {holidayActive ? "Holiday pricing" : "Choose a LeadZipp plan"}
            </h1>
            {holidayActive ? (
              <div className="mt-3 max-w-lg">
                <p className="flex items-center gap-2 text-base font-bold text-[#ffe4a9]">
                  <Snowflake aria-hidden="true" className="size-4 shrink-0" />
                  Save {HOLIDAY_OFFER_PERCENT}% on Pro and Agency.
                </p>
                <p className="mt-1 text-sm leading-relaxed text-white/85">
                  Your plan renews at the price shown. Prices in USD.
                  {holidayOffer === "preview" && <span className="mt-1 block font-medium text-white/75">Local preview</span>}
                </p>
              </div>
            ) : (
              <p className="mt-3 text-base text-ink-soft">Start free with no credit card and upgrade when you need more searches.</p>
            )}
          </div>

          <div role="group" aria-label="Billing frequency" className="inline-flex items-center rounded-xl border border-sand bg-white p-1">
            <button
              onClick={() => setBilling("monthly")}
              aria-pressed={billing === "monthly"}
              className={cn(
                "min-h-11 rounded-lg px-4 py-2 text-sm font-bold",
                billing === "monthly" ? "bg-forest text-white" : "text-ink-soft hover:bg-paper-2"
              )}
            >
              Monthly
            </button>
            <button
              onClick={() => setBilling("annual")}
              aria-pressed={billing === "annual"}
              className={cn(
                "flex min-h-11 items-center gap-2 rounded-lg px-4 py-2 text-sm font-bold",
                billing === "annual" ? "bg-forest text-white" : "text-ink-soft hover:bg-paper-2"
              )}
            >
              Annual
              {!holidayActive && (
                <span className="rounded-full bg-lime px-2 py-0.5 font-mono text-xs font-bold text-forest">
                  Save 20%
                </span>
              )}
            </button>
          </div>
        </div>
      </section>

      {/* ── Plan cards ── */}
      <section className="py-7 sm:py-9">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <h2 className="sr-only">Plans</h2>
          {/* Payment status banners */}
          <Suspense fallback={null}>
            <PaymentBanner />
          </Suspense>

          {pilot && (
            <p className="mb-4 border-l-2 border-forest/40 py-1 pl-3 text-sm text-ink-soft">
              Search by ZIP, postal code or city. Coverage varies by location. New shareable audits and full Digital Health Scores are unavailable during the pilot.
            </p>
          )}
          <nav aria-label="Jump to a plan" className="mb-4 grid grid-cols-3 gap-2 lg:hidden">
            {PLANS.map((plan) => (
              <a key={plan.name} href={`#plan-${plan.name.toLowerCase()}`} className="inline-flex min-h-11 items-center justify-center rounded-lg border border-sand bg-card text-sm font-bold text-forest hover:bg-paper-2">
                {plan.name}
              </a>
            ))}
          </nav>
          <div className="grid gap-4 lg:grid-cols-3">
            {PLANS.map((plan) => (
              <PlanCard
                key={plan.name}
                plan={pilot ? { ...plan, features: plan.features.filter((feature) => !feature.legacyOnly) } : plan}
                billing={billing}
                holidayOffer={holidayOffer}
                onUpgrade={handleUpgrade}
                pendingCheckout={pendingCheckout}
                checkoutError={
                  checkoutError &&
                  checkoutError.plan === plan.name.toLowerCase()
                    ? checkoutError.message
                    : null
                }
                highlighted={highlightedPlan === plan.name.toLowerCase()}
              />
            ))}
          </div>

          {/* Stripe powered note */}
          <div className="mt-5 flex items-center gap-2 border-t border-sand py-4">
            <CreditCard className="h-4 w-4 shrink-0 text-signal" />
            <p className="text-sm text-ink-soft">
              <span className="font-semibold text-ink">
                Payments powered by Stripe.
              </span>{" "}
              Secure checkout. Cancel anytime.
            </p>
          </div>
        </div>
      </section>

      {/* ── Trust bar ── */}
      <section className="border-y border-sand bg-paper-2 py-5">
        <div className="mx-auto max-w-4xl px-4 sm:px-6 lg:px-8">
          <div className="flex flex-wrap items-center justify-center gap-x-8 gap-y-3 text-sm text-ink-soft">
            <div className="flex items-center gap-2">
              <Shield className="h-4 w-4 text-signal" />
              <span>Public data sources only</span>
            </div>
            <div className="flex items-center gap-2">
              <Check className="h-4 w-4 text-signal" />
              <span>Cancel anytime</span>
            </div>
            <div className="flex items-center gap-2">
              <Check className="h-4 w-4 text-signal" />
              <span>No credit card for free plan</span>
            </div>
          </div>
        </div>
      </section>

      {/* ── FAQ ── */}
      <section className="py-10 sm:py-14">
        <div className="mx-auto grid max-w-6xl gap-4 px-4 sm:px-6 lg:grid-cols-[1fr_2fr]">
          <h2 className="font-display text-3xl font-extrabold tracking-tight text-ink">Pricing FAQ</h2>
          <div className="divide-y divide-sand rounded-2xl border border-sand bg-card px-4 sm:px-5">
            {PRICING_FAQS.map((faq) => (
              <details key={faq.q} className="group">
                <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-4 rounded-sm py-2 text-base font-bold text-ink">
                  {faq.q}<ChevronDown className="size-4 shrink-0 group-open:rotate-180" aria-hidden="true" />
                </summary>
                <p className="pb-4 text-sm leading-relaxed text-ink-soft">{faq.a}</p>
              </details>
            ))}
          </div>
        </div>
      </section>

      {/* ── CTA ── */}
      <section className="topo relative overflow-hidden py-16 text-white">
        <div className="grain absolute inset-0 opacity-40" />
        <div className="relative mx-auto max-w-3xl px-4 text-center sm:px-6 lg:px-8">
          <h2 className="mb-4 font-display text-3xl font-extrabold tracking-tight text-white sm:text-4xl">
            Start finding leads today
          </h2>
          <p className="mb-7 text-white/70">
            Sign up free. No credit card, no commitment.
          </p>
          <Link href="/signup" className="inline-flex min-h-12 items-center gap-2 rounded-lg bg-signal-bright px-6 text-base font-bold text-forest-900 hover:bg-[#FF6A45]">
            Get Started Free <ArrowRight className="size-4" aria-hidden="true" />
          </Link>
        </div>
      </section>
      </main>

      <SiteFooter />
    </div>
  );
}
