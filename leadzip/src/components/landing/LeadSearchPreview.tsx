import { MapPin, Phone } from 'lucide-react'
import { OVERTURE_ATTRIBUTION_URL } from '@/lib/providers/overturePilotCoverage'

// First two rows in the outreach-priority view for all businesses in ZIP 90026,
// verified with the 2026-11-18.0 Overture Places release on 2026-12-02.
const EXAMPLE_LEADS = [
  { name: 'Men & Beasts', category: 'Restaurant' },
  { name: 'UFO PR', category: 'Fashion and apparel store' },
]

export function LeadSearchPreview() {
  return (
    <figure className="rounded-2xl border border-sand bg-white text-ink shadow-sm">
      <div className="rounded-t-2xl border-b border-sand bg-paper px-4 py-4 sm:px-5">
        <p className="text-sm font-semibold text-stone">Find Leads · Example search</p>
        <div className="mt-1.5 flex items-center gap-2">
          <MapPin className="size-5 shrink-0 text-signal" aria-hidden="true" />
          <p className="font-display text-lg font-bold leading-tight sm:text-xl">
            Los Angeles, CA 90026
          </p>
        </div>
        <p className="mt-2 text-sm text-ink-soft">
          <span className="font-semibold tabular-nums">1,524 total directory listings</span> · ZIP code only
        </p>
      </div>

      <div className="border-b border-sand px-4 py-2.5 text-sm text-ink-soft sm:px-5">
        All businesses · <span className="font-semibold">Outreach priority</span>
      </div>
      <ol className="divide-y divide-sand">
        {EXAMPLE_LEADS.map((lead) => (
          <li key={lead.name} className="px-4 py-3.5 sm:px-5">
            <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1">
              <div>
                <p className="font-semibold leading-tight">{lead.name}</p>
                <p className="mt-0.5 text-sm text-stone">{lead.category}</p>
              </div>
              <span className="rounded-full bg-signal-50 px-2.5 py-1 text-xs font-semibold text-signal">
                Worth researching
              </span>
            </div>
            <p className="mt-2 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-sm text-ink-soft">
              <span className="inline-flex items-center gap-1.5">
                <Phone className="size-3.5 shrink-0 text-stone" aria-hidden="true" />
                Phone listed
              </span>
              <span aria-hidden="true">·</span>
              <span>Website unlisted</span>
            </p>
          </li>
        ))}
      </ol>

      <figcaption className="rounded-b-2xl border-t border-sand bg-paper px-4 py-3 sm:px-5">
        <p className="text-sm leading-snug text-ink-soft">
          The directory had no website link for these businesses. Confirm their website status before outreach.
        </p>
        <p className="mt-1 text-xs leading-snug text-stone">
          <time dateTime="2026-12-02">December 2, 2026</time> ·{' '}
          <a
            href={OVERTURE_ATTRIBUTION_URL}
            className="inline-block py-1 underline underline-offset-2 hover:text-ink focus-visible:outline-signal"
          >
            Overture Maps Places
          </a>
        </p>
      </figcaption>
    </figure>
  )
}
