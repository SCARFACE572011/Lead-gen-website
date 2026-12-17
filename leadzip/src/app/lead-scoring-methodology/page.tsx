import type { Metadata } from 'next'
import Link from 'next/link'
import { ArrowRight, Calculator, Check, Search } from 'lucide-react'
import { SiteFooter, SiteHeader } from '@/components/marketing/MarketingChrome'
import BreadcrumbSchema from '@/components/seo/BreadcrumbSchema'
import FaqSchema from '@/components/seo/FaqSchema'
import JsonLd from '@/components/seo/JsonLd'
import { SITE_URL } from '@/components/seo/site'
import { WEBSITE_CHECK_FRESH_MS, WEBSITE_PROSPECT_LIMIT } from '@/lib/leadOpportunity'
import { isOverturePilot, OVERTURE_ATTRIBUTION_URL } from '@/lib/providers/overturePilotCoverage'

const catalogMode = isOverturePilot()
const freshDays = WEBSITE_CHECK_FRESH_MS / 86_400_000
const TITLE = catalogMode ? 'How LeadZipp Checks Website Prospects' : 'Local Business Lead Scoring Methodology'
const DESCRIPTION = catalogMode
  ? 'See how LeadZipp ranks outreach opportunities, what it checks on business websites, and which directory details may be unavailable.'
  : 'See exactly how LeadZipp scores local business leads from 0 to 100 using website, review, rating, reachability, proximity, and category signals.'
const URL = `${SITE_URL}/lead-scoring-methodology`
const OG = catalogMode
  ? '/og?title=How+LeadZipp+checks+website+prospects&subtitle=Checked+pages+and+recent+findings'
  : '/og?title=Local+business+lead+scoring&subtitle=Every+signal+and+weight,+explained'

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: URL },
  openGraph: {
    title: `${TITLE} | LeadZipp`,
    description: DESCRIPTION,
    url: URL,
    type: 'article',
    images: [{ url: OG, width: 1200, height: 630, alt: TITLE }],
  },
  twitter: {
    card: 'summary_large_image',
    title: `${TITLE} | LeadZipp`,
    description: DESCRIPTION,
    images: [OG],
  },
}

const LEGACY_FAQS = [
  {
    question: 'What is a local business lead score?',
    answer:
      'A local business lead score ranks a prospect by how actionable the sales opportunity is. LeadZipp uses a 0–100 scale. Website gaps, a thin review footprint, a fixable rating, phone reachability, proximity, and category relevance can all add points.',
  },
  {
    question: 'Does a high LeadZipp score mean the business is bad?',
    answer:
      'No. It means the business has visible digital gaps that may create a sales opening. A busy contractor with no website can be an excellent business and a high-opportunity lead at the same time.',
  },
  {
    question: 'What is the difference between opportunity score and digital health score?',
    answer:
      'Opportunity score is for the seller: higher means there may be more to fix and a clearer reason to contact the business. Digital health score is for the business owner: higher means the listing, website, and conversion setup are stronger.',
  },
  {
    question: 'Is the scoring model AI-generated or a black box?',
    answer:
      'No. The opportunity score is deterministic. The same input produces the same score, and every point comes from the published rules on this page.',
  },
]

const CATALOG_FAQS = [
  {
    question: 'When does a website finding qualify for the shortlist?',
    answer: `The check must have completed less than ${freshDays} days ago and found at least one issue on the checked page. Each finding has a page link and a check date.`,
  },
  {
    question: 'What does “Website unlisted” mean?',
    answer: 'The directory has no standalone website recorded for the business. Its website status is unknown. A listed social profile can give you another place to confirm the business’s website.',
  },
  {
    question: 'How is outreach priority calculated?',
    answer: 'Among loaded results, recent verified website findings rank first, then directory clues worth researching, then other matches. Within each group, reachable contacts, the number of findings, and distance help order businesses.',
  },
  {
    question: 'What happens when a website blocks the check?',
    answer: 'The website stays unchecked. The shortlist uses observations from pages LeadZipp could read.',
  },
  {
    question: 'Which checks use my allowance?',
    answer: `New requests to a business’s website count toward your website-check allowance. LeadZipp reuses a matching check that is less than ${freshDays} days old.`,
  },
]

const methodologySchema = {
  '@context': 'https://schema.org',
  '@type': 'TechArticle',
  '@id': `${URL}#article`,
  url: URL,
  headline: TITLE,
  description: DESCRIPTION,
  datePublished: '2026-08-13',
  dateModified: catalogMode ? '2026-12-02' : '2026-08-13',
  author: { '@id': `${SITE_URL}/#organization` },
  publisher: { '@id': `${SITE_URL}/#organization` },
  mainEntityOfPage: { '@id': URL },
  about: ['local business leads', 'lead scoring', 'sales prospecting'],
  inLanguage: 'en-US',
}

const REVIEW_ROWS = [
  ['Fewer than 5 reviews', '+20'],
  ['5–14 reviews', '+15'],
  ['15–39 reviews', '+10'],
  ['40–99 reviews', '+5'],
  ['100 or more reviews', '+2'],
]

const RATING_ROWS = [
  ['No rating', '+10'],
  ['Below 2.0', '+5'],
  ['2.0–2.9', '+18'],
  ['3.0–3.79', '+15'],
  ['3.8–4.39', '+8'],
  ['4.4 or higher', '+3'],
]

function ScoreTable({ caption, rows }: { caption: string; rows: string[][] }) {
  return (
    <div className="overflow-hidden rounded-2xl border border-sand bg-white">
      <table className="w-full text-left text-sm">
        <caption className="border-b border-sand bg-paper-2 px-5 py-3 text-left font-display text-base font-bold text-ink">
          {caption}
        </caption>
        <tbody className="divide-y divide-sand">
          {rows.map(([signal, points]) => (
            <tr key={signal}>
              <th scope="row" className="px-5 py-3 font-medium text-ink-soft">{signal}</th>
              <td className="px-5 py-3 text-right font-mono font-bold text-signal">{points}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function CatalogMethodology() {
  return (
    <>
      <section className="mx-auto max-w-3xl px-5 py-16 sm:py-22">
        <h2 className="font-display text-3xl font-extrabold leading-tight">What LeadZipp checks on a page</h2>
        <p className="mt-5 text-[17px] leading-relaxed text-ink-soft">
          Find Leads checks a listed website when you request it. Each finding includes a link to the checked page and the date of the check.
        </p>
        <ul className="mt-8 divide-y divide-sand rounded-2xl border border-sand bg-card px-5">
          {[
            'The page loaded over HTTP.',
            'The page source had no mobile viewport tag.',
            'The page source had no title.',
          ].map((finding) => (
            <li key={finding} className="flex items-start gap-3 py-4 text-ink-soft">
              <Check className="mt-1 h-4 w-4 shrink-0 text-signal" aria-hidden="true" />
              {finding}
            </li>
          ))}
        </ul>
      </section>

      <section className="border-y border-sand bg-paper-2 py-16 sm:py-22">
        <div className="mx-auto max-w-3xl px-5">
          <h2 className="font-display text-3xl font-extrabold leading-tight">How LeadZipp ranks businesses</h2>
          <h3 className="mt-6 font-display text-xl font-bold">All leads</h3>
          <p className="mt-2 text-[17px] leading-relaxed text-ink-soft">
            Outreach priority ranks your loaded results. It starts with recent verified findings, then businesses worth researching because the directory has no standalone site listed, followed by other directory matches. A listed phone number or verified email helps place a business higher within its group.
          </p>
          <p className="mt-3 text-[17px] leading-relaxed text-ink-soft">
            If you continue from a search preview in the same tab, Preview first can put the matching businesses you saw earlier at the top. Use Result actions to switch to Outreach priority.
          </p>
          <h3 className="mt-6 font-display text-xl font-bold">Verified</h3>
          <p className="mt-2 text-[17px] leading-relaxed text-ink-soft">
            The shortlist shows up to {WEBSITE_PROSPECT_LIMIT} businesses with recent findings from your loaded results, with one result per website host. It favors listed phone numbers and verified emails, then considers the number of findings and distance.
          </p>
          <h3 className="mt-6 font-display text-xl font-bold">Needs research</h3>
          <p className="mt-2 text-[17px] leading-relaxed text-ink-soft">
            These listings have no standalone website link. Search the name and location, then compare the address or phone number before deciding whether to suggest a new site.
          </p>
          <Link className="mt-4 inline-block font-semibold text-signal underline underline-offset-4" href="/blog/verify-business-website-before-outreach">
            How to check whether a business already has a website
          </Link>
        </div>
      </section>

      <section className="mx-auto max-w-3xl px-5 py-16 sm:py-22">
        <h2 className="font-display text-3xl font-extrabold leading-tight">Where listing details come from</h2>
        <p className="mt-5 text-[17px] leading-relaxed text-ink-soft">
          Find Leads uses Overture Maps Places for local business listings. Website URLs, social profile links, and phone numbers depend on what the listing includes. Missing details stay unknown.
        </p>
        <a href={OVERTURE_ATTRIBUTION_URL} className="mt-4 inline-flex min-h-11 items-center gap-2 font-semibold text-signal underline underline-offset-4">
          Overture Maps sources and licenses <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </a>
      </section>
    </>
  )
}

export default function LeadScoringMethodologyPage() {
  const faqs = catalogMode ? CATALOG_FAQS : LEGACY_FAQS
  return (
    <div className="grain relative min-h-screen bg-paper text-ink">
      <SiteHeader />
      <BreadcrumbSchema
        items={[
          { name: 'Home', url: SITE_URL },
          { name: catalogMode ? 'Website prospect methodology' : 'Lead scoring methodology', url: URL },
        ]}
      />
      <FaqSchema items={faqs} />
      <JsonLd data={methodologySchema} />

      <main id="main-content">
        <section className="topo relative overflow-hidden text-white">
          <div className="mx-auto max-w-4xl px-5 py-16 text-center sm:py-22">
            {!catalogMode && (
              <span className="readout inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1.5 text-lime ring-1 ring-white/15">
                <Calculator className="h-3.5 w-3.5" aria-hidden="true" /> Transparent methodology
              </span>
            )}
            <h1 className="mt-6 font-display text-[2.45rem] font-extrabold leading-[1.02] tracking-tight sm:text-[3.55rem]">
              {catalogMode ? 'How LeadZipp checks website prospects.' : 'How LeadZipp scores local business leads.'}
            </h1>
            <p className="mx-auto mt-6 max-w-2xl text-lg leading-relaxed text-white/80">
              {catalogMode
                ? 'Find Leads gives you a specific website issue to discuss when you reach out to a local business.'
                : 'Every lead gets an explainable 0–100 opportunity score. There is no hidden model: the exact signals and weights are published below.'}
            </p>
            <p className="readout mt-5 text-white/60">
              Methodology updated {catalogMode ? 'December 1, 2026' : 'August 13, 2026'}
            </p>
          </div>
        </section>

        {catalogMode ? <CatalogMethodology /> : <>
        <section className="mx-auto max-w-3xl px-5 py-16 sm:py-22">
          <p className="readout text-signal">What the number means</p>
          <h2 className="mt-3 font-display text-3xl font-extrabold leading-tight">
            Digital weakness can be a sales opportunity.
          </h2>
          <div className="mt-6 space-y-5 text-[17px] leading-relaxed text-ink-soft">
            <p>
              Traditional lead scoring often rewards company size or engagement. Local prospecting needs a
              different question: <strong className="text-ink">which business has a visible problem you can
              credibly help solve?</strong> LeadZipp therefore gives more opportunity points to signals such as
              no website, very few reviews, and a middling rating.
            </p>
            <p>
              A high score does not judge the quality of the company. It says the listing shows a clear opening
              for a relevant service provider. A successful plumber with no website may be both a good business
              and an excellent web-design prospect.
            </p>
          </div>

          <div className="mt-10 grid gap-4 sm:grid-cols-3">
            {[
              ['80–100', 'Hot lead', 'The clearest visible gaps and a practical way to make contact.'],
              ['50–79', 'Warm lead', 'Several useful signals, but the opening may need more research.'],
              ['0–49', 'Low priority', 'A stronger digital presence or fewer immediately actionable signals.'],
            ].map(([range, label, body]) => (
              <div key={range} className="rounded-2xl border border-sand bg-paper-2 p-5">
                <p className="font-mono text-xl font-bold text-signal">{range}</p>
                <h3 className="mt-2 font-display font-bold">{label}</h3>
                <p className="mt-2 text-sm leading-relaxed text-ink-soft">{body}</p>
              </div>
            ))}
          </div>
        </section>

        <section className="border-y border-sand bg-paper-2 py-16 sm:py-22">
          <div className="mx-auto max-w-5xl px-5">
            <p className="readout text-signal">The exact opportunity-score weights</p>
            <h2 className="mt-3 font-display text-3xl font-extrabold leading-tight">Every point, line by line.</h2>
            <p className="mt-5 max-w-3xl text-[16px] leading-relaxed text-ink-soft">
              Points are added, then the result is capped at 100. Category match and proximity are calculated
              relative to the search the user actually ran.
            </p>

            <div className="mt-10 grid gap-5 md:grid-cols-2">
              <ScoreTable caption="Website and reachability" rows={[
                ['Valid phone number', '+15'],
                ['No website listed', '+35'],
                ['Website listed', '+5'],
                ['Category matches the search', '+10'],
              ]} />
              <ScoreTable caption="Proximity within the search radius" rows={[
                ['Closest 20% of radius', '+12'],
                ['20–40% of radius', '+9'],
                ['40–80% of radius', '+5'],
                ['Outer 20% of radius', '+2'],
              ]} />
              <ScoreTable caption="Review footprint" rows={REVIEW_ROWS} />
              <ScoreTable caption="Rating gap" rows={RATING_ROWS} />
            </div>

            <div className="mt-6 rounded-2xl border border-sand bg-white p-6">
              <h3 className="font-display text-lg font-bold">Why very low ratings do not receive the most points</h3>
              <p className="mt-2 text-[15px] leading-relaxed text-ink-soft">
                A rating below 2.0 may indicate a defunct listing, spam, or a business with problems that a
                marketing service cannot solve. The strongest rating opportunity sits between 2.0 and 3.79,
                where the reputation gap is visible but the listing is more likely to be workable.
              </p>
            </div>
          </div>
        </section>

        <section className="mx-auto max-w-3xl px-5 py-16 sm:py-22">
          <p className="readout text-signal">Two scores, two audiences</p>
          <h2 className="mt-3 font-display text-3xl font-extrabold leading-tight">
            Opportunity score is not digital health score.
          </h2>
          <p className="mt-5 text-[17px] leading-relaxed text-ink-soft">
            LeadZipp deliberately keeps these measures separate. Opportunity score helps a seller decide whom
            to contact first. Digital health score helps a business owner understand what is working online.
            As one rises, the other often falls.
          </p>

          <div className="mt-8 overflow-hidden rounded-2xl border border-sand bg-white">
            <table className="w-full text-left text-sm">
              <thead className="bg-forest text-white">
                <tr>
                  <th className="px-5 py-4 font-display text-base">Digital health pillar</th>
                  <th className="px-5 py-4 text-right font-display text-base">Maximum</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-sand">
                {[
                  ['Google Maps profile completeness and reputation', '30 points'],
                  ['Website quality, security, domain, and availability', '35 points'],
                  ['Conversion signals such as contact path, mobile readiness, speed, and analytics', '35 points'],
                ].map(([pillar, points]) => (
                  <tr key={pillar}>
                    <th scope="row" className="px-5 py-4 font-medium leading-relaxed text-ink-soft">{pillar}</th>
                    <td className="px-5 py-4 text-right font-mono font-bold text-signal">{points}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="mt-8 rounded-2xl border border-signal/25 bg-signal-50 p-6">
            <h3 className="font-display text-lg font-bold">What the model does not use</h3>
            <ul className="mt-4 space-y-3">
              {[
                'Private financial, demographic, or personal data',
                'Guessed revenue, headcount, or owner identity',
                'Email opens, tracking pixels, or hidden behavioral profiles',
                'A generative-AI judgment that cannot be explained',
              ].map((item) => (
                <li key={item} className="flex items-start gap-2.5 text-[15px] text-ink-soft">
                  <Check className="mt-0.5 h-4 w-4 shrink-0 text-signal" aria-hidden="true" /> {item}
                </li>
              ))}
            </ul>
          </div>
        </section>
        </>}

        <section className="border-t border-sand bg-paper-2 py-16 sm:py-22">
          <div className="mx-auto max-w-3xl px-5">
            {!catalogMode && <p className="readout text-signal">Questions</p>}
            <h2 className="mt-3 font-display text-3xl font-extrabold leading-tight">
              {catalogMode ? 'Website prospect FAQ' : 'Lead scoring FAQ.'}
            </h2>
            <div className="mt-10 divide-y divide-sand rounded-3xl border border-sand bg-white">
              {faqs.map((item) => (
                <details key={item.question} className="group px-6 py-5">
                  <summary className="cursor-pointer list-none font-display text-[17px] font-semibold leading-snug">
                    {item.question}
                  </summary>
                  <p className="mt-3 text-[15px] leading-relaxed text-ink-soft">{item.answer}</p>
                </details>
              ))}
            </div>

            <div className="mt-10 flex flex-col items-center rounded-3xl bg-forest px-6 py-10 text-center text-white sm:px-10">
              <h2 className="font-display text-2xl font-extrabold">
                {catalogMode ? 'Search your area' : 'Put the model against a real ZIP code.'}
              </h2>
              <p className="mt-3 max-w-lg text-white/75">
                {catalogMode
                  ? 'Enter a ZIP code, postal code, or city, then check listed websites to find opportunities.'
                  : 'Run a live search, sort by opportunity score, and inspect every signal yourself.'}
              </p>
              <Link href={catalogMode ? '/web-design-leads#search-my-area' : '/signup'} className="mt-6 inline-flex items-center gap-2 rounded-full bg-signal px-6 py-3 font-semibold text-white hover:bg-signal-600 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white">
                <Search className="h-4 w-4" aria-hidden="true" />
                {catalogMode ? 'Find website prospects' : 'Find local business leads'}
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </div>
          </div>
        </section>
      </main>

      <SiteFooter />
    </div>
  )
}
