import { getWebsiteCheck, hasFreshWebsiteCheck } from './leadOpportunity'
import type { OutreachPriority } from './outreachOpportunity'
import type { Lead } from '@/types/lead'

// A suggested task for a designer, never a claim about a business or its intent.
export function firstLeadTask(lead: Lead, priority?: OutreachPriority): string {
  if (priority === 'research' || !lead.website?.trim()) {
    if (lead.instagramUrl || lead.facebookUrl || lead.linkedinUrl) {
      return 'Check the business’s social profiles for a website or booking link.'
    }
    if (lead.phone?.trim()) return 'Search the business name and phone number to check for an existing site.'
    if (lead.address?.trim()) return 'Look up the business by name and address to check for an existing site.'
    return 'Search the name and town to see if the business already has a site.'
  }

  if (priority === 'verified' && hasFreshWebsiteCheck(lead)) {
    const findings = getWebsiteCheck(lead)?.findings
    if (findings?.includes('missing_viewport')) return 'On a phone, can you read the checked page without zooming or scrolling sideways?'
    if (findings?.includes('missing_page_title')) return 'Open the checked page in a new tab. Can you tell which page it is from the tab title?'
    if (findings?.includes('http_connection')) return 'Recheck whether the page now loads over HTTPS before raising it with the owner.'
  }

  switch (lead.category) {
    case 'Restaurants':
      return 'On a phone, can you find the menu and today’s hours?'
    case 'Hair & Beauty Salons':
    case 'Pet Services':
      return 'On a phone, can you find a price and start booking a service?'
    case 'Dentists':
    case 'Optometrists':
    case 'Therapy & Counseling':
    case 'Medical Clinics':
    case 'Veterinarians':
    case 'Chiropractors':
      return 'Can a new patient find the right office and request an appointment on a phone?'
    case 'Gyms & Fitness':
    case 'Yoga Studios':
      return 'Can a first-time visitor find a class and see how to join on a phone?'
    case 'Plumbers':
    case 'HVAC Services':
    case 'Electricians':
      return 'Can a customer check the service area and find the repair number on a phone?'
    case 'Roofing':
    case 'Contractors':
    case 'Landscaping':
    case 'Moving Companies':
    case 'Cleaning Services':
    case 'Pest Control':
    case 'Solar Installers':
      return 'On a phone, can you confirm the service area and find how to request a quote?'
    default:
      return 'On a phone, can you find the service you need and see how to get in touch?'
  }
}
