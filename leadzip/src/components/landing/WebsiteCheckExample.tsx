import { ExternalLink, MapPin } from 'lucide-react'
import { OVERTURE_ATTRIBUTION_URL } from '@/lib/providers/overturePilotCoverage'

const sample = {
  name: 'Gateway Rooter & Plumbing',
  zip: '90026',
  category: 'Plumbers',
  checkedPage: 'https://gatewayrooter.com/',
  checkedDate: '2026-12-04',
}

const sampleSearch = new URLSearchParams({ zip: sample.zip, exactZip: 'true', category: sample.category })
export const WEBSITE_CHECK_EXAMPLE_SIGNUP = `/signup?${new URLSearchParams({ redirectTo: `/search?${sampleSearch}` })}`

const dateLabel = new Intl.DateTimeFormat('en-US', {
  dateStyle: 'medium',
  timeZone: 'UTC',
}).format(new Date(sample.checkedDate))

export function WebsiteCheckExample({ titleAs: Title = 'h2' }: { titleAs?: 'h2' | 'h3' }) {
  return (
    <figure className="overflow-hidden rounded-2xl border border-sand bg-paper text-ink shadow-card">
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2 border-b border-sand bg-paper-2 px-5 py-4 sm:px-7">
        <div className="flex items-center gap-2">
          <MapPin className="size-4 text-signal" aria-hidden="true" />
          <span className="readout text-ink-soft">Los Angeles, CA {sample.zip}</span>
        </div>
        <span className="text-sm text-ink-soft">{sample.category}</span>
      </div>
      <div className="px-5 pt-5 sm:px-7 sm:pt-7">
        <Title className="font-display text-2xl font-extrabold leading-tight sm:text-3xl">{sample.name}</Title>
        <div className="mt-5 border-t border-sand pt-4">
          <p className="text-lg font-semibold leading-snug">No mobile viewport tag found</p>
          <p className="mt-2 text-base leading-relaxed text-ink-soft">
            At the time of the check, the homepage was missing the tag that helps mobile browsers size the page to the screen.
          </p>
          <a href={sample.checkedPage} className="mt-2 inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-signal underline underline-offset-4 hover:text-signal-600 focus-visible:outline-signal">
            Open the checked homepage
            <ExternalLink className="size-3.5 shrink-0" aria-hidden="true" />
          </a>
        </div>
      </div>
      <figcaption className="mx-5 border-t border-sand py-4 text-sm leading-relaxed text-ink-soft sm:mx-7">
        Checked <time dateTime={sample.checkedDate}>{dateLabel}</time>. Listing source{' '}
        <a href={OVERTURE_ATTRIBUTION_URL} className="font-semibold text-signal underline underline-offset-4 hover:text-signal-600 focus-visible:outline-signal">
          Overture Maps Places
        </a>.
      </figcaption>
    </figure>
  )
}
