export const examples = [
  {
    id: 'quote',
    task: 'Request a detailing quote',
    business: 'Maple Lane Detailing (example)',
    category: 'Auto detailing',
    observation: 'On a phone, “Get a quote” on the ceramic coating page opens the homepage.',
    question: 'When someone taps “Get a quote” for ceramic coating, should they see a form or call the shop?',
    next: 'Try the same button on desktop and check for a separate quote form.',
  },
  {
    id: 'booking',
    task: 'Book a first haircut',
    business: 'Juniper Chair (example)',
    category: 'Hair salon',
    observation: 'The booking link opens a sign-in screen. The price list has a separate link for new clients.',
    question: 'Which link would you like a first-time client to use to book a haircut?',
    next: 'Open both links in a private window and stop before entering any details.',
  },
  {
    id: 'repair',
    task: 'Check a plumber’s service area',
    business: 'Bayou Tap Repair (example)',
    category: 'Plumbing',
    observation: 'The coverage map includes Katy, but the faucet repair page only mentions Houston.',
    question: 'Do you take single faucet repairs in Katy, or does the wider map apply only to larger jobs?',
    next: 'Look for a repair-specific service area before asking the shop.',
  },
] as const

export type Example = (typeof examples)[number]

// Match the downloadable tracker. Only the fixed, fictional examples are exported.
const headers = 'company_name,category,territory,listing_url,website,phone,email,opportunity_signal,score,verified_on,first_channel,first_contact_date,status,next_action,next_action_date,notes'
export function exampleCsv(row: Example) {
  const fields = [row.business, row.category, '', '', '', '', '', row.observation,
    '', '', '', '', 'Research', row.next, '', row.question]
  return headers + '\r\n' + fields.map(value => '"' + value.replaceAll('"', '""') + '"').join(',') + '\r\n'
}
