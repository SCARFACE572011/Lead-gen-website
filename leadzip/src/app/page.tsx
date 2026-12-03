import Link from 'next/link'
import {
  MapPin, ArrowRight, Search, Target, Send, Database, Gauge, Mail,
  Download, Map as MapIcon, SlidersHorizontal, Check,
} from 'lucide-react'
import { HeroSearchWidget } from '@/components/landing/HeroSearchWidget'
import { LeadSearchPreview } from '@/components/landing/LeadSearchPreview'
import { Reveal } from '@/components/landing/Reveal'
import FaqSchema from '@/components/seo/FaqSchema'
import SoftwareApplicationSchema from '@/components/seo/SoftwareApplicationSchema'
import { SiteHeader, SiteFooter } from '@/components/marketing/MarketingChrome'
import { isOverturePilot } from '@/lib/providers/overturePilotCoverage'

const STEPS = [
  {
    n: '01', icon: MapPin, title: 'Drop a pin',
    body: 'Type a ZIP code and pick a trade: plumbers, dentists, roofers, anything. Set your radius and go.',
  },
  {
    n: '02', icon: Target, title: 'We map the block',
    body: 'See businesses in your search area and sort them by signals such as missing website listings or few reviews.',
  },
  {
    n: '03', icon: Send, title: 'Reach out first',
    body: 'Save the businesses you want to pitch, look up available contact details, and export your list.',
  },
]

const FEATURES = [
  { icon: Database, title: 'Local business listings', body: 'See business names and addresses, with phone numbers and website links when they are available.' },
  { icon: Gauge, title: 'Lead scoring that finds the gaps', body: 'We rank every result by opportunity. No website? Low reviews? Those float to the top. Every lead also carries a Digital Health Score you can turn into a shareable audit report and send straight to the owner.' },
  { icon: Mail, title: 'Business email finder', body: 'Look up email addresses for a business domain and see the confidence level when a match is available.' },
  { icon: Download, title: 'Export your lead list', body: 'Download selected leads as a CSV or a branded PDF for your outreach workflow.' },
  { icon: MapIcon, title: 'Own the whole territory', body: 'Flip to map view and watch your leads light up across the neighborhood. Follow a ZIP and get emailed when new businesses open in your area, so you can reach out while they’re brand new.' },
  { icon: SlidersHorizontal, title: 'Filter down to your buyer', body: 'Radius, rating, review count, has-website, category. Dial in exactly the businesses that fit before you spend a minute reaching out.' },
]

// Feature lines mirror the shipped code and the full pricing page. Anything
// listed here is live today, not planned.
const PLANS = [
  { name: 'Free', price: '$0', per: '/mo', blurb: 'Find and organize your first local leads.', feats: ['25 new live searches per month', '25 saved leads', '5 business email credits to start'], cta: 'Create a free account', href: '/signup', highlight: false },
  { name: 'Pro', price: '$25', per: '/mo', blurb: 'For freelancers and one-person shops.', feats: ['100 new live searches each month', '100 business email credits', 'Bulk search up to 10 ZIPs', 'CSV, white-label PDF & CRM push', 'Shareable audits + outreach tools', '1,000 saved leads'], cta: 'Start 7-day free trial', href: '/signup?plan=pro', highlight: true },
  { name: 'Agency', price: '$50', per: '/mo', blurb: 'For teams working territories.', feats: ['Everything in Pro', '300 pooled live searches', '500 pooled email credits', '10,000 saved leads', '5-seat team workspace', 'Bulk search 25 ZIPs + API access'], cta: 'Start 7-day free trial', href: '/signup?plan=agency', highlight: false },
]

const FAQS = [
  { q: 'What information is in a listing?', a: 'Listings include a business name and location. Phone numbers, websites, and ratings appear when included by the data source.' },
  { q: 'What makes a lead “high-scoring”?', a: 'We rank each business by how likely it is to need your services. Signals like having no website, few reviews, or a low rating push a business up your list, because those are the owners most open to help.' },
  { q: 'Can I find email addresses?', a: 'You can look up email addresses for businesses with a website. Results depend on the domain, and matches include a confidence level.' },
  { q: 'How do exports work?', a: 'Pro and Agency users can export lead lists as a CSV or branded PDF. Available contact details are included.' },
  { q: 'Do I need a credit card to start?', a: 'No. Free includes 25 new live territory searches and 5 welcome email credits. Upgrade to Pro for more live data, bulk ZIP search, full exports, and email alerts when new businesses open in your patch. Pro and Agency start with a 7-day free trial, which does need a card and charges nothing if you cancel before day 7.' },
]

export default function Home() {
  const pilot = isOverturePilot()
  const steps = pilot ? [
    { ...STEPS[0], title: 'Choose an area', body: 'Enter a ZIP code, postal code, or city. Add a business type to focus your search.' },
    { ...STEPS[1], title: 'Review the ranked leads', body: 'Each result tells you why it ranked there. Check a listed website for specific issues you could help fix.' },
    { ...STEPS[2], title: 'Save your shortlist' },
  ] : STEPS
  const features = pilot ? [
    FEATURES[0],
    { icon: Gauge, title: 'Website checks', body: 'See observed issues on checked pages, with the date each check ran.' },
    FEATURES[2],
    FEATURES[3],
    { icon: MapIcon, title: 'Work a territory', body: 'View listings on a map and save a search to revisit its results.' },
    { icon: SlidersHorizontal, title: 'Filter down to your buyer', body: 'Search by ZIP, postal code or city, then refine by category, website or listed phone.' },
  ] : FEATURES
  const faqs = pilot ? [
    { q: 'What information is in a listing?', a: 'Listings include business names and available addresses, public phone numbers and websites. Coverage and available details vary by location.' },
    { q: 'How do I find marketing opportunities?', a: 'In Find Leads, start with All businesses to see Outreach priority and the reason for each rank. Open Website prospects to check listed sites and build a shortlist. Each confirmed website issue includes a check date.' },
    { q: 'What does Market Gaps show?', a: 'Market Gaps compares six business categories by how many directory listings they have and how often a website is listed. Website percentages may come from a sample, and customer demand requires separate research. Open a category in Find Leads to see individual businesses.' },
    ...FAQS.slice(2),
  ] : FAQS
  return (
    <div className="grain relative min-h-screen bg-paper text-ink">
      <link rel="preload" href="/fonts/bricolage-grotesque-latin.woff2" as="font" type="font/woff2" crossOrigin="anonymous" />
      {/* SEO: JSON-LD scoped to the landing page. FAQ items come from the
          same FAQS constant the visible section renders, so the markup
          always matches on-page content. */}
      <SoftwareApplicationSchema />
      <FaqSchema items={faqs.map((f) => ({ question: f.q, answer: f.a }))} />

      {/* ================= NAV ================= */}
      <SiteHeader />

      {/* ================= MAIN ================= */}
      <main id="main-content">
      {/* ================= HERO ================= */}
      <section className="topo relative overflow-hidden text-white">
        <div className={`mx-auto grid max-w-6xl items-center gap-8 px-5 py-10 sm:gap-10 sm:py-18 lg:gap-14 ${pilot ? 'lg:grid-cols-2' : ''}`}>
          <div>
            <h1 className="text-balance font-display text-[2.375rem] font-extrabold leading-[1.02] tracking-tight sm:max-w-[15ch] sm:text-[3.75rem]">
              Find local businesses worth contacting
            </h1>
            <p className="mt-4 max-w-md text-base leading-relaxed text-white/80 sm:text-lg">
              {pilot
                ? 'Search by ZIP code, postal code, or city. See why each business ranks and find available contact details.'
                : 'Search a ZIP code and business type to find local businesses and their available contact details.'}
            </p>
            <div className="mt-6 max-w-xl">
              <HeroSearchWidget />
            </div>
            {pilot && (
              <Link
                href="/sample-territory"
                className="mt-2 inline-flex min-h-11 items-center gap-2 rounded-sm text-sm font-semibold text-white underline decoration-lime/75 underline-offset-4 hover:text-lime focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-lime"
              >
                See a real search example <ArrowRight className="size-4" aria-hidden="true" />
              </Link>
            )}
          </div>
          {pilot && <LeadSearchPreview />}
        </div>
      </section>

      {/* ================= HOW IT WORKS ================= */}
      <section id="how" className="mx-auto max-w-6xl px-5 py-20 sm:py-28">
        <Reveal>
          <h2 className="max-w-2xl font-display text-3xl font-extrabold leading-tight sm:text-[2.6rem]">
            Build a local shortlist
          </h2>
        </Reveal>
        <div className="mt-14 grid gap-6 md:grid-cols-3">
          {steps.map((s, i) => (
            <Reveal key={s.n} delay={i * 0.1}>
              <div className="relative h-full rounded-3xl border border-sand bg-white p-7 card-lift">
                <span className="font-mono text-sm font-bold text-signal">{s.n}</span>
                <span className="mt-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-signal-50">
                  <s.icon className="h-6 w-6 text-signal" />
                </span>
                <h3 className="mt-5 font-display text-xl font-bold">{s.title}</h3>
                <p className="mt-2 text-[15px] leading-relaxed text-ink-soft">{s.body}</p>
              </div>
            </Reveal>
          ))}
        </div>
      </section>

      {/* ================= FEATURES ================= */}
      <section id="features" className="relative border-y border-sand bg-paper-2 py-20 sm:py-28 map-grid">
        <div className="mx-auto max-w-6xl px-5">
          <Reveal className="max-w-2xl">
            <h2 className="font-display text-3xl font-extrabold leading-tight sm:text-[2.6rem]">
              Research businesses in your area
            </h2>
          </Reveal>
          <div className="mt-14 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {features.map((f, i) => (
              <Reveal key={f.title} delay={(i % 3) * 0.08}>
                <div className="group h-full rounded-2xl border border-sand bg-white p-6 transition-colors hover:border-signal/40">
                  <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-forest text-lime transition-colors group-hover:bg-signal group-hover:text-white">
                    <f.icon className="h-5 w-5" />
                  </span>
                  <h3 className="mt-5 font-display text-lg font-bold">{f.title}</h3>
                  <p className="mt-2 text-[15px] leading-relaxed text-ink-soft">{f.body}</p>
                </div>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      {/* ================= PRICING PREVIEW ================= */}
      <section className="mx-auto max-w-6xl px-5 py-20 sm:py-28">
        <Reveal className="mx-auto max-w-2xl text-center">
          <h2 className="font-display text-3xl font-extrabold leading-tight sm:text-[2.6rem]">
            Start with a free account
          </h2>
          <p className="mt-4 text-base text-stone">
            No card required for the Free plan. Pro and Agency offer separate 7-day trials that require a card.
          </p>
        </Reveal>
        <div className="mt-14 grid items-stretch gap-6 md:grid-cols-3">
          {PLANS.map((p, i) => (
            <Reveal key={p.name} delay={i * 0.08}>
              <div className={`relative flex h-full flex-col rounded-3xl border p-7 ${p.highlight ? 'border-signal-bright bg-forest text-white signal-glow' : 'border-sand bg-white'}`}>
                <h3 className={`font-display text-lg font-bold ${p.highlight ? 'text-lime' : ''}`}>{p.name}</h3>
                <p className={`mt-1 text-sm ${p.highlight ? 'text-white/70' : 'text-stone'}`}>{p.blurb}</p>
                <div className="mt-5 flex items-baseline gap-1">
                  <span className="font-display text-4xl font-extrabold">{p.price}</span>
                  <span className={`text-sm ${p.highlight ? 'text-white/60' : 'text-stone'}`}>{p.per}</span>
                </div>
                <ul className="mt-6 flex-1 space-y-2.5">
                  {(pilot ? p.feats.filter((f) => !['Shareable audits + outreach tools', 'Lead scoring + health scores', 'Every search filter'].includes(f)) : p.feats).map((f) => (
                    <li key={f} className="flex items-start gap-2 text-sm">
                      <Check className={`mt-0.5 h-4 w-4 flex-shrink-0 ${p.highlight ? 'text-lime' : 'text-signal'}`} />
                      <span className={p.highlight ? 'text-white/90' : 'text-ink-soft'}>{f}</span>
                    </li>
                  ))}
                </ul>
                <Link href={p.href} className={`mt-7 inline-flex items-center justify-center gap-2 rounded-full px-5 py-3 font-semibold transition-all active:scale-95 ${p.highlight ? 'bg-signal-bright text-ink hover:bg-[#FF6240]' : 'bg-ink text-paper hover:bg-ink-soft'}`}>
                  {p.cta} <ArrowRight className="h-4 w-4" />
                </Link>
              </div>
            </Reveal>
          ))}
        </div>
        <p className="mt-8 text-center text-sm text-stone">
          Compare every feature on the <Link href="/pricing" className="font-semibold text-signal underline-offset-2 hover:underline">full pricing page</Link>.
        </p>
      </section>

      {/* ================= FAQ ================= */}
      <section id="faq" className="border-t border-sand bg-paper-2 py-20 sm:py-28">
        <div className="mx-auto max-w-3xl px-5">
          <Reveal>
            <h2 className="font-display text-3xl font-extrabold leading-tight sm:text-[2.6rem]">
              Before your first search
            </h2>
          </Reveal>
          <div className="mt-12 divide-y divide-sand rounded-3xl border border-sand bg-white">
            {faqs.map((f) => (
              <details key={f.q} className="group px-6 py-5 [&_svg]:open:rotate-45">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4">
                  <span className="font-display text-lg font-semibold">{f.q}</span>
                  <span className="flex h-7 w-7 flex-shrink-0 items-center justify-center rounded-full bg-signal-50 text-signal transition-transform">
                    <svg width="14" height="14" viewBox="0 0 14 14" fill="none"><path d="M7 1v12M1 7h12" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></svg>
                  </span>
                </summary>
                <p className="mt-3 text-[15px] leading-relaxed text-ink-soft">{f.a}</p>
              </details>
            ))}
          </div>
        </div>
      </section>

      {/* ================= FINAL CTA ================= */}
      <section className="relative overflow-hidden bg-signal py-20 text-white sm:py-28">
        <div className="grain absolute inset-0 opacity-40" />
        <div className="relative mx-auto max-w-3xl px-5 text-center">
          <h2 className="font-display text-4xl font-extrabold leading-[1.02] sm:text-5xl">
            Find your first local lead
          </h2>
          {/* The accessible orange (#C22F0A) is only 5.67:1 against solid white,
              so this band has almost no headroom for dimming: /85 measured
              4.46:1. Body copy here sits at /90 (4.83:1) and takes its secondary
              rank from type size rather than from opacity. */}
          <p className="mx-auto mt-5 max-w-lg text-lg text-white/90">
            Create a free account, search your area, and save the businesses you want to contact.
          </p>
          <div className="mt-9 flex flex-col items-center justify-center gap-3 sm:flex-row">
            <Link href="/signup" className="inline-flex items-center gap-2 rounded-full bg-white px-7 py-3.5 font-semibold text-signal transition-transform hover:scale-[1.03] active:scale-95">
              <Search className="h-4 w-4" aria-hidden="true" /> Create a free account
            </Link>
            <Link href="/pricing" className="inline-flex items-center gap-2 rounded-full border border-white/40 px-7 py-3.5 font-semibold text-white transition-colors hover:bg-white/10">
              See pricing
            </Link>
          </div>
        </div>
      </section>
      </main>

      {/* ================= FOOTER ================= */}
      <SiteFooter />
    </div>
  )
}
