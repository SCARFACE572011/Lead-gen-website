/**
 * Comparison landing pages for /compare/[slug].
 *
 * ACCURACY RULES for this file, because every company named here is real:
 *
 *   1. Only statements a competitor publicly advertises about itself are
 *      allowed. Positioning lines and feature category names were checked
 *      against each company's own live marketing site in August 2026.
 *   2. No invented pricing. Where a competitor publishes prices we say only
 *      that prices are published, never a figure we did not verify. Where a
 *      competitor sells through a sales process we say that and stop.
 *   3. No feature matrix full of X marks. Every row of every comparison
 *      table below is prose describing what each product is for. Absence of
 *      a capability is never asserted unless the company itself says so.
 *   4. Anything uncertain was omitted rather than softened.
 *
 * Claims about LeadZipp itself are drawn from this site's own product pages.
 * Style rule: no em dashes anywhere in this file's copy.
 */

import { PLAN_POLICY } from './planPolicy'
import type { Faq } from './seoPages'

export const COMPARISON_AS_OF = 'August 2026'
export const COMPARISON_DISCLAIMER = `Competitor details reflect publicly available information as of ${COMPARISON_AS_OF}.`

export interface ComparisonRow {
  dimension: string
  leadzipp: string
  competitor: string
}

export interface ComparisonPage {
  slug: string
  competitor: string
  competitorShort: string
  /** One line summary used on the /compare index. */
  summary: string
  metaTitle: string
  metaDescription: string
  ogTitle: string
  ogSubtitle: string
  h1: string
  lede: string
  /** The honest one sentence answer, shown high on the page. */
  verdict: string
  competitorPanel: { heading: string; body: string; bullets: string[] }
  leadzippPanel: { heading: string; body: string; bullets: string[] }
  rows: ComparisonRow[]
  chooseCompetitor: { heading: string; items: string[] }
  chooseLeadzipp: { heading: string; items: string[] }
  overlap: string
  faqs: Faq[]
  ctaHeading: string
}

/* ------------------------------------------------------------------ */

const APOLLO: ComparisonPage = {
  slug: 'leadzipp-vs-apollo',
  competitor: 'Apollo.io',
  competitorShort: 'Apollo',
  summary: 'A large B2B contact database and sales engagement platform, compared with a local business prospecting tool.',
  metaTitle: 'LeadZipp vs Apollo.io: Which Prospecting Tool Fits Your Work',
  metaDescription:
    'Apollo is a B2B contact database for outbound teams. LeadZipp finds and scores local businesses by ZIP or city. An honest look at which fits your motion.',
  ogTitle: 'LeadZipp vs Apollo.io',
  ogSubtitle: 'Two different sales motions, not two versions of the same tool',
  h1: 'LeadZipp vs Apollo.io',
  lede:
    'These two tools get compared often and they are not really competitors. Apollo is built for teams running outbound into other companies. LeadZipp is built for agencies and freelancers selling websites, SEO and marketing services to local businesses in a defined area. Picking correctly is mostly a question of who you sell to.',
  verdict:
    'If your buyer has a job title, use Apollo. If your buyer has a storefront, use LeadZipp.',
  competitorPanel: {
    heading: 'What Apollo is built for',
    body:
      'Apollo describes itself as an AI sales platform for sales and marketing teams, and its own site names sales leaders, account executives, sales development representatives, revenue operations and marketers as its audiences. The product is organized around finding the right people inside target companies and then working them through a sequence.',
    bullets: [
      'A large B2B contact and company database. Apollo advertises 240M+ contacts and 30M+ companies on its homepage.',
      'Prospecting filters built around firmographics and personas, such as job title, company size and industry.',
      'Sales engagement built in, including sequences and an AI assistant.',
      'Data enrichment, workflow automation, a browser extension and CRM integrations.',
      'Plans and prices published openly on its pricing page, including a free plan.',
    ],
  },
  leadzippPanel: {
    heading: 'What LeadZipp is built for',
    body:
      'LeadZipp helps web designers and small agencies build a shortlist of local businesses. Pick a city or postal code in a supported area, choose a trade and radius, and review the listing details and website findings available for that search.',
    bullets: [
      'Local business listings in supported search areas.',
      'Outreach priority puts recent verified website findings ahead of directory clues worth researching.',
      'Filters for your trade and search radius, with a verified website prospect shortlist.',
      'Find available business email addresses with a confidence badge on each result.',
      'Save your shortlist and export or send to a CRM with an eligible plan.',
    ],
  },
  rows: [
    {
      dimension: 'Who it is built for',
      leadzipp: 'Agencies, freelancers and local sales teams selling to small businesses in a territory.',
      competitor: 'Sales and marketing teams running outbound into other companies, from SDRs to RevOps.',
    },
    {
      dimension: 'Where the records come from',
      leadzipp: 'Local business listings with available contact details.',
      competitor: 'A B2B contact and company database, with enrichment on top.',
    },
    {
      dimension: 'How you pick targets',
      leadzipp: 'Geography first. ZIP code, or city plus country plus radius, then a category, then local filters.',
      competitor: 'Company and person attributes first. Industry, headcount, job title and similar filters.',
    },
    {
      dimension: 'What the score means',
      leadzipp: 'Recent verified website findings rank ahead of directory clues and other matches.',
      competitor: 'Fit and intent signals against your ideal customer profile.',
    },
    {
      dimension: 'What happens after the list',
      leadzipp: 'Review the checked page and date, find available emails, and save or export the shortlist.',
      competitor: 'Sequencing and engagement inside the same platform, plus enrichment and CRM sync.',
    },
    {
      dimension: 'How it is bought',
      leadzipp: `Self serve. Free includes ${PLAN_POLICY.free.liveSearchesPerMonth} live searches, Pro includes 100, and Agency includes 300 pooled searches, with a no-card Free account.`,
      competitor: 'Self serve, with plans and prices published on their pricing page and a free plan available.',
    },
  ],
  chooseCompetitor: {
    heading: 'Choose Apollo if',
    items: [
      'You sell software or services to other companies and your buyer is identified by job title.',
      'You need contact records for named accounts rather than businesses in a geography.',
      'You want prospecting and sequencing in one platform for an SDR team.',
      'Your list is built from industry, headcount and technology filters.',
    ],
  },
  chooseLeadzipp: {
    heading: 'Choose LeadZipp if',
    items: [
      'You sell websites, SEO, ads or marketing services to local businesses.',
      'Your territory is a ZIP code, a city or a radius rather than an industry vertical.',
      'You want to find the businesses with the most obvious gaps before you write a word of outreach.',
      'You need something a solo operator or a small agency can run without a sales ops function.',
    ],
  },
  overlap:
    'Where they genuinely overlap is the moment you have a business and want a contact address for it. Apollo does that at scale for corporate contacts. LeadZipp does it for local businesses that have their own domain. If you sell to both kinds of buyer, running both is a perfectly reasonable setup and plenty of agencies do exactly that.',
  faqs: [
    {
      question: 'Is LeadZipp an Apollo alternative?',
      answer:
        'LeadZipp fits teams that build local lists by territory and trade. You can review a checked website or research a directory listing before adding it to your shortlist. Apollo serves teams prospecting for named job titles inside companies.',
    },
    {
      question: 'Can Apollo find local businesses by ZIP code?',
      answer:
        'Apollo is organized around company and contact attributes rather than around a map, so building a list of every plumber inside a radius is not the motion it is designed for. That difference in starting point is the real distinction between the two products, and it is why the results feel so different even when the underlying task sounds similar.',
    },
    {
      question: 'Which one is cheaper?',
      answer:
        `Both publish free and paid plans. LeadZipp Free includes ${PLAN_POLICY.free.liveSearchesPerMonth} new live searches per month with no credit card. Use each pricing page to check current paid rates and allowances.`,
    },
    {
      question: 'Can I use both?',
      answer:
        'Yes, and it is a common setup for agencies with mixed clients. LeadZipp fills the top of the funnel for local work, where the list has to come from a map. Apollo covers outbound into companies where the list comes from firmographics. They solve different halves of a mixed pipeline.',
    },
  ],
  ctaHeading: 'See what a local list actually looks like',
}

const HUNTER: ComparisonPage = {
  slug: 'leadzipp-vs-hunter-io',
  competitor: 'Hunter.io',
  competitorShort: 'Hunter',
  summary: 'An email finding and verification platform, compared with a tool that finds the businesses in the first place.',
  metaTitle: 'LeadZipp vs Hunter.io: Find Businesses or Find Emails',
  metaDescription:
    'Hunter.io verifies emails for domains you already have. LeadZipp finds the local businesses first, scores them, then finds the email. How the two fit.',
  ogTitle: 'LeadZipp vs Hunter.io',
  ogSubtitle: 'One finds the email. The other finds the business.',
  h1: 'LeadZipp vs Hunter.io',
  lede:
    'This comparison has a cleaner answer than most. Hunter starts from a domain you already have and finds the email addresses behind it. LeadZipp starts from a map and finds the businesses worth contacting at all. The question is not which is better. It is which half of the problem you currently have.',
  verdict:
    'Hunter answers "what is their email address". LeadZipp answers "which businesses should I be emailing".',
  competitorPanel: {
    heading: 'What Hunter is built for',
    body:
      'Hunter describes itself as an all-in-one email outreach platform. Its core tools are built around professional email addresses: finding them, verifying that they are deliverable, and sending to them. If you already know which companies you want to reach, Hunter is a well established way to get the addresses.',
    bullets: [
      'Domain Search, which returns the email addresses associated with a domain.',
      'Email Finder for a specific person at a specific company.',
      'Email Verifier for checking deliverability before you send.',
      'Campaigns and sequences for sending the outreach itself, plus an API and integrations.',
      'Plans and prices published openly, including a free tier with a monthly credit allowance.',
    ],
  },
  leadzippPanel: {
    heading: 'What LeadZipp is built for',
    body:
      'LeadZipp helps you find the businesses to research. Pick an area and a category, review the available directory details and website findings, then look for a contact address for the prospects you want to pursue.',
    bullets: [
      'Search by city or postal code in supported areas, with a radius and an industry filter.',
      'Business listings with address, phone and website where available.',
      'Outreach priority surfaces recent verified website findings first.',
      'Look up available business email addresses using credits and review the confidence badge on each result.',
      'Open the checked page and date for a verified finding. Save or export the shortlist.',
    ],
  },
  rows: [
    {
      dimension: 'Where you start',
      leadzipp: 'A map. You do not know the businesses yet, and finding them is the point.',
      competitor: 'A domain or a company you already have in hand.',
    },
    {
      dimension: 'Core job',
      leadzipp: 'Build and score a list of local businesses worth contacting.',
      competitor: 'Find and verify professional email addresses, then send to them.',
    },
    {
      dimension: 'Best fit buyer',
      leadzipp: 'Agencies and freelancers selling to local businesses in a territory.',
      competitor: 'Anyone doing email outreach who already knows their target list.',
    },
    {
      dimension: 'Email verification depth',
      leadzipp: 'A single confidence badge on each found address, inside the prospecting flow.',
      competitor: 'A dedicated verification product, including bulk checks and an API.',
    },
    {
      dimension: 'Phone and address data',
      leadzipp: 'Shown when available in the listing. Check contact details before using them.',
      competitor: 'Focused on email rather than on local contact details.',
    },
    {
      dimension: 'How it is bought',
      leadzipp: `Free includes ${PLAN_POLICY.free.liveSearchesPerMonth} new live searches per month with no card. Paid plans add higher allowances.`,
      competitor: 'Published plans with a free tier that includes a monthly credit allowance.',
    },
  ],
  chooseCompetitor: {
    heading: 'Choose Hunter if',
    items: [
      'You already have the list and you only need the addresses.',
      'Deliverability matters enough that you want dedicated verification, in bulk or by API.',
      'You want to send the campaign from the same tool that found the address.',
      'Your targets are companies with corporate domains rather than local businesses.',
    ],
  },
  chooseLeadzipp: {
    heading: 'Choose LeadZipp if',
    items: [
      'You do not have a list yet and the businesses you want are defined by where they are.',
      'You want to research directory listings with no standalone website recorded.',
      'You want the phone number and address as much as the email, because local outreach is multi channel.',
      'You want the list scored before you start rather than sorted alphabetically.',
    ],
  },
  overlap:
    'The genuine overlap is one feature deep. LeadZipp includes an email finder because a list without contact details is not much use, and it works the same way any pattern and verification based finder does: better with an established domain, weaker without one. Hunter has spent far longer on that specific problem and offers more around it. Plenty of agencies use LeadZipp to build the list and Hunter to go deeper on the addresses that matter most.',
  faqs: [
    {
      question: 'Does LeadZipp replace Hunter.io?',
      answer:
        'LeadZipp combines local prospect search with an email lookup for available addresses. Hunter covers deeper email verification and sending workflows, including bulk verification.',
    },
    {
      question: 'What happens when a listing has no website link?',
      answer:
        'The directory has no website recorded for that business. Look up the business name and city to see whether it has a site. Contact information depends on the individual listing and the sources you can verify.',
    },
    {
      question: 'Can I use Hunter with a LeadZipp list?',
      answer:
        'Yes. Export the list to CSV with the website column intact and you have exactly the input an email finder wants. Build the shortlist in LeadZipp and pass the verified domains to your email tool. Use any other contact details you can verify for listings without a domain.',
    },
    {
      question: 'Which one should a new agency start with?',
      answer:
        'Start with the half you are missing. If you have a target list and no addresses, that is an email tool problem. If you are staring at a blank spreadsheet wondering which businesses to approach, that is a prospecting problem, and no email finder solves it because it needs a domain from you before it can do anything.',
    },
  ],
  ctaHeading: 'Build the list first',
}

const ZOOMINFO: ComparisonPage = {
  slug: 'leadzipp-vs-zoominfo',
  competitor: 'ZoomInfo',
  competitorShort: 'ZoomInfo',
  summary: 'An enterprise go-to-market intelligence platform, compared with a self serve local prospecting tool.',
  metaTitle: 'LeadZipp vs ZoomInfo: Enterprise GTM Data or Local Leads',
  metaDescription:
    'ZoomInfo is enterprise go-to-market intelligence. LeadZipp is a self serve tool for finding and scoring local businesses. Which one matches your motion.',
  ogTitle: 'LeadZipp vs ZoomInfo',
  ogSubtitle: 'Enterprise GTM intelligence next to local business prospecting',
  h1: 'LeadZipp vs ZoomInfo',
  lede:
    'These two products sit at opposite ends of the market. ZoomInfo is a go-to-market intelligence platform used by sales, marketing and recruiting teams inside larger organizations. LeadZipp is a self serve tool for finding local businesses on a map and working out which of them need help. If you are comparing them, the deciding factor is almost always the size of the company you sell to.',
  verdict:
    'ZoomInfo is built for teams selling to companies. LeadZipp is built for people selling to Main Street.',
  competitorPanel: {
    heading: 'What ZoomInfo is built for',
    body:
      'ZoomInfo describes itself as a go-to-market intelligence platform that helps businesses find, engage and win customers, and says it serves sales, marketing and recruiting teams across industries such as software, manufacturing, business services and healthcare. It is a broad platform rather than a single tool.',
    bullets: [
      'A B2B contact and company intelligence database.',
      'Buying signals and intent data to prioritise accounts.',
      'Website visitor identification.',
      'Sales engagement and workflow automation, plus conversation intelligence.',
      'Sold through a sales process rather than a published self serve checkout, so pricing is a conversation with their team.',
    ],
  },
  leadzippPanel: {
    heading: 'What LeadZipp is built for',
    body:
      'LeadZipp builds a local prospect list from a city or postal code and a trade. Agencies and freelancers can review recent website findings, research directory clues, and save businesses worth following up with.',
    bullets: [
      'Business listings selected by area and category.',
      'Outreach priority ranks recent verified website findings ahead of directory clues.',
      'See the checked page and date for verified website findings. Look up available business emails.',
      'CSV, branded PDF and direct push into HubSpot, Pipedrive or GoHighLevel.',
      `Self serve with ${PLAN_POLICY.free.liveSearchesPerMonth} new live searches per month on Free, 100 on Pro, and 300 pooled on Agency.`,
    ],
  },
  rows: [
    {
      dimension: 'Company size it serves',
      leadzipp: 'Solo operators, freelancers and small agencies.',
      competitor: 'Larger sales, marketing and recruiting organizations.',
    },
    {
      dimension: 'Target buyer of the end user',
      leadzipp: 'Local businesses with a physical location and a service area.',
      competitor: 'Other companies, identified by firmographics and contact records.',
    },
    {
      dimension: 'Data model',
      leadzipp: 'Live business listings read at search time.',
      competitor: 'A maintained contact and company intelligence database with signal layers on top.',
    },
    {
      dimension: 'Signals it surfaces',
      leadzipp: 'Checked website findings and directory clues, with available contact details.',
      competitor: 'Buying intent, website visitors and account level activity.',
    },
    {
      dimension: 'Time to first list',
      leadzipp: 'Create a free account and run a search for an area and trade.',
      competitor: 'A platform rollout, typically with onboarding.',
    },
    {
      dimension: 'How it is bought',
      leadzipp: 'Self serve, with public pricing and a free plan.',
      competitor: 'Through their sales team. No published self serve price list to point at.',
    },
  ],
  chooseCompetitor: {
    heading: 'Choose ZoomInfo if',
    items: [
      'You run a sales team selling into mid-market or enterprise accounts.',
      'You need intent data and website visitor identification to prioritise accounts.',
      'You want one platform covering data, engagement and conversation intelligence.',
      'You have the budget process and the team to make a platform purchase worth it.',
    ],
  },
  chooseLeadzipp: {
    heading: 'Choose LeadZipp if',
    items: [
      'You sell websites, SEO, ads or marketing to local businesses.',
      'You want to start today without a demo, a rollout or a procurement cycle.',
      'The signal you care about is whether a business has a decent web presence at all.',
      'You would rather pay for one job done well than for a platform you use ten percent of.',
    ],
  },
  overlap:
    'There is very little genuine overlap, which is the useful conclusion here. A local marketing agency will not find independent plumbers and salons in a corporate contact database, and an enterprise sales team will not find named decision makers at target accounts in a map search. If you are weighing these two against each other, you are probably still deciding what kind of business you are running.',
  faqs: [
    {
      question: 'Is LeadZipp a ZoomInfo alternative?',
      answer:
        'Not in the general sense. They serve different markets with different data. LeadZipp is an alternative if the specific thing you wanted was a list of local businesses in an area, because that is a map problem rather than a corporate database problem. For account based enterprise selling, ZoomInfo is in a category LeadZipp does not compete in.',
    },
    {
      question: 'Does ZoomInfo cover small local businesses?',
      answer:
        'Their published positioning centers on go-to-market intelligence for company level selling across industries like software, manufacturing, business services and healthcare. Rather than guess at coverage of independent local trades, the practical test is to ask them directly about the categories and geographies you sell into, since that is a question only they can answer accurately.',
    },
    {
      question: 'What does ZoomInfo cost?',
      answer:
        `They do not publish a self serve price list, so pricing comes from a conversation with their sales team and depends on licences and usage. Any specific figure quoted on a competitor comparison page is secondhand at best, which is why there is not one here. LeadZipp publishes its pricing openly, including a free plan at ${PLAN_POLICY.free.liveSearchesPerMonth} live searches a month.`,
    },
    {
      question: 'Can a small agency use ZoomInfo?',
      answer:
        'That is a question for them rather than for us. What we can say is what LeadZipp assumes: no procurement process, no seat minimum, and a free tier so you can see the data before you decide. If those constraints describe your situation, that is the honest reason to look at a smaller, single purpose tool.',
    },
  ],
  ctaHeading: 'Start with one ZIP code',
}

const B2BLEADFINDER: ComparisonPage = {
  slug: 'leadzipp-vs-b2bleadfinder',
  competitor: 'B2B Lead Finder',
  competitorShort: 'B2B Lead Finder',
  summary: 'The closest overlap on this list. Both find local businesses with weak digital presence for agencies.',
  metaTitle: 'LeadZipp vs B2B Lead Finder: The Closest Comparison',
  metaDescription:
    'B2B Lead Finder scans map data for local businesses with weak digital presence, for web design and SEO agencies. So does LeadZipp. Where they differ.',
  ogTitle: 'LeadZipp vs B2B Lead Finder',
  ogSubtitle: 'Same job, different bets on how to do it',
  h1: 'LeadZipp vs B2B Lead Finder',
  lede:
    'This is the closest comparison on the site, so it deserves a straight answer rather than a sales pitch. Both tools do the same fundamental thing: they read local business listings, flag the ones with a weak online presence, and hand the result to an agency or freelancer selling web and marketing services. If you are choosing between them, the differences are in the details rather than the concept.',
  verdict:
    'Same core idea. The real questions are how you want to search, how you want to pay, and how far the list travels afterwards.',
  competitorPanel: {
    heading: 'What B2B Lead Finder advertises',
    body:
      'Their site leads with finding businesses that do not have a website, and describes scanning Google Maps to discover businesses with a weak digital presence. The stated audience is web design agencies, SEO agencies, digital marketing freelancers and B2B sales teams, which is close to identical to who LeadZipp is built for.',
    bullets: [
      'A Google Maps based lead scanner.',
      'A digital health score with audit reports.',
      'Decision maker intelligence, competitor analysis and review sentiment analysis.',
      'A built in Kanban pipeline for working the leads, plus call log and script tooling.',
      'A 7-day free trial advertised across their plans.',
    ],
  },
  leadzippPanel: {
    heading: 'What LeadZipp does',
    body:
      'LeadZipp helps a local agency find and review prospects by territory. Check which page had an issue and when LeadZipp checked it, research listings with a website unlisted, and save a shortlist you can work.',
    bullets: [
      'Business listings in supported search areas.',
      'Outreach priority based on verified website findings and directory clues.',
      'Search by city or postal code in supported areas, with a trade and radius.',
      'A checked URL and date for each verified website finding.',
      'Email finder with a confidence badge, CSV and branded PDF export, and direct push into HubSpot, Pipedrive or GoHighLevel, plus a public API on Agency.',
      'Claim a ZIP code and get emailed when new businesses appear in it.',
      `A free plan with ${PLAN_POLICY.free.liveSearchesPerMonth} new live searches per month and no credit card.`,
    ],
  },
  rows: [
    {
      dimension: 'Core idea',
      leadzipp: 'Find local businesses with digital presence gaps and score them.',
      competitor: 'Find local businesses with digital presence gaps and score them.',
    },
    {
      dimension: 'Listing sources named publicly',
      leadzipp: 'Local business listings.',
      competitor: 'Google Maps, per their own site copy.',
    },
    {
      dimension: 'Working the list',
      leadzipp: 'Export led. CSV, branded PDF, or push into HubSpot, Pipedrive or GoHighLevel, plus a public API on Agency.',
      competitor: 'Pipeline led. They advertise a Kanban CRM inside the product, with call log and script tooling.',
    },
    {
      dimension: 'Free access',
      leadzipp: `A free plan with ${PLAN_POLICY.free.liveSearchesPerMonth} new live searches per month and no credit card.`,
      competitor: 'A 7-day free trial advertised across plans.',
    },
    {
      dimension: 'Geography',
      leadzipp: 'City and postal-code search in supported areas. Listing coverage varies by location and category.',
      competitor: 'Publishes location pages across several countries and cities.',
    },
    {
      dimension: 'Prospect facing output',
      leadzipp: 'The checked URL and date you can refer to when contacting a business owner.',
      competitor: 'A digital health score and audit reports.',
    },
  ],
  chooseCompetitor: {
    heading: 'Choose B2B Lead Finder if',
    items: [
      'You want your prospecting and your pipeline board in the same product.',
      'You prefer working leads inside the tool rather than exporting them somewhere else.',
      'Their specific feature set, including the call script and review sentiment tooling, matches how you sell.',
      'A trial is enough evaluation for you and you do not need a permanent free tier.',
    ],
  },
  chooseLeadzipp: {
    heading: 'Choose LeadZipp if',
    items: [
      'You already run a CRM and want leads pushed into it rather than a second pipeline to maintain.',
      'You want to compare local listings and available contact details before you export.',
      'You prospect in bursts and want a free tier that stays free between campaigns.',
      'You want territory alerts when new businesses open in a ZIP code you have claimed.',
      'You want an API, because your process is partly automated already, and the Agency plan fits.',
    ],
  },
  overlap:
    'It would be dishonest to pretend these tools are far apart. They target the same buyer with the same core insight, and any agency would get value from either. The practical way to decide is to run the same search in both for a category and area you know well, then look at which list you would actually pick up the phone and work. A free plan makes that test easy on this side, and their trial makes it easy on theirs.',
  faqs: [
    {
      question: 'What is the real difference between LeadZipp and B2B Lead Finder?',
      answer:
        `The concept is the same, so the difference is in the execution. LeadZipp searches local business listings, keeps a permanent free tier at ${PLAN_POLICY.free.liveSearchesPerMonth} live searches a month, and is built around getting the list out into your CRM through integrations and, on Agency, a public API. They advertise a Google Maps scanner with a Kanban pipeline built into the product, which suits agencies that would rather work leads in one place.`,
    },
    {
      question: 'Which one has better data?',
      answer:
        'Coverage and contact details vary by category and location. Test both tools with the same trade and an area you know, then check the returned listings against sources you trust.',
    },
    {
      question: 'Do both work outside the United States?',
      answer:
        'LeadZipp supports city and postal-code searches in several markets outside the United States. Industry filters describe what you can search for. Listing coverage depends on the area and trade you choose. B2B Lead Finder also publishes guides for several countries.',
    },
    {
      question: 'Can I try LeadZipp before paying?',
      answer:
        `Yes. Free includes ${PLAN_POLICY.free.liveSearchesPerMonth} new live searches per month and 5 welcome email credits with no card. See pricing for paid plan terms and allowances.`,
    },
  ],
  ctaHeading: 'Run the same search in both and compare',
}

const D7LEADFINDER: ComparisonPage = {
  slug: 'leadzipp-vs-d7-lead-finder',
  competitor: 'D7 Lead Finder',
  competitorShort: 'D7',
  summary: 'A bulk local lead search tool built around volume per search, compared with a live search that arrives already scored.',
  metaTitle: 'LeadZipp vs D7 Lead Finder: Bulk Leads or a Scored List',
  metaDescription:
    'D7 Lead Finder returns bulk local business leads per search. LeadZipp reads live data and scores who needs help most. An honest look at which fits your work.',
  ogTitle: 'LeadZipp vs D7 Lead Finder',
  ogSubtitle: 'Volume per search next to a scored shortlist',
  h1: 'LeadZipp vs D7 Lead Finder',
  lede:
    'These two are genuinely close. Both take a keyword and a location and return local business leads for agencies and freelancers to work. The difference is the bet each one makes. D7 leads with volume and data fields per search. LeadZipp leads with live data read at search time and a score that says who to pitch first.',
  verdict:
    'The D7 bet is more leads per search. The LeadZipp bet is knowing which of them to pitch first.',
  competitorPanel: {
    heading: 'What D7 Lead Finder advertises',
    body:
      'Their site leads with finding business leads in any category across any country in the world, from a keyword and a location, with results back within minutes and exports in multiple formats. The emphasis throughout is breadth: how many leads a search returns and how many data fields come attached to each one.',
    bullets: [
      'Up to 1,200 business leads per search, per their homepage.',
      'Contact fields including email address, website, postal address, phone and social media links.',
      'Signal fields including review scores from Google, Yelp and Facebook, ad platform and pixel detection, and website technology detection.',
      'Bulk search and API access.',
      'Three month to month plans, named Starter, Agency and Professional, sized by searches per day, with prices published on their plan page.',
    ],
  },
  leadzippPanel: {
    heading: 'What LeadZipp does differently',
    body:
      'LeadZipp starts from the same input, an area and a category, and makes a different bet about what you need back. Instead of maximizing rows, it combines area and category filters with the available prospecting signals, so you can shortlist who to call first.',
    bullets: [
      'Local business listings filtered by location and business type.',
      'Recent verified website findings and directory clues, ordered by outreach priority.',
      'Search by city or postal code in supported areas, with a trade and radius.',
      'Email finder with a confidence badge, metered in credits that every plan includes.',
      'Save the shortlist and export it as CSV or branded PDF, or send it to a CRM on eligible plans.',
      `A free plan with ${PLAN_POLICY.free.liveSearchesPerMonth} new live searches per month and no credit card.`,
    ],
  },
  rows: [
    {
      dimension: 'Core idea',
      leadzipp: 'Find local business listings and review website findings before shortlisting.',
      competitor: 'Return as many business leads as possible for a keyword and a location.',
    },
    {
      dimension: 'What a search returns',
      leadzipp: 'A filterable list of local businesses with available prospecting signals.',
      competitor: 'Up to 1,200 leads per search with a wide set of contact and signal fields, per their site.',
    },
    {
      dimension: 'How results are prioritized',
      leadzipp: 'Recent verified website findings rank ahead of directory clues and other matches.',
      competitor: 'Their site describes sortable columns and per lead fields such as review scores and technology detection.',
    },
    {
      dimension: 'Allowance model',
      leadzipp: `Monthly. Free includes ${PLAN_POLICY.free.liveSearchesPerMonth} live searches, Pro 100 and Agency 300 pooled, with cached reruns free.`,
      competitor: 'Daily. Their plans are sized by searches per day, from 10 on Starter to 100 on Professional.',
    },
    {
      dimension: 'Prospect facing output',
      leadzipp: 'A checked website URL and date to reference in outreach, with shortlist exports on eligible plans.',
      competitor: 'Exports in multiple formats, including CSV, Excel and PDF.',
    },
    {
      dimension: 'Free access',
      leadzipp: `A free plan with ${PLAN_POLICY.free.liveSearchesPerMonth} new live searches per month and no credit card.`,
      competitor: 'Free searches advertised on their homepage, then month to month plans with published prices.',
    },
  ],
  chooseCompetitor: {
    heading: 'Choose D7 Lead Finder if',
    items: [
      'Raw volume per search is the metric you care about, and 1,200 rows is a feature rather than a chore.',
      'You want per lead fields like ad pixel detection, social links and website technology flags.',
      'Your workflow already handles qualification, so you want maximum input rather than a ranked shortlist.',
      'A daily search allowance fits how you prospect better than a monthly one.',
    ],
  },
  chooseLeadzipp: {
    heading: 'Choose LeadZipp if',
    items: [
      'You would rather start from a ranked shortlist than qualify a thousand rows by hand.',
      'You want to find local business listings by area and trade.',
      'You want to verify the checked page before using a finding in outreach.',
      'You want leads pushed into HubSpot, Pipedrive or GoHighLevel rather than exported and re-imported.',
      'You prospect in bursts and want a free tier that stays free between campaigns.',
    ],
  },
  overlap:
    'The overlap here is real: same buyer, same starting input, same promise of local business leads with contact details. What separates them is what lands on your screen afterwards, a high volume export on one side and a scored shortlist on the other. The honest test is the one we suggest for every close comparison: run a category and an area you know well in both, and see which output you would actually work through by Friday.',
  faqs: [
    {
      question: 'Is LeadZipp a D7 Lead Finder alternative?',
      answer:
        'Both help you find businesses by trade and location. D7 advertises volume and data fields per search. LeadZipp organizes local listings into a shortlist with verified website findings and CRM export on eligible plans.',
    },
    {
      question: 'Which returns more leads per search?',
      answer:
        'D7 advertises up to 1,200 business leads per search. LeadZipp organizes the listings available for your trade and radius into a ranked list. Result counts vary by search.',
    },
    {
      question: 'What does D7 Lead Finder cost?',
      answer:
        `They publish three month to month plans, named Starter, Agency and Professional, sized by searches per day, with prices shown on their plan page. Prices change, so check their page for current figures rather than trusting a number written into a comparison. LeadZipp publishes current rates and allowances on its pricing page. Free includes ${PLAN_POLICY.free.liveSearchesPerMonth} new live searches per month.`,
    },
    {
      question: 'Do both work outside the United States?',
      answer:
        'D7 advertises worldwide coverage. LeadZipp supports searches by city or postal code in several markets. Listing coverage varies by market and category. Run the same search in each tool to compare your target area.',
    },
  ],
  ctaHeading: 'See what a scored list looks like',
}

const OUTSCRAPER: ComparisonPage = {
  slug: 'leadzipp-vs-outscraper',
  competitor: 'Outscraper',
  competitorShort: 'Outscraper',
  summary: 'A pay as you go data extraction platform, compared with a tool that turns the same map data into a scored pitch list.',
  metaTitle: 'LeadZipp vs Outscraper: Raw Records or a Scored List',
  metaDescription:
    'Outscraper extracts business records from Google Maps, pay as you go. LeadZipp turns one live search into a scored pitch list. Which fits how you prospect.',
  ogTitle: 'LeadZipp vs Outscraper',
  ogSubtitle: 'Raw data extraction next to a finished prospecting workflow',
  h1: 'LeadZipp vs Outscraper',
  lede:
    'Plenty of agencies prospect by pulling Google Maps data, and Outscraper is one of the established ways to do it. It hands you raw business records by the thousand, priced per record. LeadZipp starts from the same kind of public map data and does the next steps for you: scoring, contact finding and pitch ready output. The comparison is really between buying data and buying the finished list.',
  verdict:
    'If you build data pipelines, buy records from Outscraper. If you pitch clients, LeadZipp hands you the list already scored.',
  competitorPanel: {
    heading: 'What Outscraper is built for',
    body:
      'Outscraper describes itself as a business data and enrichment platform, offering real time intelligence from Google Maps and more than 50 other sources, enriched with contacts, reviews and company insights. It is a data extraction service first: you choose a source, define a query, and receive records in bulk, through a dashboard or an API.',
    bullets: [
      'A Google Maps scraper and a Google Maps reviews scraper, alongside scrapers for sources like Trustpilot, TripAdvisor, Yellow Pages and Amazon.',
      'An emails and contacts scraper and an email address validator.',
      'APIs for most services, built for developers and automated pipelines.',
      'Pay as you go pricing, priced per record, with a free tier covering an initial allowance that resets every 30 days.',
      'A results guarantee, with refunds if tools fail to retrieve data, per their pricing page.',
    ],
  },
  leadzippPanel: {
    heading: 'What LeadZipp is built for',
    body:
      'LeadZipp lets you search local business listings, review website findings, and save a shortlist in the same workflow. Email lookup and shortlist export help you act on the businesses you choose.',
    bullets: [
      'Business listings in supported search areas.',
      'Outreach priority based on verified website findings and directory clues.',
      'Email finder with a confidence badge, metered in credits that every plan includes.',
      'Save the shortlist and export it as CSV or branded PDF, or send it to a CRM on eligible plans.',
      'Flat self serve plans with a permanent free tier, rather than per record metering.',
    ],
  },
  rows: [
    {
      dimension: 'What you buy',
      leadzipp: 'A prospecting workflow: search, score, contact, export.',
      competitor: 'Data extraction: raw records from the source you choose.',
    },
    {
      dimension: 'Where the data comes from',
      leadzipp: 'Local business listings in supported regions.',
      competitor: 'Google Maps plus more than 50 other sources, per their site.',
    },
    {
      dimension: 'Qualification',
      leadzipp: 'Review recent verified website findings, directory clues and the available contact details.',
      competitor: 'Their platform centers on extraction and enrichment, adding contacts, reviews and company insights to records.',
    },
    {
      dimension: 'Interface',
      leadzipp: 'A web app built around one search flow, with no code anywhere.',
      competitor: 'A dashboard for one off jobs and APIs for automated pipelines.',
    },
    {
      dimension: 'Pricing model',
      leadzipp: `Flat monthly plans. Free includes ${PLAN_POLICY.free.liveSearchesPerMonth} live searches, Pro 100, Agency 300 pooled, with cached reruns free.`,
      competitor: 'Pay as you go, priced per record, with a free tier that resets every 30 days.',
    },
    {
      dimension: 'Best fit user',
      leadzipp: 'An agency or freelancer who wants a pitch list today.',
      competitor: 'A developer, analyst or team that wants raw data to feed its own process.',
    },
  ],
  chooseCompetitor: {
    heading: 'Choose Outscraper if',
    items: [
      'You need raw datasets at a scale no prospecting interface is built for, and per record pricing suits that.',
      'Your targets go beyond local business listings, into sources like review platforms and marketplaces.',
      'You have a pipeline, a developer or a data team, and an API is the integration you actually want.',
      'You want to pay only when you pull data, with no monthly subscription.',
    ],
  },
  chooseLeadzipp: {
    heading: 'Choose LeadZipp if',
    items: [
      'The spreadsheet was never the goal. You want to know which businesses to pitch first.',
      'You want to review website findings and find available emails while building your shortlist.',
      'You want a flat, predictable monthly price instead of metering by the record.',
      'You want to check the specific page before referencing an issue in outreach.',
      'You want leads in HubSpot, Pipedrive or GoHighLevel without writing glue code.',
    ],
  },
  overlap:
    'Both ultimately read the same kind of public map data, which is why Outscraper users are often exactly who LeadZipp is built for. The difference is where each product stops. Outscraper stops at the records, deliberately, because flexibility at scale is its value. LeadZipp keeps going through scoring, contact finding and output, because for an agency the list is only the start of a pitch. Some teams genuinely need both: bulk extraction for analysis, and a scored shortlist for the outreach in front of them this week.',
  faqs: [
    {
      question: 'Is LeadZipp a scraper like Outscraper?',
      answer:
        'No. LeadZipp finds local businesses and returns a working list inside a product built for prospecting. Outscraper is an extraction platform: it hands you the records and leaves the workflow to you. If your end goal is a dataset, that is exactly what they sell. If your end goal is a pitch, the dataset is the step LeadZipp is trying to save you.',
    },
    {
      question: 'Which one is cheaper?',
      answer:
        `They price differently enough that it depends entirely on volume. Outscraper is pay as you go, priced per record, with a free tier that resets every 30 days, so light extraction can cost very little and heavy extraction scales with usage. LeadZipp publishes monthly subscription rates. Free includes ${PLAN_POLICY.free.liveSearchesPerMonth} new live searches per month, and cached reruns stay free. Check their pricing page for current per record rates rather than trusting a figure written here.`,
    },
    {
      question: 'Can I build what LeadZipp does on top of Outscraper?',
      answer:
        'Much of it, with work. You could extract map records, cross reference websites and review counts, write your own scoring, then run the domains through email tooling. Agencies did exactly that before tools like this existed, and some still prefer the control. The LeadZipp pitch is simply that those steps are the product, already wired together, for a flat monthly price.',
    },
    {
      question: 'Does LeadZipp have an API too?',
      answer:
        'Yes. The Agency plan includes a public API at 500 requests a day, alongside 300 pooled live searches for the workspace. It suits teams automating parts of their prospecting. For bulk raw data across many sources, an extraction platform like Outscraper is still the better shaped tool.',
    },
  ],
  ctaHeading: 'Skip the spreadsheet stage',
}

export const COMPARISONS: ComparisonPage[] = [
  APOLLO,
  HUNTER,
  ZOOMINFO,
  B2BLEADFINDER,
  D7LEADFINDER,
  OUTSCRAPER,
]

const BY_SLUG = new Map(COMPARISONS.map((c) => [c.slug, c]))

export function getAllComparisonSlugs(): string[] {
  return COMPARISONS.map((c) => c.slug)
}

export function getComparison(slug: string): ComparisonPage | null {
  return BY_SLUG.get(slug) ?? null
}

export function getAllComparisonPaths(): string[] {
  return COMPARISONS.map((c) => `/compare/${c.slug}`)
}

export const COMPARE_INDEX_PATH = '/compare'
