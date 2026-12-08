import type { ReactNode } from 'react'

interface PageHeroProps {
  eyebrow: string
  title: string
  subtitle: string
  tone?: 'green' | 'blue' | 'coral'
  aside?: ReactNode
  children?: ReactNode
}

export function PageHero({ eyebrow, title, subtitle, tone = 'green', aside, children }: PageHeroProps) {
  return (
    <header className={`page-hero page-hero--${tone}`}>
      <div className="page-hero__content">
        <div className="page-hero__copy">
          <p className="page-hero__eyebrow">{eyebrow}</p>
          <h1 className="page-hero__title">{title}</h1>
          <p className="page-hero__subtitle">{subtitle}</p>
          {children}
        </div>
        {aside && <div className="page-hero__aside">{aside}</div>}
      </div>
      <div className="page-hero__blob page-hero__blob--a" aria-hidden="true" />
      <div className="page-hero__blob page-hero__blob--b" aria-hidden="true" />
    </header>
  )
}
