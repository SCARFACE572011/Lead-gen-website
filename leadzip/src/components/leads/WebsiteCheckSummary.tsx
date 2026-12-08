import type { Lead } from '@/types/lead'
import { getWebsiteCheck, websiteOpportunityFindings } from '@/lib/leadOpportunity'
import { cn } from '@/lib/utils'

const checkDateFormat = new Intl.DateTimeFormat('en', {
  month: 'short',
  day: 'numeric',
  year: 'numeric',
  timeZone: 'UTC',
})

export function WebsiteCheckSummary({ lead, className }: { lead: Pick<Lead, 'website' | 'opportunityEvidence'>; className?: string }) {
  const check = getWebsiteCheck(lead)
  if (!check) return null
  const findings = websiteOpportunityFindings(lead)

  return (
    <div className={cn('space-y-0.5 text-xs leading-relaxed', className)}>
      <p className="font-medium text-ink-soft">
        {findings.length ? findings.join(' · ') : 'No issues in these website checks'}
      </p>
      <p className="text-stone">
        Checked <time dateTime={check.checkedAt}>{checkDateFormat.format(new Date(check.checkedAt))}</time>
      </p>
    </div>
  )
}
