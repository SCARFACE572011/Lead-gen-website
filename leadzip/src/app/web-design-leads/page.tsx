import type { Metadata } from 'next'
import Link from 'next/link'
import { ArrowRight, ExternalLink, MapPin } from 'lucide-react'
import { SiteFooter, SiteHeader } from '@/components/marketing/MarketingChrome'
import BreadcrumbSchema from '@/components/seo/BreadcrumbSchema'
import FaqSchema from '@/components/seo/FaqSchema'
import JsonLd from '@/components/seo/JsonLd'
import { SITE_URL } from '@/components/seo/site'
import { OVERTURE_ATTRIBUTION_URL } from '@/lib/providers/overturePilotCoverage'

const TITLE = 'Find Local Web Design Leads by ZIP Code'
const DESCRIPTION =
  'Find local web design leads by ZIP code and business type. Check listed websites for specific issues and save prospects worth pitching. Start free.'
const URL = `${SITE_URL}/web-design-leads`
const OG = '/og?title=Find+local+web+design+leads&subtitle=Search+a+ZIP+and+find+a+specific+website+issue+to+pitch'

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: URL },
  openGraph: {
    title: `${TITLE} | LeadZipp`,
    description: DESCRIPTION,
    url: URL,
    type: 'website',
    images: [{ url: OG, width: 1200, height: 630, alt: 'Find local web design leads with LeadZipp' }],
  },
  twitter: {
    card: 'summary_large_image',
    title: TITLE,
    description: DESCRIPTION,
    images: [OG],
  },
}

const SAMPLE = {
  name: 'Gateway Rooter & Plumbing',
  zip: '90026',
  category: 'Plumbers',
  checkedPage: 'https://gatewayrooter.com/',
  checkedDate: '2026-12-04',
}

const checkedDateLabel = new Intl.DateTimeFormat('en-US', {
  dateStyle: 'medium',
  timeZone: 'UTC',
}).format(new Date(SAMPLE.checkedDate))

const sampleQuery = new URLSearchParams({
  zip: SAMPLE.zip,
  category: SAMPLE.category,
  exactZip: 'true',
})
const SAMPLE_SIGNUP = `/signup?${new URLSearchParams({ redirectTo: `/search?${sampleQuery}` })}`
const SEARCH_SIGNUP = '/signup?redirectTo=%2Fsearch'

const FAQS = [
  {
    question: 'What can I check on a website?',
    answer:
      'LeadZipp checks whether a listed page loads over HTTP or is missing its mobile viewport tag or page title. Each finding includes the checked page and date.',
  },
  {
    question: 'What does Website unlisted mean?',
    answer:
      'The directory listing has no standalone website link. Use the Website unlisted filter in Find Leads to see those listings, then check whether the business has a website before you pitch.',
  },
  {
    question: 'What details come with a listing?',
    answer:
      'Listings can include a business name, category, address, public phone number, and website link. Available details vary. The businesses come from public directories, and you can decide which ones to contact.',
  },
  {
    question: 'Can I start without a credit card?',
    answer:
      'Yes. Create a free account to run a search and save a shortlist. The free plan requires no credit card.',
  },
]

const pageSchema = {
  '@context': 'https://schema.org',
  '@type': 'WebPage',
  '@id': `${URL}#page`,
  url: URL,
  name: TITLE,
  description: DESCRIPTION,
  isPartOf: { '@id': `${SITE_URL}/#website` },
  about: [
    { '@type': 'Thing', name: 'Web design leads' },
    { '@type': 'Thing', name: 'Local business prospecting' },
  ],
  mainEntity: { '@id': `${SITE_URL}/#software` },
  inLanguage: 'en-US',
}

const WORKFLOW = [
  {
    title: 'Choose a ZIP and a niche',
    body: 'Search one area and business type, such as plumbers in ZIP 90026.',
  },
  {
    title: 'Check listed websites',
    body: 'Review what LeadZipp found on each checked page. Open the source site to confirm the issue before contacting the business.',
  },
  {
    title: 'Save the prospects you’d pitch',
    body: 'Keep a shortlist and use the finding that makes each business worth a closer look.',
  },
]

export default function WebDesignLeadsPage() {
  return (
    <div className="grain relative min-h-screen bg-paper text-ink">
      <link rel="preload" href="/fonts/bricolage-grotesque-latin.woff2" as="font" type="font/woff2" crossOrigin="anonymous" />
      <SiteHeader />
      <BreadcrumbSchema
        items={[
          { name: 'Home', url: SITE_URL },
          { name: 'Web design leads', url: URL },
        ]}
      />
      <FaqSchema items={FAQS} />
      <JsonLd data={pageSchema} />

      <main id="main-content">
        <section className="topo text-white">
          <div className="mx-auto grid max-w-6xl items-center gap-9 px-5 py-10 sm:gap-11 sm:px-8 sm:py-16 lg:grid-cols-[1.08fr_0.92fr] lg:gap-16 lg:py-20">
            <div>
              <h1 className="max-w-2xl text-balance font-display text-[2.75rem] font-extrabold leading-[1.04] tracking-tight sm:text-[3.75rem] lg:text-[4.25rem]">
                Find local web design leads
              </h1>
              <p className="mt-5 max-w-lg text-lg leading-relaxed text-white/85 sm:text-xl">
                Search by ZIP code and business type. Check listed websites for specific issues, then save the
                businesses you’d pitch.
              </p>
              <Link
                href="/sample-territory"
                className="mt-6 inline-flex min-h-12 items-center justify-center gap-2 rounded-full bg-signal px-5 py-3 font-semibold text-white hover:bg-signal-600 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white sm:px-6"
              >
                See a real LA search
                <ArrowRight className="size-4 shrink-0" aria-hidden="true" />
              </Link>
              <p className="mt-3 text-sm text-white/80">The sample is open to everyone.</p>
              <Link
                href={SAMPLE_SIGNUP}
                className="mt-1 inline-flex min-h-11 items-center text-sm font-semibold text-white underline decoration-white/55 underline-offset-4 hover:decoration-white focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white"
              >
                Create a free account to run the LA search
              </Link>
              <p className="text-sm text-white/80">No card needed.</p>
            </div>

            <figure className="overflow-hidden rounded-2xl border border-sand bg-paper text-ink shadow-card">
              <div className="flex flex-wrap items-center gap-x-5 gap-y-2 border-b border-sand bg-paper-2 px-5 py-4 sm:px-7">
                <div className="flex items-center gap-2">
                  <MapPin className="size-4 text-signal" aria-hidden="true" />
                  <span className="readout text-ink-soft">Los Angeles, CA {SAMPLE.zip}</span>
                </div>
                <span className="text-sm text-ink-soft">{SAMPLE.category}</span>
              </div>
              <div className="px-5 pt-5 sm:px-7 sm:pt-7">
                <h2 className="font-display text-2xl font-extrabold leading-tight sm:text-3xl">{SAMPLE.name}</h2>
                <div className="mt-5 border-t border-sand pt-4 sm:mt-6">
                  <p className="text-lg font-semibold leading-snug">No mobile viewport tag found</p>
                  <p className="mt-2 text-base leading-relaxed text-ink-soft">
                    The homepage source was missing the tag that helps mobile browsers size the page to the screen.
                  </p>
                  <a
                    href={SAMPLE.checkedPage}
                    className="mt-2 inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-signal underline underline-offset-4 hover:text-signal-600 focus-visible:outline-signal"
                  >
                    Open the checked homepage
                    <ExternalLink className="size-3.5 shrink-0" aria-hidden="true" />
                  </a>
                </div>
              </div>
              <figcaption className="mx-5 border-t border-sand py-4 text-sm leading-relaxed text-ink-soft sm:mx-7">
                Checked <time dateTime={SAMPLE.checkedDate}>{checkedDateLabel}</time>. Listing source{' '}
                <a href={OVERTURE_ATTRIBUTION_URL} className="font-semibold text-signal underline underline-offset-4 hover:text-signal-600 focus-visible:outline-signal">
                  Overture Maps Places
                </a>.
              </figcaption>
            </figure>
          </div>
        </section>

        <section aria-labelledby="workflow-heading" className="mx-auto max-w-6xl px-5 py-12 sm:px-8 sm:py-16">
          <h2 id="workflow-heading" className="font-display text-3xl font-extrabold leading-tight sm:text-4xl">
            From a ZIP code to a shortlist
          </h2>
          <ol className="mt-7 grid gap-6 sm:gap-8 md:grid-cols-3">
            {WORKFLOW.map(({ title, body }) => (
              <li key={title} className="border-t border-sand pt-4">
                <h3 className="font-display text-xl font-bold">{title}</h3>
                <p className="mt-2 max-w-[45ch] leading-relaxed text-ink-soft">{body}</p>
              </li>
            ))}
          </ol>
          <Link href="/lead-scoring-methodology" className="mt-3 inline-flex min-h-11 items-center gap-2 font-semibold text-signal underline underline-offset-4 hover:text-signal-600">
            See how website checks work
            <ArrowRight className="size-4 shrink-0" aria-hidden="true" />
          </Link>
        </section>

        <section aria-labelledby="faq-heading" className="border-y border-sand bg-paper-2">
          <div className="mx-auto grid max-w-6xl gap-7 px-5 py-12 sm:px-8 sm:py-16 lg:grid-cols-[0.75fr_1.25fr] lg:gap-16">
            <h2 id="faq-heading" className="max-w-xs text-balance font-display text-3xl font-extrabold leading-tight sm:text-4xl">
              Before your first search
            </h2>
            <div className="divide-y divide-sand border-y border-sand">
              {FAQS.map(({ question, answer }) => (
                <details key={question} className="py-1">
                  <summary className="min-h-11 cursor-pointer py-3 font-display font-bold">
                    {question}
                  </summary>
                  <p className="max-w-[65ch] pb-4 leading-relaxed text-ink-soft">{answer}</p>
                </details>
              ))}
            </div>
          </div>
        </section>

        <section aria-labelledby="start-heading" className="mx-auto grid max-w-6xl items-start gap-6 px-5 py-12 sm:px-8 sm:py-16 lg:grid-cols-[1fr_auto] lg:items-center">
          <div>
            <h2 id="start-heading" className="font-display text-3xl font-extrabold leading-tight">
              Find a business you’d pitch
            </h2>
            <div className="mt-2 flex flex-wrap gap-x-6">
              <Link href={SEARCH_SIGNUP} className="inline-flex min-h-11 items-center font-semibold text-signal underline underline-offset-4 hover:text-signal-600">
                Search my own area
              </Link>
              <Link href="/first-territory" className="inline-flex min-h-11 items-center font-semibold text-signal underline underline-offset-4 hover:text-signal-600">
                Get help choosing a territory
              </Link>
              <Link href="/resources/web-design-outreach-kit" className="inline-flex min-h-11 items-center font-semibold text-signal underline underline-offset-4 hover:text-signal-600">
                Get the free outreach kit
              </Link>
            </div>
          </div>
          <Link href={SAMPLE_SIGNUP} className="inline-flex min-h-12 w-fit items-center justify-center gap-2 rounded-full bg-signal px-6 py-3 font-semibold text-white hover:bg-signal-600">
            Create a free account
            <ArrowRight className="size-4 shrink-0" aria-hidden="true" />
          </Link>
        </section>
      </main>

      <SiteFooter />
    </div>
  )
}
