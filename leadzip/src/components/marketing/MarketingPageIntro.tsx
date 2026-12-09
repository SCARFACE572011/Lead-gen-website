import type { ReactNode } from 'react'

export function MarketingPageIntro({ title, description, children }: {
  title: string
  description: string
  children?: ReactNode
}) {
  return (
    <section className="border-b border-sand bg-paper-2">
      <div className="mx-auto max-w-6xl px-4 py-9 sm:px-6 sm:py-12">
        <h1 className="max-w-4xl text-balance font-display text-4xl leading-[1.05] font-extrabold tracking-tight text-ink sm:text-5xl">
          {title}
        </h1>
        <p className="mt-3 max-w-2xl text-base leading-relaxed text-ink-soft sm:text-lg">{description}</p>
        {children}
      </div>
    </section>
  )
}
