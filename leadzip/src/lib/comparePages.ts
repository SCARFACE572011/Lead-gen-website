/**
 * Comparison landing pages for /compare/[slug].
 *
 * ACCURACY RULES for this file, because every company named here is real:
 *
 *   1. Only statements a competitor publicly advertises about itself are
 *      allowed. Positioning lines and feature category names were checked
 *      against each company's documentation linked below.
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

export const COMPARISON_AS_OF = 'December 12, 2026'
export const COMPARISON_DISCLAIMER = `We checked the vendors’ published details on ${COMPARISON_AS_OF}. Features and plans can change.`

export interface ComparisonRow {
  dimension: string
  leadzipp: string
  competitor: string
}

export interface ComparisonPage {
  slug: string
  competitor: string
  competitorShort: string
  sources: { label: string; url: string }[]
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

const freeSearches = `LeadZipp Free includes ${PLAN_POLICY.free.liveSearchesPerMonth} new live searches per month without a credit card.`

const APOLLO: ComparisonPage = {
  slug: 'leadzipp-vs-apollo',
  competitor: 'Apollo.io',
  competitorShort: 'Apollo',
  sources: [
    { label: 'Apollo’s local Google Maps search', url: 'https://knowledge.apollo.io/hc/en-us/articles/44340555852685-Use-Google-Maps-to-Find-Local-Companies-in-Apollo' },
    { label: 'Apollo search filters', url: 'https://knowledge.apollo.io/hc/en-us/articles/4412665755661-Use-Search-Filters-to-Find-Prospects' },
    { label: 'Apollo pricing', url: 'https://www.apollo.io/pricing' },
  ],
  summary: 'Both tools can find local companies. Compare the next steps for a web designer working a single ZIP code.',
  metaTitle: 'LeadZipp vs Apollo.io for Local Web Design Leads',
  metaDescription:
    'Looking for an Apollo alternative for local web design clients? Compare ZIP searches, Google Maps imports, website checks and contact research.',
  ogTitle: 'LeadZipp vs Apollo.io',
  ogSubtitle: 'Finding local web design clients by ZIP code',
  h1: 'LeadZipp vs Apollo.io for local web design leads',
  lede:
    'Say you want to pitch roofers near Doylestown. You need a business in your area, a specific improvement you can demonstrate and someone who can approve it. Which part takes you the longest?',
  verdict:
    'Use LeadZipp to check local websites for a specific issue. Use Apollo to find people by job title and follow up with a sequence. Apollo also offers local Google Maps search on paid plans.',
  competitorPanel: {
    heading: 'Find the person behind the project',
    body:
      'If a roofing company has several branches, the person who manages the website may work at headquarters. Apollo lets you search by job title and distinguish the location of a contact from the location of the company’s headquarters.',
    bullets: [
      'Filter people by title, department or seniority.',
      'Search Google Maps by business type and radius on a paid plan with bulk import permission.',
      'Save local companies as accounts, find contacts and add them to a sequence.',
    ],
  },
  leadzippPanel: {
    heading: 'Find a website you can help improve',
    body:
      'In our December 2026 test, 13 roofing listings matched ZIP 18901. Nine had website links. A five-mile search kept all 13 listings and added eight more links. That gave us a manageable set of sites to inspect.',
    bullets: [
      'Search by trade and area in the Overture Maps Places catalog. Coverage varies by location.',
      'Request a website check and review the page and date for each finding.',
      'Keep listings with no website link in a separate research pile. The company may already have a site.',
    ],
  },
  rows: [
    {
      dimension: 'Local search',
      leadzipp: 'Choose a supported ZIP and trade. Try the exact ZIP first, then widen the radius.',
      competitor: 'Filter by location or use the paid Google Maps integration to find nearby businesses.',
    },
    {
      dimension: 'What to inspect',
      leadzipp: 'Look for a dated finding such as a missing page title. Open the page to confirm it.',
      competitor: 'Review the business website, location and available Google Maps ratings and review counts.',
    },
    {
      dimension: 'Finding a contact',
      leadzipp: 'Look for a listed phone number or use email credits to check a business domain.',
      competitor: 'Search people at a saved company by job title or function.',
    },
    {
      dimension: 'What to budget for',
      leadzipp: freeSearches + ' Website checks and email lookups have separate allowances.',
      competitor: 'Check plan access and credit usage for saving Google Maps results.',
    },
  ],
  chooseCompetitor: {
    heading: 'Choose Apollo if',
    items: [
      'You know the companies and need to find the right marketing manager.',
      'You want to organize follow-ups in a sequence.',
      'Your team already has access to Apollo’s local search and can import the accounts it needs.',
    ],
  },
  chooseLeadzipp: {
    heading: 'Choose LeadZipp if',
    items: [
      'You want to try one trade in one ZIP on a free plan.',
      'A dated website observation helps you decide which business to research.',
      'You want to save a short list and review each site on your phone before writing.',
    ],
  },
  overlap:
    'If you already pay for Apollo, try its map search first. Pick five roofing sites and try to request an estimate on each one without submitting the form. If finding a contact is easy but checking sites takes too long, try the same trade in LeadZipp and compare how many issues you can reproduce in 20 minutes.',
  faqs: [
    {
      question: 'Is LeadZipp an Apollo alternative for freelance web designers?',
      answer:
        'Yes, if your main job is finding nearby businesses and checking their websites. If your project depends on reaching a named director at a chain of stores, Apollo’s contact filters are a better starting point.',
    },
    {
      question: 'Can Apollo find local businesses by ZIP code?',
      answer:
        'Yes. Apollo’s Location filter accepts ZIP codes for contacts or company headquarters. Its separate Google Maps search also accepts a ZIP and lets you adjust the radius. Apollo requires a paid plan and permission to bulk import accounts via CSV for that integration.',
    },
    {
      question: 'What does a verified finding in LeadZipp mean?',
      answer:
        'LeadZipp observed a specific issue on a page it could read, such as a missing mobile viewport tag. Check the page on a phone before suggesting a fix. The finding tells you nothing about the owner’s budget.',
    },
    {
      question: 'Do I need both subscriptions?',
      answer:
        'Start with one list. If a roofer has a public phone number and a clear contact page, you may already have what you need. Compare the cost of a second tool with the time you spend finding the right person at the remaining businesses.',
    },
  ],
  ctaHeading: 'Try one trade in your area',
}

const HUNTER: ComparisonPage = {
  slug: 'leadzipp-vs-hunter-io',
  competitor: 'Hunter.io',
  competitorShort: 'Hunter',
  sources: [
    { label: 'Hunter products', url: 'https://hunter.io/' },
    { label: 'Hunter pricing and credits', url: 'https://hunter.io/pricing' },
  ],
  summary: 'Compare Hunter’s company discovery and email tools with local website research in LeadZipp.',
  metaTitle: 'LeadZipp vs Hunter.io for Local Business Outreach',
  metaDescription:
    'Compare how Hunter and LeadZipp find businesses, look up professional emails and help a designer decide which local sites to review first.',
  ogTitle: 'LeadZipp vs Hunter.io',
  ogSubtitle: 'From a local website to a professional email address',
  h1: 'LeadZipp vs Hunter.io',
  lede:
    'A dentist’s booking link sends you to the wrong office. You have the practice domain and a useful observation. Now you need to find out who handles the website.',
  verdict:
    'Use Hunter for professional email search and verification. Use LeadZipp to find nearby businesses and inspect their websites before you look for a contact.',
  competitorPanel: {
    heading: 'Look up a professional address',
    body:
      'Hunter can help even if you have no list of domains yet. Its Discover tool lets you search for companies. Once you have a name or website, you can look for a contact.',
    bullets: [
      'Find addresses associated with a business using Domain Search.',
      'Look up a specific person with Email Finder.',
      'Check an address in Email Verifier and organize follow-ups with Sequences.',
    ],
  },
  leadzippPanel: {
    heading: 'Pick a local site to review',
    body:
      'Search for dentists in a supported area. Open a practice website and try booking a visit at one location. Stop before submitting any details.',
    bullets: [
      'Review phone numbers and websites where listed.',
      'Request a website check for issues such as a missing page title.',
      'Look up available email addresses by domain and review the confidence level.',
    ],
  },
  rows: [
    {
      dimension: 'Finding companies',
      leadzipp: 'Pick a trade and search a supported city, postal code or radius.',
      competitor: 'Use Discover to filter a database of companies.',
    },
    {
      dimension: 'What gets checked',
      leadzipp: 'A requested website check can flag page issues. Test the booking flow yourself.',
      competitor: 'Email Verifier checks an address for potential delivery issues.',
    },
    {
      dimension: 'Credits',
      leadzipp: `Free includes ${PLAN_POLICY.free.includedEmailCredits} one-time welcome email credits. Search allowances are separate.`,
      competitor: 'Compare the credit allowances for finding and verifying addresses on Hunter’s pricing page.',
    },
  ],
  chooseCompetitor: {
    heading: 'Choose Hunter if',
    items: [
      'You already have the practice domains and need professional addresses.',
      'You have a list of email addresses to verify.',
      'You want to organize an email sequence.',
    ],
  },
  chooseLeadzipp: {
    heading: 'Choose LeadZipp if',
    items: [
      'You want to review dentists near one office or neighborhood.',
      'You need a page and check date to support your research.',
      'You want to keep businesses with a listed phone number even if their website is missing from the directory.',
    ],
  },
  overlap:
    'Both tools can help you look for a business email. Before spending credits, check the practice’s contact page. A shared bookings inbox may be a poor place to send a website proposal.',
  faqs: [
    {
      question: 'Can Hunter find companies if I have no domains?',
      answer:
        'Yes. Hunter Discover supports company research. Domain Search is useful once you have a company name or website.',
    },
    {
      question: 'Can LeadZipp find an email for every listing?',
      answer:
        'No. Domain lookup depends on having a website and finding an address. A confidence label also cannot tell you who approves a website change.',
    },
    {
      question: 'How should I compare costs?',
      answer:
        'Take ten practices you would actually contact. Count how many have a usable contact route, then check the credits you used to find or verify it. LeadZipp’s welcome email credits are a one-time balance.',
    },
  ],
  ctaHeading: 'Find local websites to review',
}

const ZOOMINFO: ComparisonPage = {
  slug: 'leadzipp-vs-zoominfo',
  competitor: 'ZoomInfo',
  competitorShort: 'ZoomInfo',
  sources: [
    { label: 'ZoomInfo products', url: 'https://www.zoominfo.com/' },
    { label: 'ZoomInfo company and contact data', url: 'https://ir.zoominfo.com/' },
    { label: 'ZoomInfo pricing', url: 'https://www.zoominfo.com/pricing' },
  ],
  summary: 'Compare research on a group of corporate buyers with a search for individual local branches.',
  metaTitle: 'LeadZipp vs ZoomInfo for Local Business Prospecting',
  metaDescription:
    'Compare ZoomInfo account research and buying signals with LeadZipp’s local listings and website checks. See which fits a branch or head office project.',
  ogTitle: 'LeadZipp vs ZoomInfo',
  ogSubtitle: 'Research a local branch or its head office',
  h1: 'LeadZipp vs ZoomInfo',
  lede:
    'A clinic may have its own address and phone number while a central team owns the website. A list of ten offices could mean ten individual projects or one conversation at head office.',
  verdict:
    'Use ZoomInfo to research a buying team and its activity. Use LeadZipp to find nearby locations and check the websites listed for them.',
  competitorPanel: {
    heading: 'Research a group of buyers',
    body:
      'ZoomInfo describes tools for finding contacts at target companies and identifying signs of interest. That can help a sales team decide which accounts to investigate.',
    bullets: [
      'Look up companies and contacts.',
      'Review buyer intent data and website visitor activity.',
      'Enrich records in a CRM.',
    ],
  },
  leadzippPanel: {
    heading: 'Review individual locations',
    body:
      'If you design sites for clinics, begin with a city or ZIP and compare the listed websites. Check whether the location pages share a booking system.',
    bullets: [
      'Use a trade and area to search Overture Maps Places listings in supported regions.',
      'Request a check and review any dated findings on the page.',
      'Save relevant locations and compare addresses before contacting a group.',
    ],
  },
  rows: [
    {
      dimension: 'Unit of research',
      leadzipp: 'A local business listing and the website recorded for it, when available.',
      competitor: 'A company and the people involved in a purchase.',
    },
    {
      dimension: 'What to investigate',
      leadzipp: 'A page issue you can inspect or a missing directory link to research.',
      competitor: 'Interest in a topic or activity from a target account.',
    },
    {
      dimension: 'Pricing',
      leadzipp: freeSearches,
      competitor: 'ZoomInfo publishes a starting price for Teams and offers a pricing request form.',
    },
  ],
  chooseCompetitor: {
    heading: 'Choose ZoomInfo if',
    items: [
      'You need to research several people at each company.',
      'Your team uses buying signals to decide which accounts to pursue.',
      'You want to enrich existing CRM records.',
    ],
  },
  chooseLeadzipp: {
    heading: 'Choose LeadZipp if',
    items: [
      'You work a local territory and want to find individual branches.',
      'You want to inspect pages for issues you can demonstrate to an owner.',
      'You want to try a familiar area before buying a plan.',
    ],
  },
  overlap:
    'Both approaches can lead you to the same clinic group. Compare the domains, booking pages and public contact details of several branches before treating each address as a separate prospect.',
  faqs: [
    {
      question: 'Is LeadZipp a ZoomInfo alternative for a small agency?',
      answer:
        'It can be if you want to find businesses in a service area and review their websites. If your work depends on mapping a purchasing team or researching buyer intent, evaluate ZoomInfo against those needs.',
    },
    {
      question: 'Which tool covers more small businesses in my area?',
      answer:
        'We have no matched coverage study. Make a list of ten independent businesses you know, check for each location in both products and record how many have the correct website and contact details.',
    },
    {
      question: 'How do I compare the cost?',
      answer:
        'Include the people who need access and the records you expect to use. Ask ZoomInfo for terms for your team, then check LeadZipp’s search and email allowances for the same workload.',
    },
  ],
  ctaHeading: 'Start with one ZIP code',
}

const B2BLEADFINDER: ComparisonPage = {
  slug: 'leadzipp-vs-b2bleadfinder',
  competitor: 'B2B Lead Finder',
  competitorShort: 'B2B Lead Finder',
  sources: [
    { label: 'B2B Lead Finder features', url: 'https://b2bleadfinder.io/features' },
    { label: 'B2B Lead Finder trial and plans', url: 'https://b2bleadfinder.io/pricing' },
  ],
  summary: 'Compare two ways to investigate a business listing with no website link.',
  metaTitle: 'LeadZipp vs B2B Lead Finder for Web Design Leads',
  metaDescription:
    'See how B2B Lead Finder and LeadZipp help web designers search a neighborhood, investigate missing website links and decide what to check before outreach.',
  ogTitle: 'LeadZipp vs B2B Lead Finder',
  ogSubtitle: 'What a missing website link tells you',
  h1: 'LeadZipp vs B2B Lead Finder',
  lede:
    'A salon has a phone number and no website link in a directory. Its booking page might be one click away on a social profile. Finding that page can change the entire project you propose.',
  verdict:
    'Try B2B Lead Finder for Google Maps research and audit reports. Try LeadZipp for ZIP searches that separate recent website findings from listings needing more research.',
  competitorPanel: {
    heading: 'Review a business profile',
    body:
      'B2B Lead Finder describes a Google Maps scanner for finding businesses by category and location. It flags details such as a missing website or opening hours.',
    bullets: [
      'Search by city, town or neighborhood.',
      'Review a Digital Health Score and shareable audit reports.',
      'Organize prospects in a CRM pipeline.',
    ],
  },
  leadzippPanel: {
    heading: 'Check what the listing leaves out',
    body:
      'LeadZipp uses Overture Maps Places listings in supported areas. A missing website link is a reason to research the business. You can request a page check when there is a site to inspect.',
    bullets: [
      'Pick a trade and choose an exact ZIP or radius.',
      'See which page returned a finding and when it was checked.',
      'Save businesses to revisit after checking their public contact details.',
    ],
  },
  rows: [
    {
      dimension: 'Directory',
      leadzipp: 'Regional Overture Maps Places listings.',
      competitor: 'Google Maps via the Google Places API.',
    },
    {
      dimension: 'Prioritizing leads',
      leadzipp: 'Outreach priority puts recent verified website findings first among loaded results.',
      competitor: 'Review gap signals such as missing website links, phone numbers or hours.',
    },
    {
      dimension: 'Trying it',
      leadzipp: freeSearches,
      competitor: 'B2B Lead Finder advertises a free trial. Check its pricing page for the terms.',
    },
  ],
  chooseCompetitor: {
    heading: 'Choose B2B Lead Finder if',
    items: [
      'You want to research listings from Google Maps.',
      'You need a shareable audit report.',
      'You want to manage prospects in a pipeline alongside proposal drafts.',
    ],
  },
  chooseLeadzipp: {
    heading: 'Choose LeadZipp if',
    items: [
      'You divide territory by ZIP code.',
      'You want a checked page and date to review before writing.',
      'You need a monthly free search allowance for occasional prospecting.',
    ],
  },
  overlap:
    'Try the same neighborhood in both tools. For five businesses with a missing website link, check the public phone number, current address and social profiles. Count how many still need a site after that check.',
  faqs: [
    {
      question: 'Do these tools use the same directory?',
      answer:
        'LeadZipp searches Overture Maps Places in supported areas. B2B Lead Finder describes a scanner using the Google Places API. The same business can have different details in each source.',
    },
    {
      question: 'Does an empty website field mean the business needs a website?',
      answer:
        'No. Look up the business name and phone number, then check for a website link on a current social profile. You may find an existing site or a booking platform that serves the owner well.',
    },
    {
      question: 'Can I generate a new shareable audit in LeadZipp?',
      answer:
        'New shareable audits and full Digital Health Scores are unavailable during the current catalog pilot. You can review individual website findings and their check dates.',
    },
  ],
  ctaHeading: 'Check one neighborhood',
}

const D7LEADFINDER: ComparisonPage = {
  slug: 'leadzipp-vs-d7-lead-finder',
  competitor: 'D7 Lead Finder',
  competitorShort: 'D7 Lead Finder',
  sources: [
    { label: 'D7 Lead Finder search and exports', url: 'https://d7leadfinder.com/' },
    { label: 'D7 Lead Finder plans', url: 'https://d7leadfinder.com/auth/choose-plan/' },
  ],
  summary: 'Compare city and keyword searches with a ZIP-based review of local websites.',
  metaTitle: 'LeadZipp vs D7 Lead Finder for Local Business Lists',
  metaDescription:
    'Compare D7 Lead Finder and LeadZipp by search area, website details, exports and search limits. Try a practical test for building a local prospect list.',
  ogTitle: 'LeadZipp vs D7 Lead Finder',
  ogSubtitle: 'Choosing a local business list you can work through',
  h1: 'LeadZipp vs D7 Lead Finder',
  lede:
    'How many sites can you review on a Friday afternoon? If you have time for ten, compare how quickly you can get to ten different businesses with a website worth opening.',
  verdict:
    'Use D7 for city and keyword searches with exportable business details. Use LeadZipp to work through one ZIP or radius and review specific website findings.',
  competitorPanel: {
    heading: 'Build a city list',
    body:
      'D7 takes a keyword and a city. Its published fields include website links, business email addresses and social profiles where available.',
    bullets: [
      'Review signals such as mobile friendliness or use of WordPress.',
      'Export records in formats including CSV and Excel on eligible plans.',
      'Check daily search limits before planning a batch of cities.',
    ],
  },
  leadzippPanel: {
    heading: 'Work through one territory',
    body:
      'In LeadZipp, start with a supported ZIP. Request checks for listed sites and look at the page and date of each finding. Widen the radius if you need more sites to review.',
    bullets: [
      'Choose a trade and an exact ZIP or radius.',
      'Review recent verified findings ahead of directory clues in Outreach priority.',
      'Save a shortlist and hide saved leads on the next pass.',
    ],
  },
  rows: [
    {
      dimension: 'Search area',
      leadzipp: 'Supported cities and postal codes with distance options.',
      competitor: 'A city and keyword, including your own search term.',
    },
    {
      dimension: 'Website review',
      leadzipp: 'A page check can identify a missing mobile viewport tag. Test the site on a phone to see the effect.',
      competitor: 'D7 advertises mobile friendliness and website technology indicators.',
    },
    {
      dimension: 'Search limits',
      leadzipp: `Free includes ${PLAN_POLICY.free.liveSearchesPerMonth} new live searches per month. Cached reruns and filter changes are free.`,
      competitor: 'D7 lists daily search allowances for its monthly plans.',
    },
  ],
  chooseCompetitor: {
    heading: 'Choose D7 Lead Finder if',
    items: [
      'You work from a custom keyword and city list.',
      'You use website technology and social profile fields in a spreadsheet.',
      'You want to run bulk searches across several markets.',
    ],
  },
  chooseLeadzipp: {
    heading: 'Choose LeadZipp if',
    items: [
      'You want to compare one ZIP with nearby streets.',
      'A specific website finding helps you decide where to spend your research time.',
      'You want to revisit saved prospects when you widen the search.',
    ],
  },
  overlap:
    'Both tools can surface several branches that share a website. Compare the number of distinct sites you can review, then check whether those branches make website decisions independently.',
  faqs: [
    {
      question: 'Which gives me more leads per search?',
      answer:
        'That depends on the trade, coverage and search boundary. Try a city you know in both tools. Count unique businesses inside your territory, then count how many have a useful contact route.',
    },
    {
      question: 'Can I export leads from both tools?',
      answer:
        `Yes. D7 lists CSV and Excel exports and excludes export from basic free use. LeadZipp Free limits CSV exports to the first ${PLAN_POLICY.free.exportRows} rows. Check plan terms before collecting a large list.`,
    },
    {
      question: 'How do daily and monthly limits affect my work?',
      answer:
        'If you research every territory on Monday, check the daily cap as well as the monthly allowance. LeadZipp applies both on paid plans. D7 publishes daily allowances on its plans page.',
    },
  ],
  ctaHeading: 'Try a ZIP you already know',
}

const OUTSCRAPER: ComparisonPage = {
  slug: 'leadzipp-vs-outscraper',
  competitor: 'Outscraper',
  competitorShort: 'Outscraper',
  sources: [
    { label: 'Outscraper Google Maps Scraper', url: 'https://outscraper.com/google-maps-scraper/' },
    { label: 'Outscraper pricing', url: 'https://outscraper.com/pricing/' },
  ],
  summary: 'Compare bulk Google Maps exports with reviewing individual local websites in LeadZipp.',
  metaTitle: 'LeadZipp vs Outscraper for Local Business Data',
  metaDescription:
    'Compare Outscraper Google Maps exports with LeadZipp territory searches, website checks and API access. See how to estimate costs for a local lead list.',
  ogTitle: 'LeadZipp vs Outscraper',
  ogSubtitle: 'From local business records to a list of websites',
  h1: 'LeadZipp vs Outscraper',
  lede:
    'A developer building a directory may need every branch address. A designer looking for redesign work may only need the websites those branches share. That difference changes what counts as a useful record.',
  verdict:
    'Use Outscraper for Google Maps records you plan to process yourself. Use LeadZipp to research businesses in a supported area and review dated website findings.',
  competitorPanel: {
    heading: 'Collect records for your own process',
    body:
      'Outscraper’s Google Maps Scraper lets you extract business details and move them into a spreadsheet or an application.',
    bullets: [
      'Collect available fields such as addresses, phone numbers and website links.',
      'Export CSV, Excel or JSON files.',
      'Use the API for automated work and check per-record pricing.',
    ],
  },
  leadzippPanel: {
    heading: 'Review a local shortlist',
    body:
      'Search Overture Maps Places listings by area and trade. Request a website check, open the page and decide whether the finding is worth a closer look.',
    bullets: [
      'Choose a supported city or postal code.',
      'Research missing website links separately from confirmed page findings.',
      'Save or export prospects and look up available business emails with credits.',
    ],
  },
  rows: [
    {
      dimension: 'Listing source',
      leadzipp: 'Overture Maps Places. Regional coverage varies.',
      competitor: 'Google Maps for the scraper compared here.',
    },
    {
      dimension: 'Output',
      leadzipp: 'A list you can review, save and export as CSV within your plan limits.',
      competitor: 'Business records in a download or via the API.',
    },
    {
      dimension: 'Usage',
      leadzipp: 'New live searches count toward a monthly allowance. Website checks and email lookups have separate limits.',
      competitor: 'Google Maps extraction pricing is based on the number of records. Check pricing for any extra services.',
    },
  ],
  chooseCompetitor: {
    heading: 'Choose Outscraper if',
    items: [
      'Your project needs business records from Google Maps.',
      'You already have a process for grouping branches and checking websites.',
      'You want JSON output or an extraction API.',
    ],
  },
  chooseLeadzipp: {
    heading: 'Choose LeadZipp if',
    items: [
      'You plan to open each website yourself.',
      'You want a page link and a date for each website finding.',
      'You want to save a shortlist and return to the same area later.',
    ],
  },
  overlap:
    'Both can give you a list of business websites. Before scaling up, take one area and count how many distinct sites you get after removing repeat domains. Keep branch addresses if they matter to the service you sell.',
  faqs: [
    {
      question: 'Does LeadZipp use the same source as Outscraper’s Google Maps Scraper?',
      answer:
        'LeadZipp uses the Overture Maps Places catalog in supported areas. Outscraper’s Google Maps Scraper collects records from Google Maps. Results can differ even for the same trade and city.',
    },
    {
      question: 'Which one is cheaper?',
      answer:
        'Estimate how many records you need from Outscraper and include any extra services. For LeadZipp, count new searches, website checks and email lookups. Divide each total cost by the number of businesses you would actually follow up with.',
    },
    {
      question: 'Does LeadZipp offer an API?',
      answer:
        `Yes. The Agency plan includes ${PLAN_POLICY.agency.apiRequestsPerDay} API requests per day and ${PLAN_POLICY.agency.liveSearchesPerMonth} pooled live searches per month. Check the API documentation for supported operations.`,
    },
  ],
  ctaHeading: 'Review your first local list',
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
