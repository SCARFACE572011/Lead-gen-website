import Link from 'next/link'
import { ChevronDown } from 'lucide-react'
import { BrandLink } from '@/components/BrandLink'
import { isOverturePilotUi, OVERTURE_LICENSE_TEXT_PATH } from '@/lib/providers/overturePilotCoverage'
import { getFeaturedPages } from '@/lib/seoPages'
import { CookiePreferencesButton } from './CookiePreferencesButton'

/**
 * The one canonical marketing chrome. Every public marketing page renders
 * SiteHeader + SiteFooter from this module — do not add per-page copies.
 *
 * SiteHeader (mobile menu state) lives in ./SiteHeader.tsx behind a
 * 'use client' boundary and is re-exported here so pages keep importing
 * both from '@/components/marketing/MarketingChrome'. SiteFooter is
 * server-renderable, which keeps the large seoPages data module out of
 * the client bundle on server-component pages.
 */
export { SiteHeader } from './SiteHeader'

// ≥44px touch targets on mobile; compact rows again from md up.
const FOOTER_LINK_CLASS = 'inline-flex min-h-11 items-center rounded-sm hover:text-white hover:underline hover:underline-offset-4 md:min-h-0 md:py-1'

const PRODUCT_LINKS = [
  { label: 'Features', href: '/#features' },
  { label: 'Pricing', href: '/pricing' },
  { label: 'Web design leads', href: '/web-design-leads' },
  { label: 'Lead lists by city', href: '/leads' },
  { label: 'Compare tools', href: '/compare' },
  { label: 'Free website audit', href: '/free-audit' },
  { label: 'Compare website lists', href: '/resources/compare-website-lists' },
  { label: 'Free outreach kit', href: '/resources/web-design-outreach-kit' },
  { label: 'API', href: '/api-docs' },
  { label: 'Search', href: '/search' },
]

const COMPANY_LINKS = [
  { label: 'About LeadZipp', href: '/about' },
  { label: 'Blog', href: '/blog' },
  { label: 'Scoring methodology', href: '/lead-scoring-methodology' },
  { label: 'Sample territory', href: '/sample-territory' },
  { label: 'How it works', href: '/#how' },
  { label: 'FAQ', href: '/#faq' },
  { label: 'Log in', href: '/login' },
]

const LEGAL_LINKS = [
  { label: 'Privacy', href: '/privacy' },
  { label: 'Terms', href: '/terms' },
]

function FooterColumn({ title, links }: { title: string; links: { label: string; href: string }[] }) {
  return (
    <div>
      <p className="font-display text-sm font-bold text-white">{title}</p>
      <ul className="mt-2 text-sm">
        {links.map((link) => (
          <li key={link.href}>
            <Link href={link.href} prefetch={false} className={FOOTER_LINK_CLASS}>
              {link.label}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  )
}

export function SiteFooter() {
  const featuredMarkets = getFeaturedPages()
  return (
    <footer className="bg-forest pt-10 pb-6 text-white/80 sm:pt-14">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <div className="grid gap-8 md:grid-cols-[minmax(13rem,1fr)_2fr]">
          <div className="max-w-xs">
            <BrandLink dark />
            <p className="mt-2 text-sm leading-relaxed">
              Find and score local business leads by ZIP code, city, category, and radius.
            </p>
          </div>
          <nav aria-label="Footer" className="grid grid-cols-2 gap-x-6 gap-y-6 sm:grid-cols-3">
            <FooterColumn title="Product" links={PRODUCT_LINKS} />
            <FooterColumn title="Company" links={COMPANY_LINKS} />
            <div>
              <p className="font-display text-sm font-bold text-white">Legal</p>
              <ul className="mt-2 text-sm">
                {LEGAL_LINKS.map((link) => (
                  <li key={link.href}>
                    <Link href={link.href} prefetch={false} className={FOOTER_LINK_CLASS}>
                      {link.label}
                    </Link>
                  </li>
                ))}
                <li>
                  <CookiePreferencesButton />
                </li>
              </ul>
            </div>
          </nav>
        </div>

        <details className="group mt-8 border-y border-white/15">
          <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-2 rounded-sm text-sm font-bold text-white">
            Top markets
            <ChevronDown className="size-4 group-open:rotate-180" aria-hidden="true" />
          </summary>
          <nav aria-label="Featured markets">
            <ul className="grid grid-cols-2 gap-x-6 pb-4 text-sm sm:grid-cols-3 lg:grid-cols-4">
              {featuredMarkets.map((page) => (
                <li key={page.slug}>
                  <Link href={page.path} prefetch={false} className={FOOTER_LINK_CLASS}>{page.linkLabel}</Link>
                </li>
              ))}
            </ul>
          </nav>
        </details>

        <div className="mt-5 flex flex-col items-start justify-between gap-2 text-sm sm:flex-row">
          <p>© {new Date().getFullYear()} LeadZipp. All rights reserved.</p>
          {isOverturePilotUi() && (
            <a href={OVERTURE_LICENSE_TEXT_PATH} className="underline underline-offset-4 hover:text-white">
              Overture Maps Places data license
            </a>
          )}
        </div>
      </div>
    </footer>
  )
}
