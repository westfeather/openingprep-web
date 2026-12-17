import type { ReactNode } from 'react'
import Logo from '../components/Logo'

/** Simple page shell for the privacy and credits pages. */
export default function LegalLayout({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="app legal">
      <header className="header">
        <a className="brand" href="/">
          <Logo />
        </a>
        <a href="/" className="back-link">← Back to the app</a>
      </header>
      <article className="legal-body">
        <h1>{title}</h1>
        {children}
      </article>
    </div>
  )
}
