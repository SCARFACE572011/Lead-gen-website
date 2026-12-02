// Merge-field outreach templates for the Proposal Generator.
//
// Used as the primary output when ANTHROPIC_API_KEY is not configured, and as
// the fallback when the Claude API call fails. Copy is personalized from the
// listing's recorded rating and review count. A missing field is unknown.

export interface ProposalLeadInput {
  businessName: string
  category: string
  city?: string
  state?: string
  website?: string
  phone?: string
  email?: string
  rating?: number | null
  reviewCount?: number | null
}

export interface ProposalOutput {
  coldEmailSubject: string
  coldEmail: string
  proposal: string
  whatsapp: string
  linkedin: string
  callScript: string
}

export type GapAngle = 'low_rating' | 'low_reviews' | 'general'

export function detectAngle(lead: ProposalLeadInput): GapAngle {
  const { rating, reviewCount } = getProposalListingMetrics(lead)
  if (rating !== null && rating < 4) return 'low_rating'
  if (reviewCount !== null && reviewCount < 10) return 'low_reviews'
  return 'general'
}

export function getProposalListingMetrics({ rating, reviewCount }: ProposalLeadInput) {
  return {
    rating: typeof rating === 'number' && Number.isFinite(rating) && rating > 0 && rating <= 5 ? rating : null,
    reviewCount: typeof reviewCount === 'number' && Number.isSafeInteger(reviewCount) && reviewCount >= 0 ? reviewCount : null,
  }
}

function place(lead: ProposalLeadInput): string {
  if (lead.city && lead.state) return `${lead.city}, ${lead.state}`
  return lead.city || lead.state || 'your area'
}

function niceCategory(category: string): string {
  return (category || 'local businesses').toLowerCase()
}

export function generateProposalTemplates(lead: ProposalLeadInput): ProposalOutput {
  const name = lead.businessName
  const cat = niceCategory(lead.category)
  const loc = place(lead)
  const angle = detectAngle(lead)
  const { rating, reviewCount: reviews } = getProposalListingMetrics(lead)

  // Per-angle fragments reused across formats
  let observation: string
  let consequence: string
  let pitch: string
  let hookShort: string
  let subject: string

  switch (angle) {
    case 'low_rating':
      observation = `I came across ${name} while researching ${cat} in ${loc}. The business listing I saw showed a rating of ${rating?.toFixed(1)} stars.`
      consequence = 'That rating can be a useful starting point for understanding what customers see when they compare local providers.'
      pitch = 'I help local businesses respond to feedback and make it easier for customers to leave honest reviews.'
      hookShort = `the listing I saw showed a ${rating?.toFixed(1)}-star rating`
      subject = `About ${name}'s listing`
      break
    case 'low_reviews':
      observation = `I was looking at ${cat} in ${loc}. The business listing I saw for ${name} showed ${reviews} review${reviews === 1 ? '' : 's'}.`
      consequence = 'A straightforward way to request feedback can help future customers learn more about the business.'
      pitch = 'I help local businesses set up a simple follow-up that invites customers to share honest feedback.'
      hookShort = `the listing I saw showed ${reviews} review${reviews === 1 ? '' : 's'}`
      subject = `Review follow-up idea for ${name}`
      break
    default:
      observation = `I came across ${name} while researching ${cat} in ${loc}.`
      consequence = 'An initial review can show how easy it is for people nearby to find the business and reach you.'
      pitch = 'I help local businesses review their online presence and prioritize changes that can make it easier for customers to get in touch.'
      hookShort = `I came across ${name}`
      subject = `Idea for ${name}`
  }

  const coldEmail = `Hi there,

${observation}

${consequence}

${pitch}

Would you be open to a 10 minute call this week? I can walk you through what I would check first for ${cat} in ${loc}.

Best,
[Your name]
[Your company]
[Your phone]`

  const proposal = `PROPOSAL FOR ${name.toUpperCase()}
Prepared by [Your company]

1. THE SITUATION
${observation} ${consequence}

2. WHAT WE FOUND
${bulletFindings(lead, angle)}

3. RECOMMENDED PLAN
${planForAngle(angle, cat)}

4. TIMELINE
Week 1: Kickoff call, access setup, and baseline audit.
Weeks 2-3: Build and implementation.
Week 4: Launch, review, and handoff with a simple monthly report.

5. INVESTMENT
[Your pricing]. No long-term contract. Cancel any time with 30 days notice.

6. NEXT STEP
Reply to this proposal or call [Your phone] to schedule an initial review.

[Your name]
[Your company]`

  const whatsapp = `Hi, this is [Your name]. I was researching ${cat} in ${loc} and ${hookShort}. I help local businesses review their online presence. Would you be open to a quick conversation?`

  const linkedin = `Hi, I came across ${name} while researching ${cat} in ${loc}. ${angle !== 'general' ? `I noticed ${hookShort}. ` : ''}I help local businesses improve how customers find and contact them. Open to a quick conversation about what would be worth checking?`

  const callScript = `CALL SCRIPT FOR ${name}

OPENER
"Hi, is this the owner of ${name}? Great. My name is [Your name] with [Your company]. I know I am calling out of the blue, so I will be quick. Do you have 30 seconds?"

REASON FOR CALLING
"${observation.replace('I was', 'I have been').replace('I came across', 'I found')}"

VALUE
"${consequence} ${pitch}"

ASK
"I am not asking you to buy anything today. I would just like to send you a short breakdown of what your customers see when they search for ${cat} in ${loc}. If it is useful, we can talk. If not, you keep the report. What is the best email for that?"

COMMON OBJECTIONS
If "We get enough business from word of mouth":
"That is exactly why this works. Word of mouth sends people to Google to check you out first. This just makes sure what they find matches the reputation you already earned."

If "How much does it cost?":
"It depends on scope, but most clients start around [price range]. Before any of that, the breakdown is free, and it will show you whether this is even worth a conversation."

If "Send me some information":
"Happy to. So I send something relevant instead of a generic brochure, can I confirm you are the right person for decisions about marketing?"

CLOSE
"Perfect, I will send that over today. If what you see makes sense, I will follow up [day]. Thanks for your time."`

  return {
    coldEmailSubject: subject,
    coldEmail,
    proposal,
    whatsapp,
    linkedin,
    callScript,
  }
}

function bulletFindings(lead: ProposalLeadInput, angle: GapAngle): string {
  const lines: string[] = []
  const { rating, reviewCount } = getProposalListingMetrics(lead)
  if (lead.website) lines.push(`- The business listing links to ${lead.website}.`)
  if (rating !== null) lines.push(`- The listing shows a rating of ${rating.toFixed(1)} stars.`)
  if (reviewCount !== null) lines.push(`- The listing shows ${reviewCount} review${reviewCount === 1 ? '' : 's'}.`)
  if (angle === 'general') lines.push('- Begin by confirming the business information and the paths customers use to get in touch.')
  return lines.join('\n')
}

function planForAngle(angle: GapAngle, cat: string): string {
  switch (angle) {
    case 'low_rating':
      return `- Respond professionally to existing negative reviews to show future customers you care.
- Invite customers to share honest feedback after each job.
- Monitor your rating weekly and flag issues before they become patterns.`
    case 'low_reviews':
      return `- Set up automated review requests by text and email after each job.
- Make leaving a review a 10 second task with a direct link and QR code.
- Showcase your best reviews on your website and Google profile.`
    default:
      return `- Confirm which listings customers use to find local ${cat}.
- Review the contact paths customers see in those listings and on any linked website.
- Recommend the first changes after checking the current setup.`
  }
}
