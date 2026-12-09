import Link from 'next/link'
import { MapPin } from 'lucide-react'
import { cn } from '@/lib/utils'

export function BrandLink({ href = '/', label = 'LeadZipp home', dark = false, className }: {
  href?: string
  label?: string
  dark?: boolean
  className?: string
}) {
  return (
    <Link href={href} aria-label={label} className={cn('inline-flex min-h-11 w-fit shrink-0 items-center gap-2.5 rounded-lg', className)}>
      <span className="relative flex size-8 shrink-0 items-center justify-center rounded-lg bg-signal">
        <MapPin className="size-4 text-white" aria-hidden="true" />
        <span aria-hidden="true" className={cn('absolute -right-0.5 -top-0.5 size-2 rounded-full bg-lime ring-2', dark ? 'ring-forest' : 'ring-paper')} />
      </span>
      <span className={cn('font-display text-xl font-extrabold tracking-tight', dark ? 'text-white' : 'text-ink')}>LeadZipp</span>
    </Link>
  )
}
