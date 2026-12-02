import type { OutreachOpportunity } from '@/lib/outreachOpportunity'
import { cn } from '@/lib/utils'

export type RankedOutreachOpportunity = OutreachOpportunity & { rank?: number }

const checkDateFormat = new Intl.DateTimeFormat('en', {
  month: 'short',
  day: 'numeric',
  year: 'numeric',
  timeZone: 'UTC',
})

export function LeadOutreachReason({
  outreach,
  businessName,
  className,
}: {
  outreach: RankedOutreachOpportunity
  businessName: string
  className?: string
}) {
  return (
    <div className={cn('min-w-0 text-sm leading-snug', className)}>
      <p className="flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5 font-semibold">
        {outreach.rank !== undefined && (
          <span className="font-mono text-xs tabular-nums text-stone">
            <span className="sr-only">Outreach rank </span>
            <span aria-hidden="true">#</span>{outreach.rank}
          </span>
        )}
        <span className={outreach.priority === 'verified' ? 'text-signal-600' : 'text-ink'}>
          {outreach.label}
        </span>
      </p>
      <p className="mt-0.5 break-words text-ink-soft">{outreach.reason}</p>
      {outreach.checkedAt && (
        <p className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 pt-1 text-xs leading-relaxed text-stone">
          <span>
            Checked <time dateTime={outreach.checkedAt}>{checkDateFormat.format(new Date(outreach.checkedAt))}</time>
          </span>
          {outreach.checkedPage && (
            <a
              href={outreach.checkedPage}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={`View checked page for ${businessName} (opens in a new tab)`}
              className="inline-flex min-h-11 items-center rounded-sm text-signal underline underline-offset-2 hover:text-signal-600 lg:min-h-7"
            >
              View checked page
            </a>
          )}
        </p>
      )}
    </div>
  )
}
