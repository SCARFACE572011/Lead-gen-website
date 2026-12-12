import type { Metadata } from 'next'
import Link from 'next/link'
import { ArrowRight, Database, Gauge, MapPin, Search } from 'lucide-react'
import { SiteFooter, SiteHeader } from '@/components/marketing/MarketingChrome'
import BreadcrumbSchema from '@/components/seo/BreadcrumbSchema'
import JsonLd from '@/components/seo/JsonLd'
import { SITE_URL } from '@/components/seo/site'

const TITLE = 'About LeadZipp and Its Local Business Data'
const DESCRIPTION =
  'Learn how LeadZipp uses Overture Maps Places listings and dated website checks to help web designers and agencies research local businesses.'
const URL = `${SITE_URL}/about`
const OG = '/og?title=About+LeadZipp&subtitle=Local+business+listings+and+website+checks'

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: URL },
  openGraph: {
    title: `${TITLE} | LeadZipp`,
    description: DESCRIPTION,
    url: URL,
    type: 'website',
    images: [{ url: OG, width: 1200, height: 630, alt: 'About LeadZipp' }],
  },
  twitter: {
    card: 'summary_large_image',
    title: `${TITLE} | LeadZipp`,
    description: DESCRIPTION,
    images: [OG],
  },
}

const aboutSchema = {
  '@context': 'https://schema.org',
  '@type': 'AboutPage',
  '@id': `${URL}#page`,
  url: URL,
  name: TITLE,
  description: DESCRIPTION,
  about: { '@id': `${SITE_URL}/#software` },
  isPartOf: { '@id': `${SITE_URL}/#website` },
  inLanguage: 'en-US',
}

const PRINCIPLES = [
  {
    icon: Database,
    title: 'Where listings come from',
    body: 'LeadZipp uses Overture Maps Places. The directory can include a business name, address, public phone number and website link. Coverage varies by area and listings can be out of date.',
  },
  {
    icon: Gauge,
    title: 'How results are ordered',
    body: 'Outreach priority puts recent verified website findings first, followed by listings that need research and then other matches. A finding gives you something to check. Only the owner can tell you if they want help.',
  },
  {
    icon: MapPin,
    title: 'What a missing link means',
    body: 'Website unlisted means the directory has no standalone website link. Search the business name and town, then match its phone number or address. The owner may already have a site.',
  },
]

export default function AboutPage() {
  return (
    <div className="grain relative min-h-screen bg-paper text-ink">
      <SiteHeader />
      <BreadcrumbSchema
        items={[
          { name: 'Home', url: SITE_URL },
          { name: 'About LeadZipp', url: URL },
        ]}
      />
      <JsonLd data={aboutSchema} />

      <main id="main-content">
        <section className="topo relative overflow-hidden text-white">
          <div className="mx-auto max-w-4xl px-5 py-16 text-center sm:py-22">
            <span className="readout inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1.5 text-lime ring-1 ring-white/15">
              <span className="h-1.5 w-1.5 rounded-full bg-lime" /> About the product
            </span>
            <h1 className="mt-6 font-display text-[2.5rem] font-extrabold leading-[1.02] tracking-tight sm:text-[3.6rem]">
              What is LeadZipp?
            </h1>
            <p className="mx-auto mt-6 max-w-2xl text-lg leading-relaxed text-white/80">
              LeadZipp helps web designers, agencies and sales teams find local businesses by ZIP code,
              postal code or city. Choose a trade, review the listings, check websites and save a shortlist
              for follow-up.
            </p>
          </div>
        </section>

        <section className="mx-auto max-w-3xl px-5 py-16 sm:py-22">
          <p className="readout text-signal">A search in Doylestown, Pennsylvania</p>
          <h2 className="mt-3 font-display text-3xl font-extrabold leading-tight">
            How many roofing websites could you review?
          </h2>
          <div className="mt-6 space-y-5 text-[17px] leading-relaxed text-ink-soft">
            <p>
              We searched ZIP 18901 for roofers in December 2026. Of the 13 directory matches, nine had
              a website link. A five-mile search kept all 13 and added nine listings, eight with a link.
              See how we counted them in our{' '}
              <Link href="/blog/zip-code-vs-radius-business-leads" className="font-semibold text-signal underline underline-offset-4">
                ZIP code and radius study
              </Link>.
            </p>
            <p>
              If you design websites, open one of those links on your phone. Imagine a roof is leaking.
              Can you tell whether the roofer serves your town and find the number to call? Save the page
              and the step where you got stuck.
            </p>
          </div>
        </section>

        <section className="border-y border-sand bg-paper-2 py-16 sm:py-22">
          <div className="mx-auto max-w-6xl px-5">
            <p className="readout text-signal">Data and limits</p>
            <h2 className="mt-3 max-w-2xl font-display text-3xl font-extrabold leading-tight">
              How to read a LeadZipp result
            </h2>
            <div className="mt-10 grid gap-5 md:grid-cols-3">
              {PRINCIPLES.map((item) => (
                <article key={item.title} className="rounded-2xl border border-sand bg-white p-6">
                  <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-forest text-lime">
                    <item.icon className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <h3 className="mt-5 font-display text-lg font-bold">{item.title}</h3>
                  <p className="mt-2 text-[15px] leading-relaxed text-ink-soft">{item.body}</p>
                </article>
              ))}
            </div>
          </div>
        </section>

        <section className="mx-auto max-w-3xl px-5 py-16 sm:py-22">
          <p className="readout text-signal">Name and identity</p>
          <h2 className="mt-3 font-display text-3xl font-extrabold leading-tight">LeadZipp, with two p&apos;s.</h2>
          <p className="mt-5 text-[17px] leading-relaxed text-ink-soft">
            Our official website is <strong className="text-ink">leadzipp.com</strong>.
            You can check current search allowances, email credits and export options on the{' '}
            <Link href="/pricing" className="font-semibold text-signal underline underline-offset-4">pricing page</Link>.
          </p>

          <div className="mt-10 rounded-3xl border border-signal/25 bg-signal-50 p-7 sm:p-8">
            <h2 className="font-display text-2xl font-extrabold">Try a search in your area</h2>
            <p className="mt-3 text-[15px] leading-relaxed text-ink-soft">
              See which website issues LeadZipp checks or preview a local search without an account.
            </p>
            <div className="mt-6 flex flex-col gap-3 sm:flex-row">
              <Link href="/lead-scoring-methodology" className="inline-flex items-center justify-center gap-2 rounded-full bg-ink px-5 py-2.5 text-sm font-semibold text-white">
                View the methodology <ArrowRight className="h-4 w-4" />
              </Link>
              <Link href="/web-design-leads#search-my-area" className="inline-flex items-center justify-center gap-2 rounded-full bg-signal px-5 py-2.5 text-sm font-semibold text-white">
                <Search className="h-4 w-4" /> Preview a search
              </Link>
            </div>
          </div>
        </section>
      </main>

      <SiteFooter />
    </div>
  )
}
