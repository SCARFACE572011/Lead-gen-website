import Link from 'next/link'
import Image from 'next/image'
import {
  MapPin, ArrowRight, Search, Target, Send, Database, Gauge, Mail,
  Download, Map as MapIcon, SlidersHorizontal, Star, Check, Sparkles,
} from 'lucide-react'
import { HeroSearchWidget } from '@/components/landing/HeroSearchWidget'
import { MapPanel } from '@/components/landing/MapPanel'
import { Reveal } from '@/components/landing/Reveal'
import FaqSchema from '@/components/seo/FaqSchema'
import SoftwareApplicationSchema from '@/components/seo/SoftwareApplicationSchema'
import { SiteHeader, SiteFooter } from '@/components/marketing/MarketingChrome'
import { isOverturePilot } from '@/lib/providers/overturePilotCoverage'

const TRADES = [
  'Plumbers', 'Dentists', 'Roofers', 'Salons', 'HVAC', 'Law Firms', 'Restaurants',
  'Contractors', 'Auto Shops', 'Realtors', 'Gyms', 'Electricians', 'Landscapers', 'Chiropractors',
]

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

const SHOWCASE = [
  { img: '/img/storefront.jpg', name: 'Marlowe Home Goods', cat: 'Retail · 90028', score: 92, tag: 'No website' },
  { img: '/img/tradesman.jpg', name: 'Ironwood Electric', cat: 'Electrician · 90026', score: 97, tag: 'No website' },
  { img: '/img/dentist.jpg', name: 'Bright Ave Dental', cat: 'Dentist · 90210', score: 84, tag: 'Weak reviews' },
  { img: '/img/cafe.jpg', name: 'Poppy & Rye Café', cat: 'Restaurant · 90012', score: 89, tag: 'No website' },
]

// Feature lines mirror the shipped code and the full pricing page. Anything
// listed here is live today, not planned.
const PLANS = [
  { name: 'Starter', price: '$0', per: 'forever', blurb: 'Kick the tires.', feats: ['25 searches / month', 'Real business data', 'Lead scoring + health scores', 'Every search filter'], cta: 'Start free', href: '/signup', highlight: false },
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
    { ...STEPS[0], body: 'Choose a country and enter a postal code or city. Add a category to focus your list.' },
    { ...STEPS[1], body: 'Browse local listings and check listed websites for issues you could help fix.' },
    STEPS[2],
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
        <div className="mx-auto grid max-w-6xl items-center gap-14 px-5 py-16 sm:py-24 lg:grid-cols-2">
          <div>
            <span className="readout inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1.5 text-lime ring-1 ring-white/15">
              <span className="h-1.5 w-1.5 rounded-full bg-lime" /> Local lead intelligence
            </span>
            <h1 className="mt-6 font-display text-[2.7rem] font-extrabold leading-[0.98] tracking-tight sm:text-6xl">
              Find local business leads.<br />
              Fill your <span className="relative whitespace-nowrap text-signal-bright">pipeline.
                <svg className="absolute -bottom-2 left-0 w-full" height="10" viewBox="0 0 200 10" fill="none" aria-hidden>
                  <path d="M2 7C40 3 160 3 198 7" stroke="#CBF23F" strokeWidth="3" strokeLinecap="round" />
                </svg>
              </span>
            </h1>
            <p className="mt-6 max-w-md text-lg leading-relaxed text-white/75">
              {pilot ? 'Find businesses by ZIP, postal code or city.' : 'Find local businesses by ZIP code and category.'} Build a shortlist
              with available contact details and see which businesses could use
              your services.
            </p>
            <div className="mt-8">
              <HeroSearchWidget />
            </div>
            {pilot && (
              <p className="mt-3 text-center text-sm text-white/75 sm:text-left">
                <Link href="/search" className="underline underline-offset-4 hover:text-white">Browse ZIP codes or search another area</Link>.
              </p>
            )}
            {/* Reassurance under the form, where the offer actually gets read.
                Lime stays on the single strongest phrase so it keeps its job as
                the rare accent rather than becoming a second badge. */}
            <p className="mt-5 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-sm text-white/70">
              <Sparkles className="h-4 w-4 shrink-0 text-lime" aria-hidden />
              <span className="font-semibold text-lime">7 days of Pro, free.</span>
              <span>Cancel before day 7 and pay nothing.</span>
              {/* Purely a visual separator between the two clauses: aria-hidden,
                  carries no information, and is dropped entirely below sm. Left
                  at /40 deliberately so it reads as punctuation, not as text. */}
              <span className="hidden text-white/40 sm:inline" aria-hidden>·</span>
              <span>Or stay on the free plan, 25 searches a month, no card.</span>
            </p>
            <p className="mt-5 text-sm text-white/65">
              Not sure where to begin?{' '}
              <Link href="/first-territory" className="font-semibold text-white underline decoration-lime/70 underline-offset-4 hover:text-lime">
                Ask us to build your first territory with you.
              </Link>
            </p>
          </div>
          <div className="pb-6 lg:pl-6">
            <MapPanel />
          </div>
        </div>
      </section>

      {/* ================= TRUST MARQUEE ================= */}
      <section className="border-y border-sand bg-paper-2 py-5">
        <div className="mx-auto flex max-w-6xl items-center gap-6 px-5">
          <span className="readout hidden flex-shrink-0 text-stone sm:block">Prospecting for →</span>
          <div className="relative flex-1 overflow-hidden [mask-image:linear-gradient(to_right,transparent,black_8%,black_92%,transparent)]">
            <div className="marquee-track gap-3">
              {TRADES.map((t) => (
                <span key={t} className="flex-shrink-0 rounded-full border border-sand bg-paper px-4 py-1.5 font-mono text-sm text-ink-soft">
                  {t}
                </span>
              ))}
              {/* Seamless-loop duplicate — visual only, hidden from screen readers */}
              {TRADES.map((t) => (
                <span key={`dup-${t}`} aria-hidden="true" className="flex-shrink-0 rounded-full border border-sand bg-paper px-4 py-1.5 font-mono text-sm text-ink-soft">
                  {t}
                </span>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* ================= HOW IT WORKS ================= */}
      <section id="how" className="mx-auto max-w-6xl px-5 py-20 sm:py-28">
        <Reveal>
          <span className="readout text-signal">The workflow</span>
          <h2 className="mt-3 max-w-2xl font-display text-3xl font-extrabold leading-tight sm:text-[2.6rem]">
            From a ZIP code to a booked call in three moves.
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
            <span className="readout text-signal">What you get</span>
            <h2 className="mt-3 font-display text-3xl font-extrabold leading-tight sm:text-[2.6rem]">
              Everything you need to turn a neighborhood into a pipeline.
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

      {/* ================= SHOWCASE ================= */}
      {!pilot && (
      <section className="mx-auto max-w-6xl px-5 py-20 sm:py-28">
        <div className="grid items-center gap-12 lg:grid-cols-2">
          <Reveal>
            <span className="readout text-signal">The output</span>
            <h2 className="mt-3 font-display text-3xl font-extrabold leading-tight sm:text-[2.6rem]">
              This is what a scored block looks like.
            </h2>
            <p className="mt-5 max-w-md text-lg leading-relaxed text-ink-soft">
              Run a search and every card comes back with a live address, phone, and score. The ones with
              <span className="font-semibold text-ink"> no website</span> or
              <span className="font-semibold text-ink"> thin reviews</span> rise to the top,
              because those owners are the easiest yes you’ll have all week.
            </p>
            <Link href="/signup" className="mt-8 inline-flex items-center gap-2 rounded-full bg-signal px-6 py-3 font-semibold text-white transition-all hover:bg-signal-600 active:scale-95">
              See leads in your area <ArrowRight className="h-4 w-4" />
            </Link>
          </Reveal>
          <div className="grid grid-cols-2 gap-4">
            {SHOWCASE.map((b, i) => (
              <Reveal key={b.name} delay={i * 0.08} className={i % 2 === 1 ? 'mt-8' : ''}>
                <div className="overflow-hidden rounded-2xl border border-sand bg-white card-lift">
                  <div className="relative aspect-[4/3]">
                    <Image src={b.img} alt={b.name} fill sizes="(max-width:768px) 45vw, 240px" className="object-cover" />
                    <span className="absolute right-2 top-2 rounded-lg bg-signal px-2 py-0.5 text-xs font-bold text-white">{b.tag}</span>
                  </div>
                  <div className="p-3.5">
                    <p className="truncate font-display text-[15px] font-bold">{b.name}</p>
                    <div className="mt-1 flex items-center justify-between">
                      <span className="readout !text-[11px] !normal-case tracking-normal text-stone">{b.cat}</span>
                      <span className="inline-flex items-center gap-1 rounded-md bg-forest px-1.5 py-0.5">
                        <Star className="h-2.5 w-2.5 fill-lime text-lime" />
                        <span className="font-mono text-xs font-bold text-white">{b.score}</span>
                      </span>
                    </div>
                  </div>
                </div>
              </Reveal>
            ))}
          </div>
        </div>
      </section>
      )}

      {/* ================= PRICING PREVIEW ================= */}
      <section className="mx-auto max-w-6xl px-5 py-20 sm:py-28">
        <Reveal className="mx-auto max-w-2xl text-center">
          <span className="readout text-signal">Simple pricing</span>
          <h2 className="mt-3 font-display text-3xl font-extrabold leading-tight sm:text-[2.6rem]">
            Start free. Upgrade when the deals roll in.
          </h2>
          <p className="mt-4 text-base text-stone">
            Pro and Agency trials take a card; the free plan never does. You get everything
            unlocked for 7 days, and you can cancel any time before day 7 without being
            charged.
          </p>
        </Reveal>
        <div className="mt-14 grid items-stretch gap-6 md:grid-cols-3">
          {PLANS.map((p, i) => (
            <Reveal key={p.name} delay={i * 0.08}>
              <div className={`relative flex h-full flex-col rounded-3xl border p-7 ${p.highlight ? 'border-signal-bright bg-forest text-white signal-glow' : 'border-sand bg-white'}`}>
                {p.highlight && (
                  <span className="absolute -top-3 left-1/2 -translate-x-1/2 rounded-full bg-signal px-3 py-1 text-xs font-bold text-white">
                    Best value
                  </span>
                )}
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
            <span className="readout text-signal">Questions</span>
            <h2 className="mt-3 font-display text-3xl font-extrabold leading-tight sm:text-[2.6rem]">
              The stuff people ask before their first search.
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
            Your next 50 clients are<br className="hidden sm:block" /> already on the map.
          </h2>
          {/* The accessible orange (#C22F0A) is only 5.67:1 against solid white,
              so this band has almost no headroom for dimming: /85 measured
              4.46:1. Body copy here sits at /90 (4.83:1) and takes its secondary
              rank from type size rather than from opacity. */}
          <p className="mx-auto mt-5 max-w-lg text-lg text-white/90">
            Run your first search free. No card, no demo data. Just type a ZIP or a city and
            watch your territory light up.
          </p>
          <div className="mt-9 flex flex-col items-center justify-center gap-3 sm:flex-row">
            <Link href="/signup" className="inline-flex items-center gap-2 rounded-full bg-white px-7 py-3.5 font-semibold text-signal transition-transform hover:scale-[1.03] active:scale-95">
              <Search className="h-4 w-4" /> Start finding leads
            </Link>
            <Link href="/pricing" className="inline-flex items-center gap-2 rounded-full border border-white/40 px-7 py-3.5 font-semibold text-white transition-colors hover:bg-white/10">
              See pricing
            </Link>
          </div>
          <p className="mt-6 text-sm text-white/90">
            Ready for more territory coverage? Pro and Agency include a 7-day free trial. Cancel before day 7 and pay nothing.
          </p>
        </div>
      </section>
      </main>

      {/* ================= FOOTER ================= */}
      <SiteFooter />
    </div>
  )
}
