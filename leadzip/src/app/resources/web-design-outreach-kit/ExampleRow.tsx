'use client'

import { useState } from 'react'
import { Copy, Download } from 'lucide-react'
import { track } from '@/lib/analytics'
import { examples, exampleCsv, type Example } from '@/lib/outreachExamples'

function Worksheet({ row }: { row: Example }) {
  const [status, setStatus] = useState('')
  async function copyQuestion() {
    try {
      await navigator.clipboard.writeText(row.question)
      setStatus('Question copied.')
      track('outreach_question_copied', { example_task: row.id })
    } catch {
      setStatus('Select the question above and copy it manually.')
    }
  }

  return (
    <div>
      <div aria-live="polite" aria-atomic="true">
        <p className="mt-4 leading-relaxed text-ink-soft">{row.observation}</p>
        <blockquote className="my-5 border-l-4 border-signal pl-4 font-display text-xl font-bold leading-snug text-forest">
          {row.question}
        </blockquote>
        <p className="text-sm leading-relaxed text-ink-soft"><strong>Check first.</strong> {row.next}</p>
      </div>
      <div className="mt-5 flex flex-wrap gap-x-5 gap-y-1 border-t border-sand pt-4">
        <button type="button" onClick={copyQuestion}
          className="focus-signal inline-flex min-h-11 items-center gap-2 rounded-full bg-forest px-4 text-sm font-bold text-white hover:bg-ink">
          <Copy aria-hidden="true" className="size-4" /> Copy question
        </button>
        <a href={'data:text/csv;charset=utf-8,' + encodeURIComponent(exampleCsv(row))}
          download={'leadzipp-' + row.id + '-example.csv'}
          onClick={() => track('outreach_example_csv_clicked', { example_task: row.id })}
          className="focus-signal inline-flex min-h-11 items-center gap-2 rounded-sm text-sm font-bold text-signal underline underline-offset-4">
          <Download aria-hidden="true" className="size-4" /> Get example CSV
        </a>
      </div>
      <p role="status" className="mt-1 min-h-5 text-sm text-forest">{status}</p>
    </div>
  )
}

export default function ExampleRow() {
  const [row, setRow] = useState<Example>(examples[0])
  return (
    <section id="example" aria-labelledby="example-title"
      className="min-w-0 scroll-mt-28 rounded-2xl bg-paper px-5 pt-6 pb-2 text-ink shadow-card sm:px-8 sm:pt-8">
      <h2 id="example-title" className="font-display text-2xl font-extrabold">Try a sample tracker row</h2>
      <label className="mt-4 block text-sm font-semibold text-ink-soft">
        Choose a task for a fictional business
        <select value={row.id} onChange={event => {
          const selected = examples.find(item => item.id === event.target.value)
          if (selected) setRow(selected)
        }} className="focus-signal mt-1.5 block min-h-12 w-full min-w-0 rounded-lg border border-stone bg-white px-2 text-base text-ink">
          {examples.map(item => <option key={item.id} value={item.id}>{item.task}</option>)}
        </select>
      </label>
      <Worksheet key={row.id} row={row} />
    </section>
  )
}
