'use client'
import dynamic from 'next/dynamic'
import type { LeadsMapProps } from './LeadsMap'

const LeadsMap = dynamic(
  () => import('./LeadsMap').then((m) => ({ default: m.LeadsMap })),
  { ssr: false, loading: () => <div className="w-full h-[480px] rounded-2xl border border-sand bg-paper-2 motion-safe:animate-pulse" /> }
)

export function LeadsMapWrapper(props: LeadsMapProps) {
  return <LeadsMap {...props} />
}
