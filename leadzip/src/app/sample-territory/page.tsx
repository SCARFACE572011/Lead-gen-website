import type { Metadata } from 'next'
import Link from 'next/link'
import { ArrowRight } from 'lucide-react'
import { LeadSearchPreview } from '@/components/landing/LeadSearchPreview'
import { WEBSITE_CHECK_EXAMPLE_SIGNUP, WebsiteCheckExample } from '@/components/landing/WebsiteCheckExample'
import { SiteFooter, SiteHeader } from '@/components/marketing/MarketingChrome'
import BreadcrumbSchema from '@/components/seo/BreadcrumbSchema'
import JsonLd from '@/components/seo/JsonLd'
import { SITE_URL } from '@/components/seo/site'

const TITLE = 'Sample ZIP Code Search'
const DESCRIPTION =
  'See a dated website check from Los Angeles ZIP code 90026 and learn how LeadZipp distinguishes directory clues from checked website findings.'
const URL = `${SITE_URL}/sample-territory`
const OG = '/og?title=Sample+ZIP+code+search&subtitle=See+how+LeadZipp+ranks+real+Los+Angeles+businesses'

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: URL },
  openGraph: {
    title: `${TITLE} | LeadZipp`,
    description: DESCRIPTION,
    url: URL,
    type: 'website',
    images: [{ url: OG, width: 1200, height: 630, alt: 'LeadZipp sample ZIP code search' }],
  },
  twitter: {
    card: 'summary_large_image',
    title: `${TITLE} | LeadZipp`,
    description: DESCRIPTION,
    images: [OG],
  },
}

const pageSchema = {
  '@context': 'https://schema.org',
  '@type': 'WebPage',
  '@id': `${URL}#page`,
  url: URL,
  name: TITLE,
  description: DESCRIPTION,
  isPartOf: { '@id': `${SITE_URL}/#website` },
  about: { '@id': `${SITE_URL}/#software` },
  inLanguage: 'en-US',
}

const OUTREACH_LABELS = [
  {
    label: 'Verified opportunity',
    description: 'A recent website check found an issue, such as a missing page title.',
  },
  {
    label: 'Worth researching',
    description: 'The directory had no website link. Check whether the business has a standalone site before you reach out.',
  },
  {
    label: 'Directory match',
    description: 'The listing matches your search. No website issue has been confirmed.',
  },
]

export default function SampleTerritoryPage() {
  return (
    <div className="grain relative min-h-screen bg-paper text-ink">
      <SiteHeader />
      <BreadcrumbSchema
        items={[
          { name: 'Home', url: SITE_URL },
          { name: 'Sample territory', url: URL },
        ]}
      />
      <JsonLd data={pageSchema} />

      <main id="main-content">
        <section className="topo text-white">
          <div className="mx-auto grid max-w-6xl items-center gap-8 px-5 py-10 sm:gap-10 sm:py-16 lg:grid-cols-2 lg:gap-14 lg:py-20">
            <div>
              <h1 className="max-w-xl text-balance font-display text-4xl font-extrabold leading-[1.04] tracking-tight sm:text-5xl lg:text-6xl">
                A real Los Angeles lead search
              </h1>
              <p className="mt-5 max-w-lg text-lg leading-relaxed text-white/85">
                See one dated website finding in ZIP code 90026 before running the same search yourself.
              </p>
              <Link
                href={WEBSITE_CHECK_EXAMPLE_SIGNUP}
                className="mt-6 inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-signal px-5 font-semibold text-white hover:bg-signal-600 focus-visible:outline-white"
              >
                Find plumbers in 90026 free
                <ArrowRight className="size-4 shrink-0" aria-hidden="true" />
              </Link>
            </div>
            <WebsiteCheckExample />
          </div>
        </section>

        <section aria-labelledby="outreach-priority" className="mx-auto max-w-6xl px-5 py-12 sm:py-16">
          <h2 id="outreach-priority" className="font-display text-3xl font-bold tracking-tight sm:text-4xl">
            What the outreach labels mean
          </h2>
          <dl className="mt-5 grid gap-5 sm:mt-7 sm:grid-cols-3 sm:gap-6">
            {OUTREACH_LABELS.map(({ label, description }) => (
              <div key={label} className="border-t border-sand pt-4">
                <dt className="font-display text-lg font-bold">{label}</dt>
                <dd className="mt-1.5 leading-relaxed text-ink-soft">{description}</dd>
              </div>
            ))}
          </dl>
          <Link
            href="/web-design-leads#search-my-area"
            className="mt-5 inline-flex min-h-11 items-center gap-2 rounded font-semibold text-signal hover:underline"
          >
            Search my area
            <ArrowRight className="size-4 shrink-0" aria-hidden="true" />
          </Link>
        </section>
        <section id="directory-example" aria-labelledby="directory-example-title" className="mx-auto grid max-w-6xl scroll-mt-28 items-center gap-7 border-t border-sand px-5 py-12 sm:py-16 lg:grid-cols-2 lg:gap-14">
          <div>
            <h2 id="directory-example-title" className="font-display text-3xl font-bold tracking-tight sm:text-4xl">
              What to do when a website is unlisted
            </h2>
            <p className="mt-4 max-w-md leading-relaxed text-ink-soft">
              These two directory listings in ZIP code 90026 had no website link. Search each business by name and
              confirm the location before deciding whether to reach out.
            </p>
            <Link
              href="/web-design-leads?website=unlisted#search-my-area"
              className="mt-5 inline-flex min-h-11 items-center gap-2 rounded font-semibold text-signal hover:underline"
            >
              Find leads with no website listed
              <ArrowRight className="size-4 shrink-0" aria-hidden="true" />
            </Link>
          </div>
          <LeadSearchPreview />
        </section>
      </main>

      <SiteFooter />
    </div>
  )
}
