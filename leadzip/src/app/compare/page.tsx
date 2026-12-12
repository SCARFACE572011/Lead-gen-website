import type { Metadata } from 'next'
import Link from 'next/link'
import { ArrowRight, Info, Search } from 'lucide-react'
import { SiteHeader, SiteFooter } from '@/components/marketing/MarketingChrome'
import { MarketingPageIntro } from '@/components/marketing/MarketingPageIntro'
import { Reveal } from '@/components/landing/Reveal'
import BreadcrumbSchema from '@/components/seo/BreadcrumbSchema'
import FaqSchema from '@/components/seo/FaqSchema'
import { SITE_URL } from '@/components/seo/site'
import { COMPARISONS, COMPARISON_DISCLAIMER } from '@/lib/comparePages'
import { PLAN_POLICY } from '@/lib/planPolicy'

const TITLE = 'Compare LeadZipp with Other Prospecting Tools'
const DESCRIPTION =
  'Compare LeadZipp with Apollo, Hunter, ZoomInfo, B2B Lead Finder, D7 and Outscraper for local business search, website checks and contact research.'
const OG = '/og?title=Compare+LeadZipp&subtitle=Local+business+search,+website+checks+and+contact+research'

export const metadata: Metadata = {
  title: { absolute: TITLE },
  description: DESCRIPTION,
  alternates: { canonical: `${SITE_URL}/compare` },
  openGraph: {
    title: TITLE,
    description: DESCRIPTION,
    url: `${SITE_URL}/compare`,
    type: 'website',
    images: [{ url: OG, width: 1200, height: 630, alt: TITLE }],
  },
  twitter: {
    card: 'summary_large_image',
    title: TITLE,
    description: DESCRIPTION,
    images: [OG],
  },
}

const FAQS = [
  {
    question: 'How are these comparisons written?',
    answer:
      'We use each company’s published product and plan details. Each comparison links to those sources and explains when we would choose each tool. These are our recommendations as the makers of LeadZipp.',
  },
  {
    question: 'How can I compare the tools for my area?',
    answer:
      'Choose a trade and a neighborhood you know. Compare how many businesses you can confirm, how many have a useful contact route and how long it takes to find five prospects you would follow up with.',
  },
  {
    question: 'What is LeadZipp actually for?',
    answer:
      'LeadZipp helps web designers and small agencies build local prospect lists. Pick a trade and a supported city or postal code, then review the checked website findings and directory details available for that search. Each verified website finding shows its page and check date.',
  },
  {
    question: 'Can I try it before paying?',
    answer:
      `Yes. The Free plan includes ${PLAN_POLICY.free.liveSearchesPerMonth} new live searches per month and requires no credit card. See pricing for current paid plan terms.`,
  },
]

export default function CompareIndex() {
  return (
    <div className="grain relative min-h-screen bg-paper text-ink">
      <SiteHeader />

      <main id="main-content">
      <BreadcrumbSchema
        items={[
          { name: 'Home', url: SITE_URL },
          { name: 'Compare', url: `${SITE_URL}/compare` },
        ]}
      />
      <FaqSchema items={FAQS} />

      {/* HERO */}
      <MarketingPageIntro title="Compare LeadZipp with other tools" description="See how different tools handle local business search, contact data, and outreach before you choose one for your workflow.">
          <div className="mt-5 flex flex-wrap items-center gap-2.5">
            <Link
              href="/signup"
              className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-signal px-4 text-sm font-bold text-white hover:bg-signal-600"
            >
              <Search className="h-4 w-4" /> Create a free account
            </Link>
            <Link
              href="/pricing"
              className="inline-flex min-h-11 items-center justify-center rounded-lg border border-sand bg-card px-4 text-sm font-bold text-ink hover:bg-paper-2"
            >
              See pricing
            </Link>
          </div>
          <p className="mt-3 text-sm text-stone">
            {PLAN_POLICY.free.liveSearchesPerMonth} new live searches per month · No credit card required
          </p>
      </MarketingPageIntro>

      {/* COMPARISON CARDS */}
      <section className="mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-12">
        <div className="grid gap-6 md:grid-cols-2">
          {COMPARISONS.map((c, i) => (
            <Reveal key={c.slug} delay={(i % 2) * 0.08}>
              <Link
                href={`/compare/${c.slug}`}
                className="group flex h-full flex-col rounded-3xl border border-sand bg-white p-7 card-lift"
              >
                <span className="readout text-signal">LeadZipp vs</span>
                <h2 className="mt-2 font-display text-2xl font-extrabold leading-tight transition-colors group-hover:text-signal-600">
                  {c.competitor}
                </h2>
                <p className="mt-3 flex-1 text-[15px] leading-relaxed text-ink-soft">{c.summary}</p>
                <p className="mt-5 rounded-xl border border-sand bg-paper-2 px-4 py-3 text-[14px] font-medium leading-relaxed text-ink">
                  {c.verdict}
                </p>
                <span className="mt-5 inline-flex items-center gap-2 font-semibold text-signal">
                  Read the comparison
                  <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
                </span>
              </Link>
            </Reveal>
          ))}
        </div>

        <div className="mt-8 flex items-start gap-2.5 text-[13.5px] text-stone">
          <Info className="mt-0.5 h-4 w-4 flex-shrink-0" />
          <p>{COMPARISON_DISCLAIMER}</p>
        </div>
      </section>

      {/* HOW WE WRITE THESE */}
      <section className="map-grid border-y border-sand bg-paper-2 py-18 sm:py-24">
        <div className="mx-auto max-w-6xl px-5">
          <Reveal className="max-w-2xl">
            <span className="readout text-signal">Our approach</span>
            <h2 className="mt-3 font-display text-3xl font-extrabold leading-tight sm:text-[2.4rem]">
              How we compare tools
            </h2>
          </Reveal>
          <div className="mt-12 grid gap-5 sm:grid-cols-3">
            {[
              {
                t: 'Product details',
                b: 'We link to each vendor’s own descriptions so you can check the features you need.',
              },
              {
                t: 'Plan terms',
                b: 'We explain what to count, from searches to email credits, and link to current plan details.',
              },
              {
                t: 'Local coverage',
                b: 'We suggest a small test in a territory you know. Results depend on the location, trade and data source.',
              },
            ].map((item) => (
              <div key={item.t} className="rounded-2xl border border-sand bg-white p-6">
                <h3 className="font-display text-lg font-bold">{item.t}</h3>
                <p className="mt-2 text-[14.5px] leading-relaxed text-ink-soft">{item.b}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* FAQ */}
      <section className="mx-auto max-w-3xl px-5 py-18 sm:py-24">
        <span className="readout text-signal">Questions</span>
        <h2 className="mt-3 font-display text-3xl font-extrabold leading-tight sm:text-[2.4rem]">
          Before you compare.
        </h2>
        <div className="mt-10 divide-y divide-sand rounded-3xl border border-sand bg-white">
          {FAQS.map((f) => (
            <details key={f.question} className="group px-6 py-5 [&_svg]:open:rotate-45">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-4">
                <span className="font-display text-[17px] font-semibold leading-snug">{f.question}</span>
                <span className="flex h-7 w-7 flex-shrink-0 items-center justify-center rounded-full bg-signal-50 text-signal transition-transform">
                  <svg width="14" height="14" viewBox="0 0 14 14" fill="none">
                    <path d="M7 1v12M1 7h12" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
                  </svg>
                </span>
              </summary>
              <p className="mt-3 text-[15px] leading-relaxed text-ink-soft">{f.answer}</p>
            </details>
          ))}
        </div>
      </section>

      {/* CTA */}
      <section className="relative overflow-hidden bg-signal py-18 text-white sm:py-24">
        <div className="grain absolute inset-0 opacity-40" />
        <div className="relative mx-auto max-w-3xl px-5 text-center">
          <h2 className="font-display text-3xl font-extrabold leading-[1.05] sm:text-[2.9rem]">
            Try a familiar neighborhood
          </h2>
          <p className="mx-auto mt-5 max-w-xl text-[17px] leading-relaxed text-white/90">
            Pick a trade and an area you already know. Compare the listings and their website findings
            before saving any prospects. You can start with {PLAN_POLICY.free.liveSearchesPerMonth} new live
            searches per month and no credit card.
          </p>
          <div className="mt-9 flex flex-col items-center justify-center gap-3 sm:flex-row">
            <Link
              href="/signup"
              className="inline-flex items-center gap-2 rounded-full bg-white px-7 py-3.5 font-semibold text-signal transition-transform hover:scale-[1.03] active:scale-95"
            >
              <Search className="h-4 w-4" /> Start free
            </Link>
            <Link
              href="/leads"
              className="inline-flex items-center gap-2 rounded-full border border-white/40 px-7 py-3.5 font-semibold text-white transition-colors hover:bg-white/10"
            >
              Browse location guides
            </Link>
          </div>
        </div>
      </section>
      </main>

      <SiteFooter />
    </div>
  )
}
