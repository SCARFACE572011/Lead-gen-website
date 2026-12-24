import type { Metadata } from 'next'
import Link from 'next/link'
import { ArrowRight } from 'lucide-react'
import { HeroSearchWidget } from '@/components/landing/HeroSearchWidget'
import { LeadSearchPreview } from '@/components/landing/LeadSearchPreview'
import { WebsiteCheckExample } from '@/components/landing/WebsiteCheckExample'
import { SiteFooter, SiteHeader } from '@/components/marketing/MarketingChrome'
import BreadcrumbSchema from '@/components/seo/BreadcrumbSchema'
import FaqSchema from '@/components/seo/FaqSchema'
import JsonLd from '@/components/seo/JsonLd'
import { SITE_URL } from '@/components/seo/site'

const TITLE = 'Find Local Web Design Leads by ZIP Code'
const DESCRIPTION =
  'Find local web design leads by city, ZIP code, or postal code. Pick a business type, check listed websites, and save prospects worth pitching.'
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

const FAQS = [
  {
    question: 'What can I check on a website?',
    answer:
      'LeadZipp checks whether a listed page loads over HTTP or is missing its mobile viewport tag or page title. Each finding includes the checked page and date.',
  },
  {
    question: 'What does Website unlisted mean?',
    answer:
      'The directory has no standalone website link for this listing. Use the Website unlisted filter, then search the business name and town. Match the phone number or address before assuming the owner needs a first site.',
  },
  {
    question: 'How do I find prospects for a website redesign?',
    answer:
      'Pick one trade and try a task a customer would do on a phone. For a plumber, check whether you can confirm the service area and call for a repair. Save the page and the step that got in your way. A technical flag alone cannot tell you whether the owner wants a redesign.',
  },
  {
    question: 'What details come with a listing?',
    answer:
      'Listings can include a business name, category, address, public phone number, and website link. Available details vary. LeadZipp uses Overture Maps Places directory listings.',
  },
  {
    question: 'Can I start without a credit card?',
    answer:
      'Yes. Try one search preview without an account. Create a free account to see more, save a shortlist, and run additional searches. No credit card is required.',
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
    title: 'Choose an area and business type',
    body: 'Enter a city, ZIP code, or postal code and pick the type of business you want to reach.',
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

const CONFIRM_WEBSITE_STEP = {
  title: 'Confirm the website status',
  body: 'Search for the business by name and address to see if it has a standalone website before you reach out.',
}

export default async function WebDesignLeadsPage({
  searchParams,
}: {
  searchParams: Promise<{ website?: string | string[] }>
}) {
  const websiteUnlisted = (await searchParams).website === 'unlisted'
  const workflow = websiteUnlisted ? [WORKFLOW[0], CONFIRM_WEBSITE_STEP, WORKFLOW[2]] : WORKFLOW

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
            <div className="min-w-0">
              <h1 className="max-w-2xl text-balance font-display text-[2.75rem] font-extrabold leading-[1.04] tracking-tight sm:text-[3.75rem] lg:text-[4.25rem]">
                {websiteUnlisted ? 'Find local businesses with no website listed' : 'Find local web design leads'}
              </h1>
              <p className="mt-5 max-w-lg text-lg leading-relaxed text-white/85 sm:text-xl">
                {websiteUnlisted
                  ? 'Preview businesses in your city, ZIP code, or postal code. Start with listings that have no website link and choose which prospects to research.'
                  : 'Search by city, ZIP code, or postal code. Check listed websites for specific issues, then save the businesses you’d pitch.'}
              </p>
              <div id="search-my-area" tabIndex={-1} className="mt-6 max-w-lg scroll-mt-32">
                <HeroSearchWidget
                  key={websiteUnlisted ? 'unlisted' : 'all'}
                  variant="panel"
                  webDesignLanding
                  initialWebsiteUnlisted={websiteUnlisted}
                />
              </div>
              <Link
                href={websiteUnlisted ? '/sample-territory#directory-example' : '/sample-territory'}
                className="mt-2 inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-white underline decoration-white/55 underline-offset-4 hover:decoration-white focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white"
              >
                {websiteUnlisted ? 'See the Los Angeles listing example' : 'See a real search example'}
                <ArrowRight className="size-4 shrink-0" aria-hidden="true" />
              </Link>
            </div>

            {websiteUnlisted ? <LeadSearchPreview /> : <WebsiteCheckExample />}
          </div>
        </section>

        <section aria-labelledby="workflow-heading" className="mx-auto max-w-6xl px-5 py-12 sm:px-8 sm:py-16">
          <h2 id="workflow-heading" className="font-display text-3xl font-extrabold leading-tight sm:text-4xl">
            From a local search to a shortlist
          </h2>
          <ol className="mt-7 grid gap-6 sm:gap-8 md:grid-cols-3">
            {workflow.map(({ title, body }) => (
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
          <p className="mt-2 leading-relaxed text-ink-soft">
            Expanding your search? See what changed in{' '}
            <Link href="/blog/zip-code-vs-radius-business-leads" className="font-semibold text-signal underline underline-offset-4 hover:text-signal-600">
              four ZIP code and radius tests
            </Link>{' '}or{' '}
            <Link href="/resources/compare-website-lists" className="font-semibold text-signal underline underline-offset-4 hover:text-signal-600">
              compare two website lists for free
            </Link>.
          </p>
          <p className="mt-2 leading-relaxed text-ink-soft">
            Deciding how to find prospects? Compare{' '}
            <Link href="/blog/buy-web-design-leads-vs-build-list" className="font-semibold text-signal underline underline-offset-4 hover:text-signal-600">
              buying web design leads with building your own list
            </Link>.
          </p>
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
              <Link href="/first-territory" className="inline-flex min-h-11 items-center font-semibold text-signal underline underline-offset-4 hover:text-signal-600">
                Get help choosing a territory
              </Link>
              <Link href="/resources/web-design-outreach-kit" className="inline-flex min-h-11 items-center font-semibold text-signal underline underline-offset-4 hover:text-signal-600">
                Get the free outreach kit
              </Link>
            </div>
          </div>
          {/* Native fragment navigation also scrolls when the hash is already present. */}
          <a href="#search-my-area" className="inline-flex min-h-12 w-fit items-center justify-center gap-2 rounded-full bg-signal px-6 py-3 font-semibold text-white hover:bg-signal-600">
            Search my area
            <ArrowRight className="size-4 shrink-0" aria-hidden="true" />
          </a>
        </section>
      </main>

      <SiteFooter />
    </div>
  )
}
