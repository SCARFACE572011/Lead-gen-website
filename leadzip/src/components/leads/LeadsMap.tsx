'use client'
import { useEffect, useRef } from 'react'
import type { Lead } from '@/types/lead'
import type { RankedOutreachOpportunity } from './LeadOutreachReason'
import { formatDistance, type DistanceUnit } from '@/lib/utils'

export interface LeadsMapProps {
  leads: Lead[]
  centerLat: number
  centerLon: number
  onLeadClick?: (lead: Lead) => void
  distanceUnit?: DistanceUnit
  outreachByLeadId?: ReadonlyMap<string, RankedOutreachOpportunity>
}

function businessPopup(lead: Lead, distanceUnit: DistanceUnit, outreach?: RankedOutreachOpportunity) {
  const address = [lead.address, lead.city, lead.state].filter(Boolean).join(', ')
  const popup = document.createElement('div')
  popup.className = 'min-w-44 text-xs text-ink'
  const name = document.createElement('strong')
  name.className = 'mb-0.5 block text-sm'
  name.textContent = lead.businessName
  popup.append(name)

  const lines = [
    lead.category,
    address,
    lead.phone,
    lead.rating != null ? `${lead.rating} stars${lead.reviewCount != null ? ` · ${lead.reviewCount} reviews` : ''}` : '',
    lead.distanceMiles != null ? `${formatDistance(lead.distanceMiles, distanceUnit)} away` : '',
  ]
  for (const line of lines.filter(Boolean)) {
    const row = document.createElement('span')
    row.className = 'mb-0.5 block text-ink-soft'
    row.textContent = line
    popup.append(row)
  }
  if (outreach) {
    const priority = document.createElement('strong')
    priority.className = 'mt-2 block text-ink'
    priority.textContent = outreach.rank ? `#${outreach.rank} · ${outreach.label}` : outreach.label
    const reason = document.createElement('span')
    reason.className = 'mt-0.5 block text-ink-soft'
    reason.textContent = outreach.reason
    popup.append(priority, reason)
  }
  return popup
}

export function LeadsMap({ leads, centerLat, centerLon, onLeadClick, distanceUnit = 'mi', outreachByLeadId }: LeadsMapProps) {
  const mapRef = useRef<HTMLDivElement>(null)
  const mapInstanceRef = useRef<unknown>(null)

  useEffect(() => {
    if (!mapRef.current) return

    let cancelled = false

    // Destroy previous map instance before creating a new one
    if (mapInstanceRef.current) {
      // @ts-expect-error leaflet map
      mapInstanceRef.current.remove()
      mapInstanceRef.current = null
    }

    import('leaflet').then((L) => {
      if (cancelled || !mapRef.current) return

      // Fix default marker icons (broken in webpack builds)
      // @ts-expect-error leaflet internal
      delete L.Icon.Default.prototype._getIconUrl
      L.Icon.Default.mergeOptions({
        iconRetinaUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png',
        iconUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png',
        shadowUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png',
      })

      const map = L.map(mapRef.current).setView([centerLat, centerLon], 11)
      mapInstanceRef.current = map

      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '© OpenStreetMap contributors',
      }).addTo(map)

      // Search area ring
      L.circle([centerLat, centerLon], { radius: 800, color: '#FF4D23', fillOpacity: 0.08, weight: 1.5 }).addTo(map)

      const leadsWithCoords = leads.filter((l) => l.latitude != null && l.longitude != null)

      // Lead markers
      leadsWithCoords.forEach((lead) => {
        const outreach = outreachByLeadId?.get(lead.id)
        const scoreColor = outreach
          ? { verified: '#FF4D23', research: '#E7A100', directory: '#79705F' }[outreach.priority]
          : lead.leadScore >= 80 ? '#FF4D23' : lead.leadScore >= 50 ? '#E7A100' : '#79705F'

        const icon = L.divIcon({
          className: '',
          html: `<div style="background:${scoreColor};width:12px;height:12px;border-radius:50%;border:2px solid white;box-shadow:0 1px 3px rgba(0,0,0,0.4)"></div>`,
          iconSize: [12, 12],
          iconAnchor: [6, 6],
        })

        const marker = L.marker([lead.latitude!, lead.longitude!], { icon, title: lead.businessName })
          .addTo(map)
          .bindPopup(businessPopup(lead, distanceUnit, outreach))

        if (onLeadClick) {
          marker.on('click', () => onLeadClick(lead))
        }
      })

      // If no coordinates available, show an info message on the map
      if (leadsWithCoords.length === 0 && leads.length > 0) {
        const noCoordMsg = L.popup({ closeButton: false, autoClose: false, closeOnClick: false })
          .setLatLng([centerLat, centerLon])
          .setContent('<div style="font-size:12px;text-align:center;padding:4px">Map view shows businesses with verified locations.<br/>Switch to card or table view to see all results.</div>')
          .openOn(map)
        void noCoordMsg
      }
    })

    return () => {
      cancelled = true
      if (mapInstanceRef.current) {
        // @ts-expect-error leaflet map
        mapInstanceRef.current.remove()
        mapInstanceRef.current = null
      }
    }
  // centerLat/centerLon are stable per search; leads identity changes on new search
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [leads, centerLat, centerLon, distanceUnit, outreachByLeadId])

  return (
    <>
      <link
        rel="stylesheet"
        href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css"
        crossOrigin=""
      />
      <div
        ref={mapRef}
        className="w-full rounded-2xl border border-sand overflow-hidden"
        style={{ height: '480px' }}
      />
    </>
  )
}
