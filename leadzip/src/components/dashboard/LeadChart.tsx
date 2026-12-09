interface ChartData {
  name: string
  value: number
}

export function LeadChart({ data }: { data: ChartData[] }) {
  if (data.length === 0) {
    return <p className="px-1 py-6 text-sm text-stone">Run a search to see which categories turn up the most leads.</p>
  }

  const max = Math.max(1, ...data.map(({ value }) => value))
  return (
    <ul aria-label="Recent leads by category" className="space-y-3 py-1">
      {data.map(({ name, value }) => (
        <li key={name} className="space-y-1">
          <div className="flex items-baseline justify-between gap-2 text-xs text-ink-soft">
            <span className="min-w-0 break-words font-medium">{name}</span>
            <span className="shrink-0 font-semibold tabular-nums text-ink">{value.toLocaleString()}</span>
          </div>
          <div className="h-1.5 overflow-hidden rounded-full bg-paper-2" aria-hidden="true">
            <div className="h-full rounded-full bg-forest" style={{ width: `${value / max * 100}%` }} />
          </div>
        </li>
      ))}
    </ul>
  )
}
