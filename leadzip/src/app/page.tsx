import Link from 'next/link'
import {
  ArrowRight, CalendarClock, Check, Database, Download, Gauge, Mail, Map as MapIcon, MapPin,
  SlidersHorizontal,
} from 'lucide-react'
import { HeroSearchWidget } from '@/components/landing/HeroSearchWidget'
import { HolidaySnowfall } from '@/components/landing/HolidaySnowfall'
import { HomePlanLink, HomePlanPrice } from '@/components/landing/HomePlanPrice'
import { WebsiteCheckExample } from '@/components/landing/WebsiteCheckExample'
import FaqSchema from '@/components/seo/FaqSchema'
import SoftwareApplicationSchema from '@/components/seo/SoftwareApplicationSchema'
import { SiteHeader, SiteFooter } from '@/components/marketing/MarketingChrome'
import backdrop from '@/components/marketing/SeasonalBackdrop.module.css'
import { PLAN_POLICY } from '@/lib/planPolicy'
import { isOverturePilot } from '@/lib/providers/overturePilotCoverage'

const STEPS = [
  { title: 'Choose an area', body: 'Enter a ZIP code, postal code, or city. Pick a business type to focus the search.' },
  { title: 'Review the opportunity', body: 'Read why each prospect ranks, then check its site for something specific you could help fix.' },
  { title: 'Save and follow up', body: 'Keep the businesses you want to contact, take notes, and set a follow-up date.' },
]

const FEATURES = [
  { icon: Database, title: 'Local business listings', body: 'Find business names and available addresses, phone numbers, and website links.' },
  { icon: Gauge, title: 'Dated website checks', body: 'Review observed findings with the date and the page checked.' },
  { icon: Mail, title: 'Business email finder', body: 'Look up available email addresses by domain and see the confidence level of each match.' },
  { icon: SlidersHorizontal, title: 'Search filters', body: 'Narrow your results by business type, listed website, or public phone number.' },
  { icon: MapIcon, title: 'Saved territories', body: 'Revisit a saved search and check for new matches or changes to earlier website findings.' },
  { icon: CalendarClock, title: 'Follow-ups', body: 'Keep due dates in view from your dashboard as you work your saved leads.' },
]

const LEGACY_FEATURES = [
  FEATURES[0],
  { icon: Gauge, title: 'Lead scores and audits', body: 'Review website and listing signals, then turn a Digital Health Score into a shareable report.' },
  FEATURES[2],
  { icon: SlidersHorizontal, title: 'Search filters', body: 'Narrow by category, radius, rating, review count, or website availability.' },
  { icon: MapIcon, title: 'Saved searches', body: 'See results on a map, save a search, and revisit the listings as you work a territory.' },
  { icon: Download, title: 'Lead exports', body: 'Download selected leads as a CSV or a branded PDF for your outreach workflow.' },
]

const PLANS = [
  { id: 'free', name: 'Free', blurb: 'Find and organize your first local leads.', feats: [`${PLAN_POLICY.free.liveSearchesPerMonth} live searches per month`, '25 saved leads', '5 business email credits to start'], cta: 'Create a free account', href: '/signup', highlight: false },
  { id: 'pro', name: 'Pro', blurb: 'For freelancers and one-person shops.', feats: ['100 live searches per month', '100 business email credits', '1,000 saved leads', 'Bulk search up to 10 ZIPs', 'CSV, white-label PDF, and CRM push'], cta: 'Choose Pro', href: '/signup?plan=pro', highlight: true },
  { id: 'agency', name: 'Agency', blurb: 'For teams working multiple territories.', feats: ['300 pooled live searches per month', '500 pooled email credits', '10,000 saved leads', '5-seat team workspace', 'Bulk search up to 25 ZIPs and API access'], cta: 'Choose Agency', href: '/signup?plan=agency', highlight: false },
] as const

const FAQS = [
  { q: 'What information is in a listing?', a: 'Listings include a business name and location. Phone numbers, websites, and ratings appear when included by the data source.' },
  { q: 'What makes a lead “high-scoring”?', a: 'LeadZipp prioritizes businesses using available listing and website signals. A high score gives you a reason to review a prospect before deciding whether to contact them.' },
  { q: 'Can I find email addresses?', a: 'You can look up email addresses for businesses with a website. Results depend on the domain, and matches include a confidence level.' },
  { q: 'How do exports work?', a: 'Pro and Agency users can export lead lists as a CSV or branded PDF. Available contact details are included.' },
  { q: 'Do I need a credit card to start?', a: `You can start with the Free plan without a credit card. It includes ${PLAN_POLICY.free.liveSearchesPerMonth} new live territory searches per month and 5 welcome email credits. Pro and Agency require a card and start billing at checkout.` },
]

export default function Home() {
  const pilot = isOverturePilot()
  const steps = pilot ? STEPS : [
    { title: 'Choose an area', body: 'Enter a ZIP code, choose a business type, and set the radius.' },
    { title: 'Review the opportunity', body: 'Use available website and review details to decide which businesses fit your offer.' },
    STEPS[2],
  ]
  const faqs = pilot ? [
    { q: 'Where do the listings come from?', a: 'LeadZipp uses Overture Maps Places. A listing can include a business name, address, phone number and website. Coverage and contact details vary by area.' },
    { q: 'How do I find local web design clients?', a: 'Search one trade in a city or ZIP code. In Find Leads, open Verified to review dated website findings. Open the page on your phone and try a task such as requesting a quote. Use Needs research for listings where you still need to confirm the website.' },
    { q: 'What does Market Gaps show?', a: 'Market Gaps compares six business categories by directory listings and how often a website is listed. The website percentages can come from a sample. Open a category in Find Leads to see individual businesses.' },
    ...FAQS.slice(2),
  ] : FAQS

  return (
    <div className="relative min-h-screen bg-paper text-ink">
      <link rel="preload" href="/fonts/bricolage-grotesque-latin.woff2" as="font" type="font/woff2" crossOrigin="anonymous" />
      <SoftwareApplicationSchema />
      <FaqSchema items={faqs.map((f) => ({ question: f.q, answer: f.a }))} />
      <SiteHeader />

      <main id="main-content">
        <section aria-labelledby="home-heading" className={`${backdrop.forest} relative isolate border-b border-[#dbbb7e]/50 bg-forest text-white`}>
          <div className={backdrop.contours} aria-hidden="true" />
          <HolidaySnowfall />
          <div className={`relative mx-auto grid max-w-6xl items-center gap-8 px-4 py-9 sm:px-6 sm:py-14 lg:gap-14 lg:py-16 ${pilot ? 'lg:grid-cols-[1.02fr_1fr]' : ''}`}>
            <div className="min-w-0">
              <h1 id="home-heading" className="max-w-[17ch] text-balance font-display text-[clamp(2.2rem,6.2vw,4rem)] font-extrabold leading-[1.01] tracking-[-0.038em] text-[#fff8e9]">
                Find local businesses worth contacting
              </h1>
              <p className="mt-4 max-w-[48ch] text-base leading-relaxed text-white/85 sm:text-lg">
                {pilot
                  ? 'Search by ZIP code, postal code, or city. See why businesses rank and check their websites before you pitch.'
                  : 'Search a ZIP code and business type to find local businesses and their available contact details.'}
              </p>
              <div className="mt-6 max-w-xl">
                <HeroSearchWidget variant="panel" />
              </div>
              {pilot && (
                <Link
                  href="/sample-territory"
                  className="mt-1 inline-flex min-h-11 items-center gap-2 rounded-sm text-sm font-bold text-[#ffe4a9] underline decoration-[#ffe4a9]/45 underline-offset-4 hover:decoration-current focus-visible:outline-[#ffe4a9]"
                >
                  See a real search example <ArrowRight className="size-4 shrink-0" aria-hidden="true" />
                </Link>
              )}
            </div>

            {pilot && (
              <div className={`${backdrop.evidenceFrame} relative rounded-[1.55rem] p-4 sm:p-5 lg:p-6`}>
                <div className="mb-3 flex items-center gap-2.5 sm:mb-4">
                  <span className="grid size-8 shrink-0 place-items-center rounded-lg border border-[#efd299]/45 bg-[#efd299]/10 text-[#ffe4a9]" aria-hidden="true">
                    <MapPin className="size-4" />
                  </span>
                  <h2 className="font-display text-lg font-bold tracking-tight text-[#fff8e9] sm:text-xl">A finding from a real search</h2>
                  <span className="hidden h-px flex-1 bg-[#efd299]/45 sm:block" aria-hidden="true" />
                </div>
                <WebsiteCheckExample titleAs="h3" />
              </div>
            )}
          </div>
        </section>

        <section id="how" aria-labelledby="workflow-heading" className="mx-auto max-w-6xl scroll-mt-28 px-4 py-10 sm:px-6 sm:py-14">
          <h2 id="workflow-heading" className="font-display text-3xl font-extrabold leading-tight tracking-tight sm:text-[2.5rem]">
            Build a local shortlist
          </h2>
          <ol className="mt-6 grid gap-4 md:grid-cols-3">
            {steps.map((step, index) => (
              <li key={step.title} className="relative flex items-start gap-3.5 border-t border-[#a6b6a6] py-4 md:block md:pr-4">
                <span aria-hidden="true" className="grid size-8 shrink-0 place-items-center rounded-full border border-[#d5c6a0] bg-[#f5edd9] text-sm font-bold text-forest tabular-nums md:mb-3">
                  {index + 1}
                </span>
                <div>
                  <h3 className="font-display text-lg font-bold leading-snug">{step.title}</h3>
                  <p className="mt-1.5 text-[15px] leading-relaxed text-ink-soft">{step.body}</p>
                  {pilot && index === 0 && (
                    <Link href="/blog/zip-code-vs-radius-business-leads" className="focus-signal inline-flex min-h-11 items-center text-sm font-semibold text-forest underline underline-offset-4">
                      Should you search by ZIP code or radius?
                    </Link>
                  )}
                </div>
              </li>
            ))}
          </ol>
        </section>

        <section id="features" aria-labelledby="features-heading" className="scroll-mt-28 border-y border-sand bg-paper-2">
          <div className="mx-auto grid max-w-6xl gap-8 px-4 py-12 sm:px-6 sm:py-18 lg:grid-cols-[0.85fr_1.45fr] lg:gap-14">
            <div>
              <h2 id="features-heading" className="max-w-[17ch] text-balance font-display text-3xl font-extrabold leading-tight tracking-tight sm:text-[2.5rem]">
                Keep working the same territory
              </h2>
              <p className="mt-3 max-w-[40ch] text-base leading-relaxed text-ink-soft">
                {pilot
                  ? 'Go from business listings to a shortlist you can return to when it’s time to reach out.'
                  : 'Review the local businesses that fit your offer, then save the leads you want to work.'}
              </p>
              <Link href="/lead-scoring-methodology" className="focus-signal mt-2 inline-flex min-h-11 items-center gap-2 rounded-sm text-sm font-bold text-signal hover:underline">
                How LeadZipp ranks results <ArrowRight className="size-4 shrink-0" aria-hidden="true" />
              </Link>
            </div>
            <ul className="grid content-start gap-x-6 sm:grid-cols-2">
              {(pilot ? FEATURES : LEGACY_FEATURES).map(({ icon: Icon, title, body }) => (
                <li key={title} className="flex items-start gap-3.5 border-t border-sand py-4 sm:py-5">
                  <Icon className="mt-0.5 size-5 shrink-0 text-signal" aria-hidden="true" />
                  <div>
                    <h3 className="font-display text-base font-bold leading-snug">{title}</h3>
                    <p className="mt-1 text-[15px] leading-relaxed text-ink-soft">{body}</p>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section aria-labelledby="home-pricing" className="mx-auto max-w-6xl px-4 py-12 sm:px-6 sm:py-18">
          <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-1">
            <div>
              <h2 id="home-pricing" className="font-display text-3xl font-extrabold leading-tight tracking-tight sm:text-[2.5rem]">
                Start with a free account
              </h2>
              <p className="mt-2 text-base text-ink-soft">Free requires no card. Pro and Agency start billing at checkout.</p>
            </div>
            <Link href="/pricing" className="focus-signal inline-flex min-h-11 items-center gap-2 rounded-sm text-sm font-bold text-signal hover:underline">
              Compare all plans <ArrowRight className="size-4 shrink-0" aria-hidden="true" />
            </Link>
          </div>

          <div className="mt-6 grid items-stretch gap-4 md:grid-cols-3">
            {PLANS.map((plan) => (
              <div key={plan.id} className={`flex h-full flex-col rounded-2xl border p-6 ${plan.highlight ? 'border-forest bg-forest text-white' : 'border-sand bg-white'}`}>
                <h3 className="font-display text-lg font-bold">{plan.name}</h3>
                <p className={`mt-1 text-sm ${plan.highlight ? 'text-white/75' : 'text-stone'}`}>{plan.blurb}</p>
                <HomePlanPrice plan={plan.id} highlighted={plan.highlight} />
                <ul className={`mt-5 flex-1 space-y-2.5 border-t pt-4 ${plan.highlight ? 'border-white/15' : 'border-sand'}`}>
                  {plan.feats.map((feature) => (
                    <li key={feature} className="flex items-start gap-2 text-sm">
                      <Check className={`mt-0.5 size-4 shrink-0 ${plan.highlight ? 'text-lime' : 'text-signal'}`} aria-hidden="true" />
                      <span className={plan.highlight ? 'text-white/90' : 'text-ink-soft'}>{feature}</span>
                    </li>
                  ))}
                </ul>
                <HomePlanLink plan={plan.id} href={plan.href} label={plan.cta} highlighted={plan.highlight} />
              </div>
            ))}
          </div>
        </section>

        <section id="faq" aria-labelledby="faq-heading" className="scroll-mt-28 border-t border-sand bg-paper-2">
          <div className="mx-auto grid max-w-6xl gap-6 px-4 py-12 sm:px-6 sm:py-18 lg:grid-cols-[0.88fr_1.35fr] lg:gap-12">
            <h2 id="faq-heading" className="max-w-[14ch] font-display text-3xl font-extrabold leading-tight tracking-tight sm:text-[2.5rem]">
              Before your first search
            </h2>
            <div className="divide-y divide-sand rounded-2xl border border-sand bg-white px-4 sm:px-5">
              {faqs.map(({ q, a }) => (
                <details key={q} className="group [&_svg]:open:rotate-45">
                  <summary className="focus-signal flex min-h-14 cursor-pointer list-none items-center justify-between gap-4 rounded-sm py-3 [&::-webkit-details-marker]:hidden">
                    <span className="font-display text-base font-bold">{q}</span>
                    <span className="grid size-7 shrink-0 place-items-center rounded-full bg-signal-50 text-signal transition-transform">
                      <svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden="true">
                        <path d="M7 1v12M1 7h12" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
                      </svg>
                    </span>
                  </summary>
                  <p className="max-w-prose pb-4 text-[15px] leading-relaxed text-ink-soft">{a}</p>
                </details>
              ))}
            </div>
          </div>
        </section>

        <section className="topo relative overflow-hidden text-white" aria-labelledby="next-search">
          <div className="relative mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-6 px-4 py-12 sm:px-6 sm:py-16">
            <div>
              <h2 id="next-search" className="font-display text-3xl font-extrabold leading-tight tracking-tight sm:text-[2.5rem]">Find your first local lead</h2>
              <p className="mt-2 max-w-lg text-base text-white/85">
                Search your area and save the businesses you want to contact.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <Link href="/signup" className="inline-flex min-h-12 items-center justify-center gap-2 rounded-full bg-white px-5 font-bold text-signal hover:bg-paper-2 focus-visible:outline-white">
                Create a free account <ArrowRight className="size-4 shrink-0" aria-hidden="true" />
              </Link>
              <Link href="/pricing" className="inline-flex min-h-12 items-center justify-center rounded-full border border-white/40 px-5 font-bold text-white hover:bg-white/10 focus-visible:outline-white">
                See pricing
              </Link>
            </div>
          </div>
        </section>
      </main>

      <SiteFooter />
    </div>
  )
}
