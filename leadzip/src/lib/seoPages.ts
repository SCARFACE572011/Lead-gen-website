/**
 * Programmatic SEO data + copy composition for /leads/[slug].
 *
 * Two page families live in this module and share one URL space:
 *
 *   1. Category x US city   ->  /leads/plumbers-in-atlanta   (10 x 12 = 120)
 *   2. International city   ->  /leads/london-uk             (12)
 *
 * Combine a trade-specific customer task with a local search example.
 * Preserve the same slug, search settings and facts in visible copy,
 * metadata and FAQ markup. Keep examples hypothetical and verifiable.
 *
 * Style rule: no em dashes anywhere in this file's copy.
 */

import { PLAN_POLICY } from './planPolicy'
import type { LEAD_CATEGORIES } from '../types/lead'

/* ------------------------------------------------------------------ */
/* Primitives                                                          */
/* ------------------------------------------------------------------ */

export interface Faq {
  question: string
  answer: string
}

export interface Card {
  title: string
  body: string
}

export interface LinkRef {
  href: string
  label: string
  sub: string
}

type Tokens = Record<string, string>

/** Replace {token} placeholders. Unknown tokens are left untouched. */
function fill(input: string, tokens: Tokens): string {
  return input.replace(/\{(\w+)\}/g, (match, key: string) =>
    Object.prototype.hasOwnProperty.call(tokens, key) ? tokens[key] : match
  )
}

function fillCard(card: Card, tokens: Tokens): Card {
  return { title: fill(card.title, tokens), body: fill(card.body, tokens) }
}

function fillFaq(faq: Faq, tokens: Tokens): Faq {
  return { question: fill(faq.question, tokens), answer: fill(faq.answer, tokens) }
}

/** FNV-1a. Deterministic across builds, which SSG requires. */
function hash(seed: string): number {
  let h = 2166136261
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return h >>> 0
}

/** Stable pick from a pool. `tag` decorrelates pools that share a seed. */
function pick<T>(pool: readonly T[], seed: string, tag: string): T {
  return pool[hash(`${seed}::${tag}`) % pool.length]
}

/** Stable rotation: take `count` items starting at a hash-derived offset. */
function rotate<T>(pool: readonly T[], seed: string, tag: string, count: number): T[] {
  const start = hash(`${seed}::${tag}`) % pool.length
  const out: T[] = []
  for (let i = 0; i < Math.min(count, pool.length); i++) {
    out.push(pool[(start + i) % pool.length])
  }
  return out
}

/**
 * Stable subset: choose `count` of `pool` and shuffle them, keyed off the
 * slug. Unlike rotate() this varies both which items appear and the order
 * they appear in, which is what keeps same-category pages in different
 * cities from sharing a block of identical prose.
 */
function sample<T>(pool: readonly T[], seed: string, tag: string, count: number): T[] {
  return pool
    .map((value, i) => ({ value, key: hash(`${seed}::${tag}::${i}`) }))
    .sort((a, b) => a.key - b.key)
    .slice(0, Math.min(count, pool.length))
    .map((entry) => entry.value)
}

/* ------------------------------------------------------------------ */
/* Categories                                                          */
/* ------------------------------------------------------------------ */

export interface CategoryDef {
  slug: string
  /** Exact category used by Find Leads. */
  searchCategory: (typeof LEAD_CATEGORIES)[number]
  /** Title case plural, used in headings. */
  name: string
  /** Lowercase plural, used mid sentence. */
  plural: string
  /** Lowercase singular. */
  singular: string
  /** Title case singular, used in the search recipe card. */
  singularTitle: string
  /** The trade noun, e.g. "plumbing". */
  trade: string
  scenario: string
  gaps: Card[]
  suggestion: string
  faqs: [Faq, Faq]
  /** Blog posts that fit this category best. */
  posts: string[]
}

export const CATEGORIES: CategoryDef[] = [
  {
    slug: 'plumbers',
    searchCategory: 'Plumbers',
    name: 'Plumbers',
    plural: 'plumbers',
    singular: 'plumber',
    singularTitle: 'Plumber',
    trade: 'plumbing',
    scenario: 'Imagine someone in {area1} looking for water heater repair on a Saturday. Open a {city} plumber’s website on your phone. Can you tell whether the shop covers the address and takes weekend calls?',
    gaps: [
      { title: 'Service area', body: 'Look for a list of places or ZIP codes served. Check whether it applies to the repair you selected.' },
      { title: 'After-hours calls', body: 'Compare the hours beside the phone number with the instructions on the emergency service page.' },
      { title: 'Mobile call link', body: 'Compare the number behind the call button with the one printed on the page. Stop before placing a call.' },
      { title: 'Request form', body: 'Check whether someone can describe a repair and give a ZIP code. Leave the form blank.' },
    ],
    suggestion: 'Show where the service page could explain which jobs qualify for a weekend visit. Ask the shop to confirm hours and coverage first.',
    faqs: [
      { question: 'Which {city} plumbers should I call first?', answer: 'Choose a plumber whose website shows an issue you can reproduce. In Outreach priority, start with a recent finding and reopen the checked page. If a listing says Website unlisted, search the business name and address before assuming it needs a site.' },
      { question: 'Does a {city} address mean a plumber serves {area1}?', answer: 'A directory address tells you where the business is listed. Check the plumber’s own service area for {area1} and confirm any limits on the type of job.' },
    ],
    posts: ['plumbing-website-design-checklist', 'find-local-businesses-without-a-website', 'how-to-get-web-design-clients'],
  },
  {
    slug: 'dentists',
    searchCategory: 'Dentists',
    name: 'Dentists',
    plural: 'dentists',
    singular: 'dentist',
    singularTitle: 'Dentist',
    trade: 'dental',
    scenario: 'Imagine a new patient in {area1} looking for a {city} dentist with evening appointments. Follow the booking link and check which office and hours appear before entering any information.',
    gaps: [
      { title: 'New patients', body: 'Check whether someone who has never visited the practice can request a first appointment.' },
      { title: 'Office selection', body: 'Follow a location page into the scheduler and see whether it keeps the same office selected.' },
      { title: 'Opening hours', body: 'Compare the hours on the office page with the contact page. Record any differences as questions.' },
      { title: 'Appointment type', body: 'Look for the practice’s own description of a first visit and compare it with the scheduler options.' },
    ],
    suggestion: 'Sketch a new patient link beside the selected office’s hours. Ask the manager which appointment type and location it should open.',
    faqs: [
      { question: 'How can I compare dental offices in {city}?', answer: 'Open the location pages side by side. Match the street addresses, phone numbers and selected offices in the booking links.' },
      { question: 'How far should I go in a booking form?', answer: 'Stop before entering personal details or reserving time. A link to the starting page and a description of the next screen are enough to discuss the path.' },
    ],
    posts: ['dental-seo-audit-new-patients', 'lead-scoring-explained', 'cold-email-templates-local-business-outreach'],
  },
  {
    slug: 'hair-salons',
    searchCategory: 'Hair & Beauty Salons',
    name: 'Hair Salons',
    plural: 'hair salons',
    singular: 'salon',
    singularTitle: 'Hair Salon',
    trade: 'salon',
    scenario: 'Picture someone in {area1} choosing a {city} salon for a first color appointment. Find an example they like and follow it to the booking menu. Can they tell which service to choose?',
    gaps: [
      { title: 'Service names', body: 'Compare the terms used in the gallery, price list and booking menu for the same service.' },
      { title: 'Consultations', body: 'Look for instructions about whether a first visit requires a consultation and where to book it.' },
      { title: 'Stylist choice', body: 'Check whether a stylist’s profile opens their calendar or a general appointment page.' },
      { title: 'Location details', body: 'If the salon has branches, compare the selected branch with the address on the profile.' },
    ],
    suggestion: 'Mock up a gallery caption that names the service and links to the right appointment type. Confirm the label with the salon.',
    faqs: [
      { question: 'How do I check a salon booking link in {city}?', answer: 'Choose a service from the website and find its matching label in the booking menu. Stop before selecting a time.' },
      { question: 'What if several stylists share an address?', answer: 'Check whether they share a website and booking desk. Keep separate notes for independently managed calendars.' },
    ],
    posts: ['find-local-businesses-without-a-website', 'prospect-local-clients-by-zip-code'],
  },
  {
    slug: 'restaurants',
    searchCategory: 'Restaurants',
    name: 'Restaurants',
    plural: 'restaurants',
    singular: 'restaurant',
    singularTitle: 'Restaurant',
    trade: 'restaurant',
    scenario: 'Suppose a group in {area1} wants Saturday lunch at a {city} restaurant. Open its menu on a phone. Can they check the lunch hours and get back to the reservation link?',
    gaps: [
      { title: 'Menu readability', body: 'Try reading a dish and price on a phone without zooming. Note any clipped or overlapping text.' },
      { title: 'Service times', body: 'Compare lunch times on the menu with the opening hours on the contact page.' },
      { title: 'Reservations', body: 'Check which location and meal appear after you open the booking link. Leave the table unreserved.' },
      { title: 'Pickup location', body: 'See whether the order page identifies the pickup address before a visitor adds food to the cart.' },
    ],
    suggestion: 'Show a phone layout with the menu, serving hours and reservation link together. Ask which menu the team updates.',
    faqs: [
      { question: 'How do I review a {city} restaurant menu?', answer: 'Open the menu from the homepage and again from the location page. Compare the links and ask the restaurant which version is current.' },
      { question: 'What if two branches share one ordering page?', answer: 'Look for a branch selector and pickup address. Record whether the visitor can confirm the location before placing an order.' },
    ],
    posts: ['local-lead-generation-guide', 'cold-email-templates-local-business-outreach'],
  },
  {
    slug: 'roofing-contractors',
    searchCategory: 'Roofing',
    name: 'Roofing Contractors',
    plural: 'roofing contractors',
    singular: 'roofing contractor',
    singularTitle: 'Roofing Contractor',
    trade: 'roofing',
    scenario: 'Imagine a homeowner in {area1} looking for a {city} roofer to repair a small leak. Open a project photo and see whether its caption explains the work and links to an estimate.',
    gaps: [
      { title: 'Repair or replacement', body: 'Check whether someone can find repair options from the main services menu.' },
      { title: 'Project photos', body: 'Try matching a before photo with the finished roof on a narrow screen.' },
      { title: 'Property type', body: 'Look for an explanation of which residential or commercial jobs the contractor accepts.' },
      { title: 'Estimate link', body: 'Check whether the form allows a short description of the roof and the property location. Leave it blank.' },
    ],
    suggestion: 'Sketch a project summary with a description of the job, the material and a link to request similar work. Use placeholders for photos.',
    faqs: [
      { question: 'How should I check a {city} roofing portfolio?', answer: 'Choose one project and see whether its caption explains what changed. Check that a visitor can return to it after opening a detail photo.' },
      { question: 'Can I reuse project photos in a pitch?', answer: 'Ask the roofer for permission before reusing any pictures. A link to the existing gallery can illustrate the observation.' },
    ],
    posts: ['roofing-website-project-pages', 'how-to-get-web-design-clients', 'lead-scoring-explained'],
  },
  {
    slug: 'auto-repair-shops',
    searchCategory: 'Auto Shops',
    name: 'Auto Repair Shops',
    plural: 'auto repair shops',
    singular: 'auto repair shop',
    singularTitle: 'Auto Repair Shop',
    trade: 'auto repair',
    scenario: 'A driver in {area1} wants to drop off a car before work. Check a {city} auto shop’s site for the service, the drop-off address and instructions for arriving before opening.',
    gaps: [
      { title: 'Vehicle fit', body: 'Compare the makes or models listed on the service page with the booking choices.' },
      { title: 'Drop-off instructions', body: 'Check whether early drop-offs are mentioned and which address the customer should use.' },
      { title: 'Appointment request', body: 'Look for wording that explains when the shop will confirm a requested time.' },
      { title: 'Branch number', body: 'Compare the number beside the selected branch with the one on the contact page.' },
    ],
    suggestion: 'Outline a short drop-off section beside the booking link. Ask the shop to confirm the address, hours and instructions.',
    faqs: [
      { question: 'What should I check on a {city} repair shop website?', answer: 'Follow one service into the appointment form. Note whether the customer can specify a vehicle and choose the intended shop.' },
      { question: 'What if the booking link opens a different domain?', answer: 'Check the business name and location on the next screen. A shop may use a separate scheduling provider.' },
    ],
    posts: ['prospect-local-clients-by-zip-code', 'find-local-businesses-without-a-website'],
  },
  {
    slug: 'landscapers',
    searchCategory: 'Landscaping',
    name: 'Landscapers',
    plural: 'landscapers',
    singular: 'landscaper',
    singularTitle: 'Landscaper',
    trade: 'landscaping',
    scenario: 'Imagine a homeowner in {area1} looking for regular lawn care. On a {city} landscaper’s website, try to distinguish recurring maintenance from a one-time garden project.',
    gaps: [
      { title: 'Service schedule', body: 'Look for a description of one-time visits and recurring maintenance options.' },
      { title: 'Coverage by job', body: 'Check whether the site describes separate service areas for maintenance and installation.' },
      { title: 'Project details', body: 'Look for a caption explaining the work shown in a garden photo.' },
      { title: 'Quote request', body: 'See whether the form asks for a location and a type of work. Stop before entering an address.' },
    ],
    suggestion: 'Propose two clear paths from the service menu, one for regular visits and one for project estimates. Confirm that the company accepts both.',
    faqs: [
      { question: 'How can I check whether a {city} landscaper covers {area1}?', answer: 'Read the coverage information for the selected service. A portfolio photo taken in {area1} may reflect a past project.' },
      { question: 'What makes a useful landscaping portfolio note?', answer: 'Link to one project and name the detail a homeowner might ask about, such as whether ongoing maintenance is available.' },
    ],
    posts: ['find-local-businesses-without-a-website', 'how-to-get-web-design-clients'],
  },
  {
    slug: 'hvac-contractors',
    searchCategory: 'HVAC Services',
    name: 'HVAC Contractors',
    plural: 'HVAC contractors',
    singular: 'HVAC contractor',
    singularTitle: 'HVAC Contractor',
    trade: 'HVAC',
    scenario: 'Suppose someone in {area1} wants to schedule routine maintenance with a {city} HVAC contractor. Can they find the tune-up request without going through an emergency repair form?',
    gaps: [
      { title: 'Service selection', body: 'Compare the service menu with the request form. Look for maintenance, repair and replacement options.' },
      { title: 'Equipment types', body: 'See whether the site identifies the equipment the contractor services.' },
      { title: 'After-hours requests', body: 'Check which phone number or instructions appear outside regular hours.' },
      { title: 'Coverage details', body: 'Compare the service area on the maintenance page with the main contact page.' },
    ],
    suggestion: 'Sketch a maintenance request link next to the equipment list. Ask the contractor which form should open and when a customer can expect a reply.',
    faqs: [
      { question: 'What should I check on a {city} HVAC site in the off-season?', answer: 'Follow an existing maintenance offer to its request page. Check the dates and ask whether the offer is still available.' },
      { question: 'Does an emergency number mean all jobs are available after hours?', answer: 'Check the contractor’s published instructions. Ask which requests qualify before proposing a change to the wording.' },
    ],
    posts: ['lead-scoring-explained', 'local-lead-generation-guide'],
  },
  {
    slug: 'chiropractors',
    searchCategory: 'Chiropractors',
    name: 'Chiropractors',
    plural: 'chiropractors',
    singular: 'chiropractor',
    singularTitle: 'Chiropractor',
    trade: 'chiropractic',
    scenario: 'Picture a first-time visitor from {area1} checking directions to a {city} chiropractic office. Follow the appointment link and compare the office address, suite and hours.',
    gaps: [
      { title: 'First visit', body: 'Look for a public page explaining how a new visitor can request an appointment.' },
      { title: 'Location details', body: 'Compare the suite number on the contact page with the office directions.' },
      { title: 'Access information', body: 'Check whether the site gives directions from the street or identifies an entrance.' },
      { title: 'Booking options', body: 'Check whether the site distinguishes first visits from returning appointments without entering patient details.' },
    ],
    suggestion: 'Sketch an office card with the confirmed suite, entrance directions and first-visit link. Ask the practice to check the details.',
    faqs: [
      { question: 'How can I review a {city} chiropractic website without booking?', answer: 'Open the public office page and follow the appointment link. Stop before entering information, opening a private portal or reserving a slot.' },
      { question: 'How do I handle multiple practitioners at one address?', answer: 'Look for shared office pages and scheduling links. Group the practitioners if one practice manages the website.' },
    ],
    posts: ['lead-scoring-explained', 'cold-email-templates-local-business-outreach'],
  },
  {
    slug: 'law-firms',
    searchCategory: 'Law Firms',
    name: 'Law Firms',
    plural: 'law firms',
    singular: 'law firm',
    singularTitle: 'Law Firm',
    trade: 'legal',
    scenario: 'Suppose someone in {area1} wants to ask a {city} law firm about a first consultation. Open a practice area page and check which office and contact route it points to.',
    gaps: [
      { title: 'Practice area links', body: 'Follow a service link from the homepage and check whether it opens the named practice area.' },
      { title: 'Office locations', body: 'Compare the address in the footer with the office page selected by the contact link.' },
      { title: 'Attorney profiles', body: 'See whether the practice area page links to relevant public profiles.' },
      { title: 'Consultation requests', body: 'Look for a public description of the next step. Leave forms blank and avoid sharing case details.' },
    ],
    suggestion: 'Sketch a contact section for one practice area. Ask the firm to verify the office, intake process and wording before making any changes.',
    faqs: [
      { question: 'How should I review a {city} law firm directory entry?', answer: 'Match the office address and firm name to its public site. Check whether the link goes to the office or to a general firm homepage.' },
      { question: 'What belongs in my website review notes?', answer: 'Keep the public page URL and the navigation steps. A specific example of a broken link is enough without any client or case information.' },
    ],
    posts: ['how-to-get-web-design-clients', 'cold-email-templates-local-business-outreach'],
  },
]

/* ------------------------------------------------------------------ */
/* US cities                                                           */
/* ------------------------------------------------------------------ */

export interface UsCityDef {
  slug: string
  name: string
  state: string
  stateCode: string
  framing: string
  areas: string[]
  /** One city-specific FAQ, category tokens available. */
  faq: Faq
}

export const US_CITIES: UsCityDef[] = [
  {
    slug: 'atlanta',
    name: 'Atlanta',
    state: 'Georgia',
    stateCode: 'GA',
    framing: 'For a second pass, search Decatur, GA. Compare addresses with the Atlanta list and keep a single note for any overlapping {cat} listings.',
    areas: ['Buckhead', 'Decatur', 'Marietta', 'Sandy Springs', 'Alpharetta', 'Smyrna', 'East Point'],
    faq: { question: 'Should I include Marietta in an Atlanta search?', answer: 'Run Marietta, GA separately. The Atlanta search starts with a 10 km radius and can miss businesses listed farther away.' },
  },
  {
    slug: 'dallas',
    name: 'Dallas',
    state: 'Texas',
    stateCode: 'TX',
    framing: 'Compare the listed Dallas address with the location the website opens. A company with offices in Dallas and Plano may use the same homepage for both.',
    areas: ['Plano', 'Frisco', 'Irving', 'Richardson', 'Garland', 'McKinney', 'Oak Cliff'],
    faq: { question: 'How can I compare Dallas and Frisco {cats}?', answer: 'Use the same category and radius for Dallas, TX and Frisco, TX. Check for shared domains before counting separate prospects.' },
  },
  {
    slug: 'houston',
    name: 'Houston',
    state: 'Texas',
    stateCode: 'TX',
    framing: 'Search Sugar Land, TX separately if you are comparing it with Houston. Record the exact location page for each result, especially when one site lists several branches.',
    areas: ['Katy', 'Sugar Land', 'The Woodlands', 'Pearland', 'Spring', 'Pasadena', 'Bellaire'],
    faq: { question: 'Will a Houston search include {cats} in Katy?', answer: 'The starting radius is 10 km around the Houston search point. Run a separate search for Katy, TX to check addresses there.' },
  },
  {
    slug: 'phoenix',
    name: 'Phoenix',
    state: 'Arizona',
    stateCode: 'AZ',
    framing: 'Try Mesa, AZ as a separate search. For a business with Phoenix and Mesa pages, check whether each one shows the expected address and phone number.',
    areas: ['Scottsdale', 'Mesa', 'Tempe', 'Chandler', 'Glendale', 'Gilbert', 'Peoria'],
    faq: { question: 'How do I distinguish Phoenix and Tempe branches?', answer: 'Match each record to the branch address on the company website. A shared domain alone cannot tell you which office handles enquiries.' },
  },
  {
    slug: 'chicago',
    name: 'Chicago',
    state: 'Illinois',
    stateCode: 'IL',
    framing: 'Review addresses for Lincoln Park and Logan Square separately. If a listing simply says Chicago, use its street address and ZIP code to check the location.',
    areas: ['Lincoln Park', 'Logan Square', 'Pilsen', 'Evanston', 'Oak Park', 'Naperville', 'Cicero'],
    faq: { question: 'How should I include Evanston in my Chicago list?', answer: 'Search Evanston, IL separately. Keep the original address when combining results so you can distinguish branches from repeat listings.' },
  },
  {
    slug: 'charlotte',
    name: 'Charlotte',
    state: 'North Carolina',
    stateCode: 'NC',
    framing: 'For a closer look at NoDa, match the business address to the location on its website. A Charlotte mailing address alone may leave the neighborhood unclear.',
    areas: ['South End', 'Ballantyne', 'NoDa', 'Matthews', 'Huntersville', 'Concord', 'University City'],
    faq: { question: 'Can I compare Charlotte with Matthews?', answer: 'Run the same category search in Matthews, NC. Cross-check the phone and website before adding a second listing for a business you already saved.' },
  },
  {
    slug: 'tampa',
    name: 'Tampa',
    state: 'Florida',
    stateCode: 'FL',
    framing: 'Keep Tampa and St Petersburg as separate search centers. Check the specific branch on each site before grouping its listings under a shared Tampa Bay name.',
    areas: ['Ybor City', 'Brandon', 'Riverview', 'Wesley Chapel', 'St Petersburg', 'Clearwater', 'Largo'],
    faq: { question: 'How do I research {cats} near Brandon?', answer: 'Search Brandon, FL with the same business category. Review the returned addresses to see which listings overlap your Tampa results.' },
  },
  {
    slug: 'denver',
    name: 'Denver',
    state: 'Colorado',
    stateCode: 'CO',
    framing: 'Compare the street address with the neighborhood label on the site. For example, a business may use RiNo on its homepage and Denver on its contact page.',
    areas: ['RiNo', 'LoDo', 'Aurora', 'Lakewood', 'Littleton', 'Arvada', 'Westminster'],
    faq: { question: 'How should I include Aurora in a Denver shortlist?', answer: 'Search Aurora, CO separately. A 10 km Denver search can miss locations farther east. Check the full address on each listing.' },
  },
  {
    slug: 'seattle',
    name: 'Seattle',
    state: 'Washington',
    stateCode: 'WA',
    framing: 'Look at the address behind a Seattle or Bellevue location link. When a site offers both choices, check whether selecting one changes the phone number or directions.',
    areas: ['Ballard', 'Capitol Hill', 'Bellevue', 'Redmond', 'Kirkland', 'Everett', 'Tacoma'],
    faq: { question: 'Should I search Redmond and Seattle together?', answer: 'Use separate searches for Seattle, WA and Redmond, WA. Compare shared business names and check whether both locations use the same contact desk.' },
  },
  {
    slug: 'las-vegas',
    name: 'Las Vegas',
    state: 'Nevada',
    stateCode: 'NV',
    framing: 'Check the street and any suite number when a result mentions a larger property in Las Vegas. Several independent businesses can share a street address.',
    areas: ['Summerlin', 'Henderson', 'North Las Vegas', 'Spring Valley', 'Paradise', 'Enterprise', 'Boulder City'],
    faq: { question: 'How can I find {cats} in Henderson?', answer: 'Enter Henderson, NV as a separate location. Compare the search with Las Vegas using the same category and radius.' },
  },
  {
    slug: 'nashville',
    name: 'Nashville',
    state: 'Tennessee',
    stateCode: 'TN',
    framing: 'Compare the address and ZIP code on a Germantown listing with the business website. Include Nashville, TN when looking up a neighborhood by name.',
    areas: ['East Nashville', 'Germantown', 'Franklin', 'Brentwood', 'Murfreesboro', 'Hendersonville', 'Bellevue'],
    faq: { question: 'How do I include Franklin in a Nashville prospect list?', answer: 'Run a separate search for Franklin, TN. Match any repeated names to their websites before combining the two lists.' },
  },
  {
    slug: 'columbus',
    name: 'Columbus',
    state: 'Ohio',
    stateCode: 'OH',
    framing: 'Separate Columbus, OH and Dublin, OH when checking listings. A site might show a Columbus-area heading while giving a Dublin street address.',
    areas: ['Short North', 'Dublin', 'Westerville', 'Hilliard', 'Grove City', 'Gahanna', 'Reynoldsburg'],
    faq: { question: 'How do I check a Short North listing?', answer: 'Compare the street address and ZIP code with the business’s own directions. Keep the Columbus address even if the page uses the neighborhood name.' },
  },
]

/* ------------------------------------------------------------------ */
/* International cities                                                */
/* ------------------------------------------------------------------ */

export interface IntlCityDef {
  slug: string
  name: string
  country: string
  countryCode: string
  /** Short country label for headings and breadcrumbs. */
  countryShort: string
  /** What a postal code is called locally. */
  postalTerm: string
  example: string
  areas: string[]
  /** Categories that read naturally for this market. */
  localCategories: string[]
  faq: Faq
}

export const INTL_CITIES: IntlCityDef[] = [
  {
    slug: 'london-uk',
    name: 'London',
    country: 'United Kingdom',
    countryCode: 'GB',
    countryShort: 'UK',
    postalTerm: 'postcode',
    example: 'Imagine a customer choosing between a Camden salon and a Hackney branch. Follow the booking link from each location page and compare the selected branch and postcode.',
    areas: ['Camden', 'Hackney', 'Islington', 'Croydon', 'Richmond', 'Ealing', 'Greenwich'],
    localCategories: ['plumbers', 'builders', 'hair salons', 'restaurants', 'estate agents', 'driving schools'],
    faq: { question: 'Can I search London by postcode?', answer: 'Select United Kingdom and enter a full postcode. Check the centre and radius against the addresses returned. A radius can cross borough boundaries.' },
  },
  {
    slug: 'manchester-uk',
    name: 'Manchester',
    country: 'United Kingdom',
    countryCode: 'GB',
    countryShort: 'UK',
    postalTerm: 'postcode',
    example: 'Try finding a garage in Didsbury that takes early drop-offs. Compare the opening hours with the booking page and look for instructions about where to leave the car.',
    areas: ['Salford', 'Didsbury', 'Chorlton', 'Stockport', 'Altrincham', 'Ancoats', 'Bury'],
    localCategories: ['plumbers', 'electricians', 'barbers', 'restaurants', 'garages', 'letting agents'],
    faq: { question: 'How do I include Stockport garages?', answer: 'Search Stockport, United Kingdom separately. Compare telephone numbers and street addresses with your Manchester results.' },
  },
  {
    slug: 'toronto-canada',
    name: 'Toronto',
    country: 'Canada',
    countryCode: 'CA',
    countryShort: 'Canada',
    postalTerm: 'postal code',
    example: 'Open a dental practice website with North York and Scarborough offices. Check whether each appointment link carries the chosen location into the scheduler. Stop before entering patient information.',
    areas: ['North York', 'Scarborough', 'Etobicoke', 'Mississauga', 'Brampton', 'Markham', 'Vaughan'],
    localCategories: ['plumbers', 'dentists', 'HVAC contractors', 'restaurants', 'auto repair shops', 'law firms'],
    faq: { question: 'Will a Toronto search include every Mississauga office?', answer: 'Use a separate search for Mississauga, Canada. A radius around Toronto can miss offices farther from the centre.' },
  },
  {
    slug: 'sydney-australia',
    name: 'Sydney',
    country: 'Australia',
    countryCode: 'AU',
    countryShort: 'Australia',
    postalTerm: 'postcode',
    example: 'Suppose you are reviewing a café with a Bondi location. Open the takeaway menu on a phone and check which collection address appears before you add anything to an order.',
    areas: ['Parramatta', 'Bondi', 'Chatswood', 'Newtown', 'Manly', 'Liverpool', 'Penrith'],
    localCategories: ['plumbers', 'electricians', 'cafes', 'dentists', 'landscapers', 'auto repair shops'],
    faq: { question: 'How do I compare Parramatta and central Sydney?', answer: 'Use the same category and radius for two searches. Check the suburb and postcode against the website, especially for cafés with multiple locations.' },
  },
  {
    slug: 'berlin-germany',
    name: 'Berlin',
    country: 'Germany',
    countryCode: 'DE',
    countryShort: 'Germany',
    postalTerm: 'postal code',
    example: 'Check a Berlin restaurant that offers German and English menus. Open the Kreuzberg location, switch languages and see whether the same address and reservation link remain visible.',
    areas: ['Mitte', 'Kreuzberg', 'Prenzlauer Berg', 'Charlottenburg', 'Neukölln', 'Friedrichshain', 'Spandau'],
    localCategories: ['restaurants', 'hair salons', 'plumbers', 'dentists', 'auto repair shops', 'fitness studios'],
    faq: { question: 'How do I separate Mitte from Kreuzberg listings?', answer: 'Compare the street and postal code on each record with the restaurant’s own directions. A radius can include businesses on both sides of a district boundary.' },
  },
  {
    slug: 'munich-germany',
    name: 'Munich',
    country: 'Germany',
    countryCode: 'DE',
    countryShort: 'Germany',
    postalTerm: 'postal code',
    example: 'For a salon in Schwabing, compare the service name on its price list with the label in the booking calendar. If the salon lists a second branch, check which address appears.',
    areas: ['Schwabing', 'Maxvorstadt', 'Haidhausen', 'Sendling', 'Bogenhausen', 'Pasing', 'Giesing'],
    localCategories: ['restaurants', 'dentists', 'law firms', 'hair salons', 'auto repair shops', 'physiotherapists'],
    faq: { question: 'Can one Munich salon appear under several names?', answer: 'A stylist and a salon may share an address. Compare the booking pages and business names before combining records.' },
  },
  {
    slug: 'paris-france',
    name: 'Paris',
    country: 'France',
    countryCode: 'FR',
    countryShort: 'France',
    postalTerm: 'postal code',
    example: 'Pick a bakery in Le Marais and follow a collection link. Can a customer see the pickup address, hours and order deadline before entering payment details?',
    areas: ['Le Marais', 'Montmartre', 'Belleville', 'Boulogne-Billancourt', 'Saint-Denis', 'Vincennes', 'Levallois-Perret'],
    localCategories: ['restaurants', 'hair salons', 'bakeries', 'dentists', 'plumbers', 'law firms'],
    faq: { question: 'How can I organise Paris businesses by arrondissement?', answer: 'Use the full address and postal code where available. Check the business website for the collection location if it differs from the shop address.' },
  },
  {
    slug: 'amsterdam-netherlands',
    name: 'Amsterdam',
    country: 'Netherlands',
    countryCode: 'NL',
    countryShort: 'Netherlands',
    postalTerm: 'postal code',
    example: 'Look for a bike shop in De Pijp. Follow a repair link and see whether the customer can find the workshop entrance, opening hours and appointment instructions.',
    areas: ['Jordaan', 'De Pijp', 'Amsterdam-Noord', 'Zuidoost', 'Haarlem', 'Amstelveen', 'Diemen'],
    localCategories: ['restaurants', 'hair salons', 'bike shops', 'dentists', 'plumbers', 'fitness studios'],
    faq: { question: 'Should I group Haarlem shops with Amsterdam results?', answer: 'Search Haarlem separately and keep the city on each record. Confirm whether repairs and sales happen at the same address.' },
  },
  {
    slug: 'madrid-spain',
    name: 'Madrid',
    country: 'Spain',
    countryCode: 'ES',
    countryShort: 'Spain',
    postalTerm: 'postal code',
    example: 'Open the website of a restaurant in Chamberí and follow the lunch menu to its booking page. Check the date, meal and branch before choosing a table.',
    areas: ['Salamanca', 'Chamberí', 'Malasaña', 'Chamartín', 'Vallecas', 'Getafe', 'Alcalá de Henares'],
    localCategories: ['restaurants', 'hair salons', 'dentists', 'plumbers', 'auto repair shops', 'gyms'],
    faq: { question: 'How do I check a Salamanca result belongs to Madrid?', answer: 'Compare the city and postal code on the listing with the restaurant’s contact page. Include Madrid when looking up the district by name.' },
  },
  {
    slug: 'dubai-uae',
    name: 'Dubai',
    country: 'United Arab Emirates',
    countryCode: 'AE',
    countryShort: 'UAE',
    postalTerm: 'area',
    example: 'Choose a salon listing in Business Bay. Check whether the booking screen names the building and branch a visitor would look for when arriving.',
    areas: ['Business Bay', 'Deira', 'Jumeirah', 'Al Quoz', 'Dubai Marina', 'Al Barsha', 'Bur Dubai'],
    localCategories: ['restaurants', 'salons and spas', 'auto repair shops', 'clinics', 'cleaning companies', 'fitness studios'],
    faq: { question: 'How can I distinguish two businesses in the same Dubai building?', answer: 'Check the unit, floor, telephone number and official site. A tower name alone may refer to several different businesses.' },
  },
  {
    slug: 'riyadh-saudi-arabia',
    name: 'Riyadh',
    country: 'Saudi Arabia',
    countryCode: 'SA',
    countryShort: 'Saudi Arabia',
    postalTerm: 'district',
    example: 'Open an Olaya restaurant’s directions on a phone. If the site has Arabic and English versions, check whether both links point to the same branch.',
    areas: ['Olaya', 'Al Malaz', 'Al Nakheel', 'Diplomatic Quarter', 'Al Sahafah', 'Qurtubah', 'Irqah'],
    localCategories: ['restaurants', 'clinics', 'auto repair shops', 'salons and spas', 'contractors', 'retail shops'],
    faq: { question: 'How do I compare Olaya and Al Malaz listings?', answer: 'Keep the district and street details beside each business name. Confirm which branch appears when you open the restaurant’s own order page.' },
  },
  {
    slug: 'mumbai-india',
    name: 'Mumbai',
    country: 'India',
    countryCode: 'IN',
    countryShort: 'India',
    postalTerm: 'PIN code',
    example: 'Suppose a student is comparing courses at Andheri and Bandra centres. Follow a course link from each branch and check whether the timetable identifies the teaching location.',
    areas: ['Andheri', 'Bandra', 'Dadar', 'Powai', 'Lower Parel', 'Thane', 'Navi Mumbai'],
    localCategories: ['restaurants', 'salons', 'clinics', 'coaching centers', 'auto repair shops', 'retail shops'],
    faq: { question: 'Should I add Thane to a Mumbai search?', answer: 'Run a separate search for Thane, India. Check the PIN code and branch address before grouping centres that share a brand.' },
  },
]

/* ------------------------------------------------------------------ */
/* Rotating pools                                                      */
/* ------------------------------------------------------------------ */

const HOOKS: string[] = [
  'Build a prospect list of {cats} in {city}. Open the listed websites and save the businesses where you can see a reason to reach out.',
  'Find {cats} in {city} by area, then check the website and contact details before adding a business to your shortlist.',
  'Start your {city} prospect search with one trade. Review available listings for {cats} and see which websites you want to check.',
  'If you sell websites, local SEO or ads, use a search for {cats} in {city} to build a shortlist for your next outreach session.',
  'Use a neighborhood search to find {cats} in {city}. Check each listing and save the businesses you want to research further.',
  'Build your own prospect list for {cats} in {city} by checking available directory listings within a single area.',
]

const GAP_HEADINGS: string[] = [
  'What to check on {cat} websites in {city}',
  'Website checks for a {city} {cat} prospect list',
  'Where to look for a useful website improvement',
  'Four checks for {cat} websites',
  'How to choose {cats} for your shortlist',
]

const GAP_INTROS: string[] = [
  'Use these prompts to review a shortlist of {cats} in {city}. Confirm each issue on the business’s site before mentioning it in outreach.',
  'Open five {cat} listings in {city}, look for their websites, and write down the specific findings you can verify.',
  'Review the public details for {cats} in {city} to see where your work could help a business.',
  'Work through these checks before contacting a {city} {cat}. Pick one issue you can show the owner.',
]

const BENEFIT_HEADINGS: string[] = [
  'What a {city} {cat} search gives you',
  'What to look for in each {cat} listing',
  'Inside your {city} {cats} list',
  'Directory details and website checks in {city}',
]

const BENEFITS: Card[] = [
  {
    title: 'Local business listings',
    body: 'Find available directory listings for {cats} near {city}. A listing can include a name, address, phone number and website link.',
  },
  {
    title: 'Website links to check',
    body: 'Use the Website unlisted filter to find records without a listed site. Check the business name and address to see whether a standalone website exists.',
  },
  {
    title: 'Dated website findings',
    body: 'Run a website check on a listed URL. A finding includes the page checked and the date, so you can verify the issue before outreach.',
  },
  {
    title: 'Outreach priority',
    body: 'See the reason behind each result’s outreach priority. Start with a recent website finding, then review the listings that need more research.',
  },
  {
    title: 'Available business email',
    body: 'Where eligible, check a listed website for a business email. Review the confidence badge if an address is available.',
  },
  {
    title: 'Map view of the territory',
    body: 'Compare the locations of {cats} near {city}. Check the listed address and confirm where the business operates.',
  },
  {
    title: 'Filters that match how you sell',
    body: 'Narrow by area, business type and website-link status. Review the {cats} in {city} that fit your offer.',
  },
  {
    title: 'Export straight into your pipeline',
    body: 'Save prospects from your {city} search. Export options and limits depend on your plan.',
  },
]

const CTA_HEADINGS: string[] = [
  'Start your {city} prospect list',
  'Find {cats} to research in {city}',
  'Review local {cat} listings in {city}',
]

/* ------------------------------------------------------------------ */
/* Composed page types                                                 */
/* ------------------------------------------------------------------ */

export interface SearchRecipeRow {
  label: string
  value: string
}

export interface PageSection {
  eyebrow?: string
  heading: string
  body?: string
  cards?: Card[]
  bullets?: string[]
}

export interface LocationPage {
  kind: 'us' | 'intl'
  lastModified?: string
  slug: string
  path: string
  /** Grouping label used by the /leads index. */
  groupKey: string
  groupLabel: string
  /** Short label used in sibling link lists. */
  linkLabel: string
  linkSub: string
  metaTitle: string
  metaDescription: string
  ogTitle: string
  ogSubtitle: string
  breadcrumbName: string
  eyebrow: string
  h1: string
  lede: string
  freeSearch: {
    location: string
    country: string
    category?: (typeof LEAD_CATEGORIES)[number]
    radiusKm: number
    label: string
  }
  recipe: SearchRecipeRow[]
  context: string[]
  areas: string[]
  areasLabel: string
  gaps: PageSection
  benefits: PageSection
  variant: PageSection
  faqs: Faq[]
  ctaHeading: string
  ctaBody: string
  relatedPosts: string[]
  siblingsPrimary: { heading: string; links: LinkRef[] }
  siblingsSecondary: { heading: string; links: LinkRef[] }
}

const PREFILLED_RADIUS_KM = 10

const ATLANTA_PLUMBERS_SEARCH = {
  location: 'Atlanta, GA',
  country: 'US',
  category: 'Plumbers',
  radiusKm: PREFILLED_RADIUS_KM,
  label: 'Find Atlanta plumbers free',
} satisfies LocationPage['freeSearch']

const ATLANTA_PLUMBERS_PAGE = {
  freeSearch: ATLANTA_PLUMBERS_SEARCH,
  lastModified: '2026-12-12',
  metaTitle: 'Review Websites for Atlanta Plumbers',
  metaDescription: 'Find plumbers in Atlanta, GA and review their websites on a phone. Check service areas, contact options and page titles before pitching a design project.',
  ogTitle: 'Atlanta plumbers for web designers',
  ogSubtitle: 'Check how a homeowner would find a service and call the shop',
  h1: 'Find Atlanta plumbers and review their websites',
  lede: 'Designing websites for plumbers in Atlanta? Look up local shops, open their listed sites and save the ones where you can suggest a specific fix.',
  recipe: [
    { label: 'Area', value: ATLANTA_PLUMBERS_SEARCH.location },
    { label: 'Business type', value: ATLANTA_PLUMBERS_SEARCH.category },
    { label: 'Radius', value: `${ATLANTA_PLUMBERS_SEARCH.radiusKm} km` },
  ],
  context: [
    'Imagine a homeowner in Midtown who wants a kitchen faucet installed on a Saturday. Open an Atlanta plumber’s site on your phone and look for the answer to two questions. Does the shop serve Midtown? Can you request a Saturday appointment?',
    'If the office lists weekday phone hours but says nothing about appointment times, ask the owner how scheduling works. A short sentence beside the call button might be all the page needs.',
  ],
  areas: [],
  gaps: {
    heading: 'What to look for in a plumbing website',
    cards: [
      { title: 'Service area', body: 'Look for the neighborhoods or cities the plumber serves. A clear service-area page helps customers decide whether to call.' },
      { title: 'Contact on mobile', body: 'Open the site on a phone. Check how easy it is to call the business or request service from the page.' },
      { title: 'The page title', body: 'Check whether the homepage tells customers which business they found. LeadZipp can flag a missing title on a checked page.' },
    ],
  },
  benefits: {
    heading: 'From Atlanta search to shortlist',
    cards: [
      { title: 'Open a business listing', body: 'See its name, category, and available address, phone number, and website link.' },
      { title: 'Check a listed website', body: 'Run a website check to look for a missing page title, missing mobile viewport tag, or a page served over HTTP. Findings show the page and date checked.' },
      { title: 'Save businesses for follow-up', body: 'Keep the listings you want to research together in your account.' },
    ],
  },
  variant: {
    heading: 'When a website link is unlisted',
    body: 'The directory record has no standalone website link. Check the business name and address before assuming the business needs a site.',
  },
  faqs: [
    { question: 'How do I find plumbing businesses in Atlanta?', answer: 'Choose Find Atlanta plumbers free. After signup, Find Leads opens with Atlanta, GA and Plumbers selected and runs the search.' },
    { question: 'Where do the listings come from?', answer: 'Listings come from Overture Maps Places. Local coverage and available details vary, so confirm contact details before using them.' },
    { question: 'Can I run the search without a credit card?', answer: 'Yes. Create a free LeadZipp account to run the search and save businesses. No credit card is required.' },
  ],
  ctaHeading: 'Start your Atlanta plumber search',
  ctaBody: 'Create a free account and open the search with Atlanta and Plumbers already selected.',
} satisfies Partial<LocationPage>

type AgencyPage = Pick<LocationPage,
  'metaTitle' | 'metaDescription' | 'ogTitle' | 'ogSubtitle' | 'h1' | 'lede' | 'context' | 'ctaHeading'
> & Partial<Pick<LocationPage, 'lastModified' | 'gaps' | 'benefits' | 'variant' | 'faqs'>>

const AGENCY_FOCUSED_PAGES: Partial<Record<string, AgencyPage>> = {
  'auto-repair-shops-in-atlanta': {
    metaTitle: 'Atlanta Auto Repair Leads for Web Designers',
    metaDescription: 'Find Atlanta auto repair shops and review a booking page on your phone. Check which location accepts after-hours drop-offs before you suggest a change.',
    ogTitle: 'Atlanta repair shops for a web design shortlist',
    ogSubtitle: 'Can a driver leave the car the night before an appointment?',
    h1: 'Find Atlanta auto repair shops for a website review',
    lede: 'Pick an Atlanta shop with a listed website. Imagine you have an 8 am appointment in Buckhead. Can you tell whether you can leave the car the night before?',
    context: [
      'Open the service page on your phone. Follow the booking link as far as the location choice. Compare the street address with the one beside the drop-off policy. Stop before entering any details or requesting a time.',
      'An example note for a designer’s shortlist might read “The Buckhead page offers an 8 am appointment. The overnight instructions name a Decatur address. Does the same policy apply in Buckhead?” Keep both page links so the shop can check.',
    ],
    gaps: {
      heading: 'Three questions for one Atlanta booking page',
      cards: [
        { title: 'Which shop?', body: 'Check whether the location stays selected when you move from the shop website to a separate scheduler.' },
        { title: 'Which evening?', body: 'Look for a distinction between leaving a car before an appointment and collecting it after a repair. A late pickup option answers only the second question.' },
        { title: 'What needs approval?', body: 'Can a customer tell whether to call first, schedule a service or wait for confirmation? A clear policy against overnight drop-offs answers the question too.' },
      ],
    },
    variant: {
      heading: 'When to keep a shop on your shortlist',
      body: 'If the answer is already easy to find, move on. If the instructions are unclear, save the business and note the question. Confirm the policy with the shop before suggesting a link beside its booking button.',
    },
    faqs: [
      { question: 'How do I start an Atlanta auto shop search?', answer: 'Choose Find prospects free and create a free account. The search starts with Atlanta, GA, Auto Shops and a 10 km radius. Open a listed website to check the booking steps yourself.' },
      { question: 'What if a Decatur shop appears in both searches?', answer: 'Compare the street address and phone number before counting it twice. Two locations may share a website and still have different drop-off policies.' },
      { question: 'Can LeadZipp confirm an overnight drop-off policy?', answer: 'No. Listing details vary. A missing website link or an unanswered booking question does not establish what a shop offers. Verify the policy directly with the business.' },
    ],
    ctaHeading: 'Choose an Atlanta shop to review',
  },
  'dentists-in-phoenix': {
    lastModified: '2026-12-12',
    metaTitle: 'Find Dental SEO Prospects in Phoenix, AZ',
    metaDescription: 'Research Phoenix dental practices for local SEO work. Compare office listings, location pages and booking links to find an issue a practice manager can verify.',
    ogTitle: 'Dental SEO prospects in Phoenix',
    ogSubtitle: 'Trace a new patient’s path from an office listing to a booking page',
    h1: 'Find Phoenix dental practices for your SEO shortlist',
    lede: 'Search for dentists in Phoenix, open a practice website and check whether a new patient can book at the office they chose.',
    context: [
      'Suppose a practice has offices in Phoenix and Tempe. You start on the Phoenix page, tap “Request an appointment” and land on a form with Tempe selected. Can you change the office before entering any details?',
      'Repeat the check from the Tempe page. If the same form opens from both pages, save the two links and note what each button does. Stop before entering patient information or sending a request.',
    ],
    gaps: {
      heading: 'Check the journey to one Phoenix office',
      cards: [
        { title: 'Office details', body: 'Compare the public listing with the location page. Flag any differences in the office name, street address or phone number for the manager to confirm.' },
        { title: 'New patient options', body: 'Look for a way to request a first visit. If a button opens a portal login, check whether a new visitor can continue without an account.' },
        { title: 'Appointment location', body: 'Look for the selected office on the booking screen. Can someone tell where the appointment would take place?' },
      ],
    },
    benefits: {
      heading: 'Build a list of practices to review',
      cards: [
        { title: 'Start in Phoenix', body: 'Use the Dentists category and check the available addresses. Run a separate search for Tempe if you want to compare offices there.' },
        { title: 'Compare website links', body: 'Two offices can share a domain. Look for their individual location pages before treating them as separate prospects.' },
        { title: 'Save a finding', body: 'Save the practice and note the starting page, the button you tapped and where it took you.' },
      ],
    },
    variant: {
      heading: 'Offer the practice manager a two-office review',
      body: 'Show both booking paths side by side. Ask which office should appear for each link and who manages the scheduler. Offer to document the correct destinations and check them again after the practice approves the changes.',
    },
    faqs: [
      { question: 'Does a shared booking page mean something is wrong?', answer: 'A shared scheduler can work well when patients can choose their office. Check the location options before raising a concern.' },
      { question: 'Can a public listing tell me how much traffic a dentist gets?', answer: 'No. Record what you can see on the listing and website. Ask the practice for its own reporting if it wants to measure search traffic or appointment requests.' },
      { question: 'Where do the Phoenix listings come from?', answer: 'The search uses available business directory records. Coverage varies. Confirm current office details on the practice website before outreach.' },
    ],
    ctaHeading: 'Start a Phoenix dental SEO shortlist',
  },
  'roofing-contractors-in-seattle': {
    lastModified: '2026-12-12',
    metaTitle: 'Find Roofing Website Design Prospects in Seattle',
    metaDescription: 'Search Seattle roofing contractors and review project galleries on a phone. Check photos, captions and estimate links before proposing a website design project.',
    ogTitle: 'Seattle roofing prospects for web designers',
    ogSubtitle: 'Review a roofing gallery from the homeowner’s point of view',
    h1: 'Find Seattle roofers for your next web design project',
    lede: 'Start with a Seattle roofing contractor’s project gallery. Can a homeowner find a house like theirs and ask about similar work?',
    context: [
      'Imagine a homeowner in Ballard comparing two roof colors for a brick house. A close-up shows the texture of the shingles. A photo from across the street shows how the color looks against brick.',
      'Open a local roofer’s gallery on your phone. Pick one project and see whether you can connect the close-up to the finished house. If you lose track as you swipe, note exactly where that happens.',
    ],
    gaps: {
      heading: 'Follow one job through the gallery',
      cards: [
        { title: 'Project grouping', body: 'Can you tell which photos belong together? Try opening one image and returning to the same project on a small screen.' },
        { title: 'Useful captions', body: 'Look for a short description of the job and the material. Ask the roofer to confirm product and color names before adding them.' },
        { title: 'Estimate requests', body: 'Follow the estimate link without submitting it. Check whether a visitor can reference the project they liked.' },
      ],
    },
    benefits: {
      heading: 'Choose a Seattle roofing website to study',
      cards: [
        { title: 'Look up contractors', body: 'Start with Roofing in Seattle. Check the contractor’s own site for the kinds of properties and work it handles.' },
        { title: 'Find a gallery', body: 'Open a listed website and look for project pages. A page called “Our work” is worth checking, too.' },
        { title: 'Keep a shortlist', body: 'Save contractors whose sites fit your design services. Record the gallery link and one change you can illustrate.' },
      ],
    },
    variant: {
      heading: 'Sketch one project page',
      body: 'Ask the contractor for three photos cleared for publication and a short description of the job. Pair a street view with two details, then give the project a name a homeowner can mention when requesting an estimate.',
    },
    faqs: [
      { question: 'Should I include Bellevue in a Seattle roofing search?', answer: 'Run a separate Bellevue search if you want to compare the two areas. Check for duplicate businesses and verify where each contractor works.' },
      { question: 'Can I use a roofer’s gallery images in my pitch?', answer: 'Use a link to the gallery to discuss your observation. Ask for permission before reusing the photos, or sketch the layout with placeholders.' },
      { question: 'What if the listing has no website link?', answer: 'Look up the business by name and city. A missing directory link alone cannot tell you whether the roofer has a website.' },
    ],
    ctaHeading: 'Find Seattle roofing websites to review',
  },
  'plumbers-in-dallas': {
    lastModified: '2026-12-12',
    metaTitle: 'Find Plumbing Website Design Prospects in Dallas',
    metaDescription: 'Research Dallas plumbers for web design outreach. Check whether a service page explains which jobs the shop takes, where it works and how to request a visit.',
    ogTitle: 'Dallas plumbing prospects for designers',
    ogSubtitle: 'Check whether a customer can book the right kind of job',
    h1: 'Find Dallas plumbing businesses for web design outreach',
    lede: 'Search Dallas plumbers and check one service page at a time. Save the shops where you can show the owner a question a customer still has to ask.',
    context: [
      'Picture a homeowner in Oak Cliff who bought a faucet and wants someone to install it. A page headed “Kitchen remodeling” might show beautiful finished rooms. Does the shop also take a single installation?',
      'Try the same question with a customer in Plano. A company might travel farther for a remodel than for one fixture. Check whether the website explains which areas each service covers.',
    ],
    gaps: {
      heading: 'Read the service page like a customer',
      cards: [
        { title: 'Job size', body: 'Look for a way to distinguish a small replacement from a full remodel. Write down the menu label you tried first.' },
        { title: 'Customer-supplied fixtures', body: 'Check whether the shop explains its policy. If the answer depends on the model, ask what information the office needs.' },
        { title: 'Request details', body: 'Open the contact form and see whether there’s room to describe the job and give a ZIP code. Stop before submitting.' },
      ],
    },
    benefits: {
      heading: 'Build a Dallas plumbing shortlist',
      cards: [
        { title: 'Search the area', body: 'Start with the Dallas search. Use a separate search for Plano if you want to compare businesses in both places.' },
        { title: 'Review a listed site', body: 'Open a plumber’s website on a phone. Save the exact service page link so the owner can follow your example.' },
        { title: 'Keep a useful note', body: 'Save the business and record one specific question for the person who handles bookings.' },
      ],
    },
    variant: {
      heading: 'Offer a single service page revision',
      body: 'Ask the owner which fixture jobs the shop accepts and where. Draft a heading in the words callers use and put the confirmed service area beside the request button. Show the owner how it reads on a phone.',
    },
    faqs: [
      { question: 'Does an address in Dallas tell me where a plumber works?', answer: 'A listing gives a business location when available. Check the shop’s own service area and ask whether it changes with the type of job.' },
      { question: 'What should I do if the same plumber appears in two searches?', answer: 'Compare the phone number, website and branch addresses. If the same team handles both areas, keep one outreach note with both locations.' },
      { question: 'Does every Dallas plumber in the results need a new website?', answer: 'No. These are directory listings. Open the site and verify a specific issue before deciding whether to approach the business.' },
    ],
    ctaHeading: 'Start your Dallas plumber search',
  },
  'roofing-contractors-in-nashville': {
    metaTitle: 'Nashville Roofing Prospects for Web Design Agencies',
    metaDescription: 'Find Nashville roofing businesses to research for web design or SEO outreach. Check listed websites and save a shortlist with a free account.',
    ogTitle: 'Nashville roofing prospects for agencies',
    ogSubtitle: 'Find roofing businesses and check their listed websites before outreach',
    h1: 'Find Nashville roofing prospects for your agency',
    lede: 'Build a shortlist of Nashville roofing businesses for website or SEO outreach. Review the available listings and check their sites for a reason to contact them.',
    context: [
      'Start with Roofing in Nashville, TN. For each listed website, check whether a homeowner can see the service area, find roof-repair details, and request an estimate from a phone.',
      'Save the businesses that fit your services. Use one confirmed finding, such as an unclear estimate request or a missing page title, to start the conversation.',
    ],
    ctaHeading: 'Build your Nashville roofing shortlist',
  },
  'plumbers-in-houston': {
    metaTitle: 'Houston Plumbing Prospects for Web Design and SEO Agencies',
    metaDescription: 'Find Houston plumbing prospects for web design or local SEO. Review listed sites, check for specific issues, and save businesses to contact.',
    ogTitle: 'Houston plumbing prospects for agencies',
    ogSubtitle: 'Search Houston plumbing listings and build a prospect shortlist',
    h1: 'Find Houston plumbing prospects for your agency',
    lede: 'Use a Houston plumber search to find potential web design and SEO clients. Check the websites and save the businesses where you can explain a specific improvement.',
    context: [
      'Imagine a homeowner in Katy whose water heater stops working on Saturday. Open a Houston plumber’s water heater repair page on a phone. Does the shop cover Katy on weekends? Can the homeowner tell which number to call?',
      'Suppose the page says “24-hour service” but the contact page only lists weekday hours. Save both links and the date. Ask whether the office takes weekend repair calls in Katy. If it does, suggest adding the weekend number and coverage beside the repair button.',
    ],
    ctaHeading: 'Build your Houston plumbing shortlist',
  },
  'plumbers-in-columbus': {
    metaTitle: 'Columbus Plumbing Prospects for Web Design Agencies',
    metaDescription: 'Find plumbing businesses around Columbus, OH for agency outreach. Check listed websites for specific issues and save prospects with a free account.',
    ogTitle: 'Columbus plumbing prospects for agencies',
    ogSubtitle: 'Find local plumbing businesses and verify a website issue before outreach',
    h1: 'Find Columbus plumbing prospects for your agency',
    lede: 'Build a list of Columbus plumbing businesses to research for web design and local SEO. Save the prospects with a clear fit for the work you sell.',
    context: [
      'Start in Columbus, OH with Plumbers selected. Review the listed websites for a working mobile call link and a service area a customer can check before getting in touch.',
      'Record what you saw on the exact page. A dated finding or a specific manual check gives the owner a clear starting point for the conversation.',
    ],
    ctaHeading: 'Build your Columbus plumbing shortlist',
  },
}

/* ------------------------------------------------------------------ */
/* Slug helpers                                                        */
/* ------------------------------------------------------------------ */

export function categoryCitySlug(category: CategoryDef, city: UsCityDef): string {
  return `${category.slug}-in-${city.slug}`
}

/* ------------------------------------------------------------------ */
/* Composition: category x US city                                     */
/* ------------------------------------------------------------------ */

function usTokens(category: CategoryDef, city: UsCityDef): Tokens {
  return {
    cat: category.singular,
    Cat: category.singularTitle,
    cats: category.plural,
    Cats: category.name,
    trade: category.trade,
    city: city.name,
    state: city.state,
    sc: city.stateCode,
    radius: String(PREFILLED_RADIUS_KM),
    area1: city.areas[0],
    area2: city.areas[1],
  }
}

const US_META_TITLES: string[] = [
  'Find {Cat} Leads in {city}, {sc}',
  '{city}, {sc} {Cat} Prospects for Agencies',
  'Review {Cat} Websites in {city}, {sc}',
]

const US_H1S: string[] = [
  'Find {cats} in {city} for agency outreach',
  'Build a shortlist of {cats} in {city}',
  'Find {city} {cats} and review their websites',
]

function buildUsPage(category: CategoryDef, city: UsCityDef): LocationPage {
  const slug = categoryCitySlug(category, city)
  const t = usTokens(category, city)
  const seed = slug

  const hook = fill(pick(HOOKS, seed, 'hook'), t)
  const benefits = sample(BENEFITS, seed, 'benefits', 6).map((c) => fillCard(c, t))
  const variant: PageSection = {
    eyebrow: 'A first proposal',
    heading: fill('One change to discuss with a {city} {cat}', t),
    body: category.suggestion,
    bullets: [
      'Save the business and record the page link, date and device you used.',
      'Describe what you tried and what appeared on screen. Check the same steps again before reaching out.',
      'Ask who manages the page and what the business wants visitors to do next.',
    ],
  }

  const productFaqs: Faq[] = [
    {
      question: fill('Where does the {city} {cat} data come from?', t),
      answer: fill(
        'Results are drawn from available directory listings for {cats} in {city}. Coverage and contact details vary by listing. Confirm the details before outreach.',
        t
      ),
    },
    {
      question: fill('Can I export the {city} {cat} list?', t),
      answer: fill(
        'Yes. Export your {city} shortlist as a CSV. Export limits and additional PDF or CRM options depend on your plan.',
        t
      ),
    },
    {
      question: fill('Do I need to pay to search {cats} in {city}?', t),
      answer: fill(
        `No. A free account includes ${PLAN_POLICY.free.liveSearchesPerMonth} new live searches per month and requires no credit card. Open the {city} search and save the {cats} you want to research.`,
        t
      ),
    },
    {
      question: fill('How often does the {city} list change?', t),
      answer: fill(
        'The {city} list can change as directory records are updated. Cached reruns stay free, and you can check the listing and website again before contacting the business.',
        t
      ),
    },
  ]

  const faqs: Faq[] = [
    fillFaq(category.faqs[0], t),
    fillFaq(city.faq, t),
    fillFaq(category.faqs[1], t),
    pick(productFaqs, seed, 'productfaq'),
  ]

  // Internal links: same category in other cities, other categories in this city.
  const otherCities = US_CITIES.filter((c) => c.slug !== city.slug)
  const cityStart = hash(`${seed}::sibcities`) % otherCities.length
  const siblingCities = Array.from({ length: 3 }, (_, i) => otherCities[(cityStart + i) % otherCities.length])

  const otherCats = CATEGORIES.filter((c) => c.slug !== category.slug)
  const catStart = hash(`${seed}::sibcats`) % otherCats.length
  const siblingCats = Array.from({ length: 3 }, (_, i) => otherCats[(catStart + i) % otherCats.length])

  const generalPosts = ['local-lead-generation-guide', 'prospect-local-clients-by-zip-code', 'lead-scoring-explained']
  const extraPost = pick(generalPosts, seed, 'post')
  const relatedPosts = Array.from(new Set([...category.posts, extraPost])).slice(0, 3)

  return {
    kind: 'us',
    lastModified: '2026-12-12',
    slug,
    path: `/leads/${slug}`,
    groupKey: city.slug,
    groupLabel: `${city.name}, ${city.stateCode}`,
    linkLabel: `${category.name} in ${city.name}`,
    linkSub: `${city.name}, ${city.stateCode}`,
    metaTitle: fill(pick(US_META_TITLES, seed, 'metatitle'), t),
    metaDescription: fill(
      pick(
        [
          'Find {cats} in {city}, {sc} for agency outreach. Review available listings, check websites and save a shortlist.',
          'Build a prospect list of {cats} in {city}, {sc}. Review available websites and contact details before reaching out.',
          'Search for {cats} in {city}, {sc} and save the businesses that fit your offer. Start free with no credit card.',
        ],
        seed,
        'metadesc'
      ),
      t
    ),
    ogTitle: fill('{Cats} in {city}, {sc}', t),
    ogSubtitle: fill('Find {cat} prospects and check their listed websites', t),
    breadcrumbName: fill('{Cats} in {city}', t),
    eyebrow: fill('{city}, {state}', t),
    h1: fill(pick(US_H1S, seed, 'h1'), t),
    lede: hook,
    freeSearch: {
      location: `${city.name}, ${city.stateCode}`,
      country: 'US',
      category: category.searchCategory,
      radiusKm: PREFILLED_RADIUS_KM,
      label: 'Find prospects free',
    },
    recipe: [
      { label: 'Category', value: category.searchCategory },
      { label: 'Location', value: `${city.name}, ${city.stateCode}` },
      { label: 'Radius', value: `${PREFILLED_RADIUS_KM} km` },
    ],
    context: [fill(category.scenario, t), fill(city.framing, t)],
    areas: city.areas,
    areasLabel: fill('Areas worth searching separately around {city}', t),
    gaps: {
      eyebrow: 'Website review',
      heading: fill(pick(GAP_HEADINGS, seed, 'gaphead'), t),
      body: fill(pick(GAP_INTROS, seed, 'gapintro'), t),
      cards: sample(category.gaps, seed, 'gaps', 4).map((c) => fillCard(c, t)),
    },
    benefits: {
      eyebrow: 'What you get',
      heading: fill(pick(BENEFIT_HEADINGS, seed, 'benefithead'), t),
      cards: benefits,
    },
    variant,
    faqs,
    ctaHeading: fill(pick(CTA_HEADINGS, seed, 'ctahead'), t),
    ctaBody: fill('Create a free account and run the {city} search with {cats} already selected. No credit card required.', t),
    relatedPosts,
    siblingsPrimary: {
      heading: fill('{Cats} in other metros', t),
      links: siblingCities.map((c) => ({
        href: `/leads/${categoryCitySlug(category, c)}`,
        label: `${category.name} in ${c.name}`,
        sub: `${c.name}, ${c.stateCode}`,
      })),
    },
    siblingsSecondary: {
      heading: fill('Other categories in {city}', t),
      links: siblingCats.map((c) => ({
        href: `/leads/${categoryCitySlug(c, city)}`,
        label: `${c.name} in ${city.name}`,
        sub: `${city.name}, ${city.stateCode}`,
      })),
    },
    ...AGENCY_FOCUSED_PAGES[slug],
  }
}

/* ------------------------------------------------------------------ */
/* Composition: international city                                     */
/* ------------------------------------------------------------------ */

const INTL_BENEFITS: Card[] = [
  {
    title: 'Local listings',
    body: 'Find available directory listings in {city}. A listing can include a business name, address, phone number and website link.',
  },
  {
    title: 'City, country and radius',
    body: 'This search starts at {radius} km around {city}, {country}. Adjust the radius to compare the addresses in a smaller area.',
  },
  {
    title: 'Website links to check',
    body: 'Look for listings without a website link, then check whether the business has a standalone site. Coverage and available details vary across {city}.',
  },
  {
    title: 'Dated website findings',
    body: 'Run a website check on a listed URL to look for a missing page title, missing mobile viewport tag or a page served over HTTP. Review the checked page and date before outreach.',
  },
  {
    title: 'Outreach priority',
    body: 'Start with recent website findings and then review the listings that need more research. Check the page and date attached to a finding before using it.',
  },
  {
    title: 'Available business email',
    body: 'Where eligible, check a listed website for a business email. Review the confidence badge if an address is available.',
  },
  {
    title: 'Map view for territory planning',
    body: 'Compare the map with the listed addresses in {city} and check which branches share a website.',
  },
  {
    title: 'Export to CSV, PDF or CRM',
    body: 'Save prospects from your {city} search. CSV, PDF and CRM options depend on your plan.',
  },
]

const INTL_HOOKS: string[] = [
  'Start with {city}, {country}, and choose a business type. Review the available directory listings and save prospects for outreach.',
  'Find local business listings near {city}, {country}. Coverage and contact details vary by area and listing.',
  'Build a prospect list around {city}. Look at the available website links and check each website before reaching out.',
  'Choose a business type in {city} and follow a customer task on a listed website. Save a specific example to discuss with the business.',
]

function intlTokens(city: IntlCityDef): Tokens {
  return {
    city: city.name,
    country: city.country,
    countryShort: city.countryShort,
    postal: city.postalTerm,
    radius: String(PREFILLED_RADIUS_KM),
    area1: city.areas[0],
    area2: city.areas[1],
  }
}

function buildIntlPage(city: IntlCityDef): LocationPage {
  const seed = city.slug
  const t = intlTokens(city)

  const benefits = sample(INTL_BENEFITS, seed, 'benefits', 6).map((c) => fillCard(c, t))
  const catList = city.localCategories

  const productFaq: Faq = pick(
    [
      {
        question: fill('Do I need a paid plan to search {city}?', t),
        answer: fill(
          `No. Create a free account to search {city}. The Free plan includes ${PLAN_POLICY.free.liveSearchesPerMonth} new live searches per month and requires no credit card.`,
          t
        ),
      },
      {
        question: fill('Does the email finder work on {country} businesses?', t),
        answer: fill(
          'You can use the email finder on a listed business website in {country}. Availability varies by domain. Review the confidence badge when an address is found.',
          t
        ),
      },
      {
        question: fill('Can I export a {city} list?', t),
        answer: fill(
          'Yes. Export your {city} shortlist as a CSV. Export limits and additional PDF or CRM options depend on your plan.',
          t
        ),
      },
    ],
    seed,
    'productfaq'
  )

  const faqs: Faq[] = [
    city.faq,
    {
      question: fill('What information is available for businesses in {city}?', t),
      answer: 'Directory listings can include a business name, address, phone and website. Coverage varies. If a website is unlisted, check the business name and address for a standalone site.',
    },
    productFaq,
  ]

  const otherIntl = INTL_CITIES.filter((c) => c.slug !== city.slug)
  const start = hash(`${seed}::sib`) % otherIntl.length
  const siblings = Array.from({ length: 4 }, (_, i) => otherIntl[(start + i) % otherIntl.length])

  const usSpotlight = rotate(US_CITIES, seed, 'usspot', 3)
  const spotlightCat = pick(CATEGORIES, seed, 'usspotcat')

  return {
    kind: 'intl',
    lastModified: '2026-12-12',
    slug: city.slug,
    path: `/leads/${city.slug}`,
    groupKey: city.country,
    groupLabel: city.country,
    linkLabel: `${city.name}, ${city.countryShort}`,
    linkSub: city.country,
    metaTitle: fill(
      pick(
        [
          'Local Business Leads in {city}, {countryShort}',
          'Find Local Business Leads in {city}, {country}',
          'Search for Local Businesses in {city}',
        ],
        seed,
        'metatitle'
      ),
      t
    ),
    metaDescription: fill(
      pick(
        [
          'Find businesses in {city}, {country} for agency outreach. Review available listings, check websites and save a shortlist.',
          'Build a prospect list around {city}, {country}. Review available websites and contact details before reaching out.',
          'Search local business listings in {city}, {country}. Check the listed websites and save prospects with a free account.',
        ],
        seed,
        'metadesc'
      ),
      t
    ),
    ogTitle: fill('Local business leads in {city}', t),
    ogSubtitle: fill('Review available business listings and website links in {country}', t),
    breadcrumbName: `${city.name}, ${city.countryShort}`,
    eyebrow: city.country,
    h1: fill(
      pick(
        [
          'Local business leads in {city}',
          'Find local businesses in {city} for agency outreach',
          'Build a shortlist of local businesses in {city}',
        ],
        seed,
        'h1'
      ),
      t
    ),
    lede: fill(pick(INTL_HOOKS, seed, 'hook'), t),
    freeSearch: {
      location: city.name,
      country: city.countryCode,
      radiusKm: PREFILLED_RADIUS_KM,
      label: `Search ${city.name} free`,
    },
    recipe: [
      { label: 'Location', value: city.name },
      { label: 'Country', value: city.country },
      { label: 'Radius', value: `${PREFILLED_RADIUS_KM} km` },
    ],
    context: [city.example],
    areas: city.areas,
    areasLabel: fill('Areas to search separately in and around {city}', t),
    gaps: {
      eyebrow: 'The market',
      heading: fill('Business types to research in {city}', t),
      body: fill(
        'Start with a trade you already know and review the listings in the part of {city} you serve. These are a few business types you can research.',
        t
      ),
      bullets: catList,
    },
    benefits: {
      eyebrow: 'What you get',
      heading: fill('What a {city} search returns', t),
      cards: benefits,
    },
    variant: {
      eyebrow: 'Local context',
      heading: fill('Compare two areas near {city}', t),
      body: fill('Use {area1} and {area2} as a starting pair. Keep the business type and radius the same when comparing results.', t),
      bullets: [
        fill('Start with the {radius} km search and check the addresses. A radius can cross local boundaries.', t),
        fill('Record the {postal} where available and check the address on the business website.', t),
        'Compare shared domains and phone numbers before combining listings. One website may represent several branches.',
      ],
    },
    faqs,
    ctaHeading: fill(
      pick(
        [
          'Run your first {city} search now',
          'See what {city} looks like on the map',
          'Start with one district of {city}',
        ],
        seed,
        'ctahead'
      ),
      t
    ),
    ctaBody: fill(
      'Create a free account and run the search with {city} and {country} already selected. No credit card required.',
      t
    ),
    relatedPosts: ['local-lead-generation-guide', 'find-local-businesses-without-a-website', 'cold-email-templates-local-business-outreach'],
    siblingsPrimary: {
      heading: 'Other international markets',
      links: siblings.map((c) => ({
        href: `/leads/${c.slug}`,
        label: `${c.name}, ${c.countryShort}`,
        sub: c.country,
      })),
    },
    siblingsSecondary: {
      heading: 'Category pages in the United States',
      links: usSpotlight.map((c) => ({
        href: `/leads/${categoryCitySlug(spotlightCat, c)}`,
        label: `${spotlightCat.name} in ${c.name}`,
        sub: `${c.name}, ${c.stateCode}`,
      })),
    },
  }
}

/* ------------------------------------------------------------------ */
/* Public API                                                          */
/* ------------------------------------------------------------------ */

let cache: Map<string, LocationPage> | null = null

function allPagesMap(): Map<string, LocationPage> {
  if (cache) return cache
  const map = new Map<string, LocationPage>()
  for (const category of CATEGORIES) {
    for (const city of US_CITIES) {
      const page = buildUsPage(category, city)
      map.set(page.slug, page.slug === 'plumbers-in-atlanta' ? { ...page, ...ATLANTA_PLUMBERS_PAGE } : page)
    }
  }
  for (const city of INTL_CITIES) {
    const page = buildIntlPage(city)
    map.set(page.slug, page)
  }
  cache = map
  return map
}

export function getAllLocationPages(): LocationPage[] {
  return Array.from(allPagesMap().values())
}

export function getAllLocationSlugs(): string[] {
  return Array.from(allPagesMap().keys())
}

export function getLocationPage(slug: string): LocationPage | null {
  return allPagesMap().get(slug) ?? null
}

/* ------------------------------------------------------------------ */
/* Launch priority: pages that get internal-link weight first          */
/* ------------------------------------------------------------------ */

/**
 * Ranked by agency deal size, query intent, and observed SERP softness
 * (live checks, August 2026). Order matters: it is the push order for
 * internal links and outreach. Re-check the SERPs monthly before reordering.
 */
export const FEATURED_SLUGS: string[] = [
  'hvac-contractors-in-dallas',
  'plumbers-in-atlanta',
  'hvac-contractors-in-phoenix',
  'dentists-in-seattle',
  'hvac-contractors-in-houston',
  'plumbers-in-houston',
  'dentists-in-tampa',
  'landscapers-in-charlotte',
  'plumbers-in-chicago',
  'roofing-contractors-in-charlotte',
  'roofing-contractors-in-columbus',
  'plumbers-in-columbus',
  'dentists-in-phoenix',
  'hvac-contractors-in-tampa',
  'plumbers-in-dallas',
  'chiropractors-in-denver',
  'landscapers-in-nashville',
  'roofing-contractors-in-nashville',
  'chiropractors-in-tampa',
  'law-firms-in-columbus',
]

export function getFeaturedPages(): LocationPage[] {
  return FEATURED_SLUGS.map((slug) => getLocationPage(slug)).filter(
    (p): p is LocationPage => p !== null
  )
}

/** Path list for the sitemap, index page first. */
export const LEADS_INDEX_PATH = '/leads'

export function getAllLocationPaths(): string[] {
  return getAllLocationPages().map((p) => p.path)
}

export interface LocationGroup {
  key: string
  label: string
  sub: string
  pages: LocationPage[]
}

/** US pages grouped by metro, then international pages grouped by country. */
export function getLocationGroups(): { us: LocationGroup[]; intl: LocationGroup[] } {
  const pages = getAllLocationPages()
  const us: LocationGroup[] = US_CITIES.map((city) => ({
    key: city.slug,
    label: city.name,
    sub: city.state,
    pages: pages.filter((p) => p.kind === 'us' && p.groupKey === city.slug),
  }))
  const intlByCountry = new Map<string, LocationGroup>()
  for (const city of INTL_CITIES) {
    const page = pages.find((p) => p.kind === 'intl' && p.slug === city.slug)
    if (!page) continue
    const existing = intlByCountry.get(city.country)
    if (existing) {
      existing.pages.push(page)
    } else {
      intlByCountry.set(city.country, {
        key: city.country,
        label: city.country,
        sub: 'Worldwide search',
        pages: [page],
      })
    }
  }
  return { us, intl: Array.from(intlByCountry.values()) }
}
