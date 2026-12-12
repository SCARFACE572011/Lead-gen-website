import type { Metadata } from 'next'
import Link from 'next/link'
import { BadgeCheck, Gauge, Globe, MapPin } from 'lucide-react'
import { FreeAuditChecker } from '@/components/marketing/FreeAuditChecker'
import { SiteFooter, SiteHeader } from '@/components/marketing/MarketingChrome'
import { MarketingPageIntro } from '@/components/marketing/MarketingPageIntro'
import BreadcrumbSchema from '@/components/seo/BreadcrumbSchema'
import FaqSchema from '@/components/seo/FaqSchema'
import { SITE_URL } from '@/components/seo/site'
import { PLAN_POLICY } from '@/lib/planPolicy'
import { isOverturePilot } from '@/lib/providers/overturePilotCoverage'

const pilot = isOverturePilot()
const TITLE = 'Free Local Business Website Audit'
const DESCRIPTION = pilot
  ? 'Check a local business website for availability and HTTPS using its exact business name and ZIP code in supported areas. Three free checks a day, no signup.'
  : 'Check any local business in seconds. A free Digital Health Score covering its Google profile, website quality, and conversion signals. No signup needed.'
const URL = `${SITE_URL}/free-audit`
const OG = pilot
  ? '/og?title=Free+local+business+website+audit&subtitle=Check+a+listed+site+without+signing+up'
  : '/og?title=Free+local+business+website+audit&subtitle=Digital+health+score+in+seconds,+no+signup+needed'

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: URL },
  openGraph: {
    title: `${TITLE} | LeadZipp`,
    description: DESCRIPTION,
    url: URL,
    type: 'website',
    images: [{ url: OG, width: 1200, height: 630, alt: 'Free local business website audit from LeadZipp' }],
  },
  twitter: {
    card: 'summary_large_image',
    title: `${TITLE} | LeadZipp`,
    description: DESCRIPTION,
    images: [OG],
  },
}

const FAQS = [
  {
    question: 'What does the health score measure?',
    answer:
      'Sixteen pass or fail checks across three pillars: Google Maps profile completeness and reputation (30 points), website quality such as a live site, HTTPS, and an own domain (35 points), and conversion signals like mobile friendliness and a clear way to get in touch (35 points). Every point belongs to a named check, so nothing in the score is a black box.',
  },
  {
    question: 'Why is it free with no signup?',
    answer:
      'Try a check on one business before creating an account. A free account lets you search a territory and save a shortlist.',
  },
  {
    question: 'How often can I check a business?',
    answer:
      `Three checks per visitor per day. A free LeadZipp account includes ${PLAN_POLICY.free.liveSearchesPerMonth} live searches a month with no card required.`,
  },
]

const PILLARS = [
  {
    icon: MapPin,
    name: 'Google Maps profile',
    points: '30 points',
    blurb: 'Phone, website link, hours, review volume, and rating on the public profile.',
  },
  {
    icon: Globe,
    name: 'Website quality',
    points: '35 points',
    blurb: 'A live site on its own domain with a secure HTTPS connection, verified by a real fetch.',
  },
  {
    icon: Gauge,
    name: 'Conversion signals',
    points: '35 points',
    blurb: 'Mobile friendliness, load speed, analytics, and an obvious way for customers to get in touch.',
  },
]

export default function FreeAuditPage() {
  return (
    <div className="grain relative min-h-screen bg-paper text-ink">
      <SiteHeader />
      <BreadcrumbSchema
        items={[
          { name: 'Home', url: SITE_URL },
          { name: 'Free website audit', url: URL },
        ]}
      />
      {!pilot && <FaqSchema items={FAQS} />}

      <main id="main-content">
        {/* HERO */}
        <MarketingPageIntro
          title={pilot ? 'Check a local business website' : 'Run a free website audit'}
          description={pilot
            ? 'Enter the exact business name and ZIP code. In supported areas, LeadZipp checks whether the listed website loads and uses HTTPS. A missing link means the site still needs research.'
            : 'Enter a business and its city or ZIP code. LeadZipp checks its Google profile, website, and conversion signals and explains each part of the score.'}
        >
          <p className="mt-3 inline-flex items-center gap-2 text-sm font-semibold text-forest">
            <BadgeCheck className="size-4" aria-hidden="true" /> 3 free checks a day. No signup required.
          </p>
        </MarketingPageIntro>

        {/* CHECKER */}
        <section className="mx-auto max-w-6xl px-4 py-7 sm:px-6 sm:py-10">
          <div className="max-w-3xl">
          <FreeAuditChecker pilot={pilot} />
          </div>
        </section>

        {/* WHAT IS SCORED */}
        {!pilot && <section className="border-t border-sand bg-paper-2">
          <div className="mx-auto max-w-6xl px-5 py-14">
            <h2 className="font-display text-2xl font-bold sm:text-3xl">What the score covers</h2>
            <p className="mt-3 max-w-2xl text-sm leading-relaxed text-ink-soft">
              The Digital Health Score combines sixteen checks for a single business across three areas.
            </p>
            <div className="mt-8 grid gap-4 sm:grid-cols-3">
              {PILLARS.map((pillar) => (
                <div key={pillar.name} className="rounded-2xl border border-sand bg-card p-5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-signal/10 text-signal">
                      <pillar.icon className="h-4 w-4" />
                    </span>
                    <span className="font-mono text-xs font-semibold text-stone">{pillar.points}</span>
                  </div>
                  <h3 className="mt-3 text-sm font-semibold text-ink">{pillar.name}</h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-ink-soft">{pillar.blurb}</p>
                </div>
              ))}
            </div>
            <p className="mt-6 text-sm text-ink-soft">
              Curious how the checks are weighted?{' '}
              <Link href="/lead-scoring-methodology" className="font-semibold text-signal hover:text-signal-600">
                Read the scoring methodology
              </Link>
            </p>
          </div>
        </section>}

        {/* FAQ */}
        {!pilot && <section className="mx-auto max-w-3xl px-5 py-14">
          <h2 className="font-display text-2xl font-bold sm:text-3xl">Free audit FAQ</h2>
          <div className="mt-6 space-y-4">
            {FAQS.map((faq) => (
              <div key={faq.question} className="rounded-2xl border border-sand bg-card p-5">
                <h3 className="text-sm font-semibold text-ink">{faq.question}</h3>
                <p className="mt-2 text-sm leading-relaxed text-ink-soft">{faq.answer}</p>
              </div>
            ))}
          </div>
        </section>}
      </main>

      <SiteFooter />
    </div>
  )
}
