import type { Metadata } from 'next'
import Link from 'next/link'
import { ArrowRight } from 'lucide-react'
import { SiteHeader, SiteFooter } from '@/components/marketing/MarketingChrome'
import BreadcrumbSchema from '@/components/seo/BreadcrumbSchema'
import JsonLd from '@/components/seo/JsonLd'
import { SITE_URL } from '@/components/seo/site'
import { WebsiteListChecker } from './WebsiteListChecker'

const title = 'Compare Two Website Lists for Free'
const description = 'Paste two lists of URLs or domains to see which sites are new, shared or only in the first list. Copy the cleaned results in your browser. No account needed.'
const url = SITE_URL + '/resources/compare-website-lists'
const image = '/og?title=Compare+two+website+lists&subtitle=Keep+just+the+new+domains.+Free%2C+no+signup.'

export const metadata: Metadata = {
  title, description, alternates: { canonical: url },
  openGraph: { title, description, url, type: 'website', images: [{ url: image, width: 1200, height: 630, alt: 'Compare two website lists for free' }] },
  twitter: { card: 'summary_large_image', title, description, images: [image] },
}

export default function CompareWebsiteListsPage() {
  return (
    <div className="min-h-screen bg-paper text-ink">
      <SiteHeader />
      <BreadcrumbSchema items={[{ name: 'Home', url: SITE_URL }, { name: 'Compare website lists', url }]} />
      <JsonLd data={{
        '@context': 'https://schema.org', '@type': 'WebApplication', name: 'LeadZipp Website List Checker',
        url, description, applicationCategory: 'BusinessApplication', operatingSystem: 'Any',
        offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' },
      }} />
      <main id="main-content" className="mx-auto max-w-5xl px-4 py-8 sm:px-6 sm:py-12">
        <h1 className="text-balance font-display text-[clamp(2.1rem,5vw,3.6rem)] font-extrabold leading-[1.05] tracking-[-0.04em]">
          Compare two website lists
        </h1>
        <p className="mt-3 max-w-2xl text-base leading-relaxed text-ink-soft sm:text-lg">
          Which websites did your latest search add? Paste one domain or URL per line to find duplicates and copy just the new sites. Free, no signup.
        </p>
        <WebsiteListChecker toolUrl={url} />
        <div className="mt-10 grid gap-7 border-t border-sand pt-7 md:grid-cols-2 md:gap-12">
          <section>
            <h2 className="font-display text-xl font-bold">What counts as a match?</h2>
            <p className="mt-2 leading-relaxed text-ink-soft">
              We compare hostnames. <code className="text-sm">www.example.com/jobs</code> and <code className="text-sm">example.com</code> match.
              Other subdomains like <code className="text-sm">shop.example.com</code> stay separate. We ignore ports, paths, query strings and repeated entries within each list.
            </p>
            <p className="mt-3 leading-relaxed text-ink-soft">
              A shared site can represent several branches. Check addresses before merging records. This tool doesn’t visit the sites or verify ownership.
            </p>
          </section>
          <section>
            <h2 className="font-display text-xl font-bold">Try it on your next lead search</h2>
            <p className="mt-2 leading-relaxed text-ink-soft">
              Put the websites you’ve already reviewed in the first column. Widen your search and paste the website column from the second batch. Keep the original rows for businesses with no link.
            </p>
            <p className="mt-3 leading-relaxed text-ink-soft">
              In our <Link href="/blog/zip-code-vs-radius-business-leads" className="font-semibold text-forest underline underline-offset-4">ZIP code vs. radius test</Link>, widening the search around Doylestown added nine roofing listings. Eight had website links.
            </p>
            <Link href="/web-design-leads" className="mt-3 inline-flex min-h-11 items-center gap-2 font-bold text-signal underline-offset-4 hover:underline">
              Find local web design leads <ArrowRight className="size-4" aria-hidden="true" />
            </Link>
          </section>
        </div>
      </main>
      <SiteFooter />
    </div>
  )
}
