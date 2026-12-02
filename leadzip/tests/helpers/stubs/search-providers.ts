/**
 * Unit-test stand-in for the five upstream search providers that
 * combinedProvider fans out to. Each provider's own parsing is covered
 * elsewhere (or by its live contract); these tests are about the FALLBACK
 * ORDER and, crucially, about telling "this area is genuinely empty" apart
 * from "every provider we have is broken".
 *
 * State lives on globalThis because combinedProvider imports its own instance
 * of this module through the loader's alias map.
 */

import type { SearchParams, SearchResult } from '@/types/lead'

type Behaviour =
  | { kind: 'results'; count: number }
  | { kind: 'empty' }
  | { kind: 'throws'; message?: string }
  /** Reachable call, but the provider reports its OWN outage without throwing.
   *  This is what the real osmProvider does when every Overpass endpoint
   *  fails, so it is the shape combinedProvider actually sees in production. */
  | { kind: 'degraded' }

interface ProviderState {
  behaviour: Record<string, Behaviour>
  calls: string[]
}

function state(): ProviderState {
  const g = globalThis as unknown as { __searchProviderStub?: ProviderState }
  if (!g.__searchProviderStub) {
    g.__searchProviderStub = { behaviour: {}, calls: [] }
  }
  return g.__searchProviderStub
}

export function resetProviderStub(): void {
  const s = state()
  s.behaviour = {}
  s.calls = []
}

export function setProviderBehaviour(name: string, behaviour: Behaviour): void {
  state().behaviour[name] = behaviour
}

export function providerCalls(): string[] {
  return [...state().calls]
}

function lead(name: string) {
  return { id: name, name, leadScore: 50 }
}

async function run(name: string, _params: SearchParams): Promise<SearchResult> {
  const s = state()
  s.calls.push(name)
  const behaviour = s.behaviour[name] ?? { kind: 'empty' as const }
  if (behaviour.kind === 'throws') {
    throw new Error(behaviour.message ?? `${name} failed`)
  }
  if (behaviour.kind === 'empty') {
    return { leads: [], total: 0, source: name }
  }
  if (behaviour.kind === 'degraded') {
    return { leads: [], total: 0, source: name, degraded: true, providerErrors: [name] }
  }
  const leads = Array.from({ length: behaviour.count }, (_, i) => lead(`${name}-${i}`))
  return { leads, total: leads.length, source: name } as unknown as SearchResult
}

export const searchLeadsGooglePlaces = (p: SearchParams) => run('google_places', p)
export const searchLeadsYelp = (p: SearchParams) => run('yelp', p)
export const searchLeadsHere = (p: SearchParams) => run('here', p)
export const searchLeadsTomTom = (p: SearchParams) => run('tomtom', p)
export const searchLeadsOSM = (p: SearchParams) => run('osm', p)
export const searchLeadsOverture = (p: SearchParams) => run('overture_places', p)
