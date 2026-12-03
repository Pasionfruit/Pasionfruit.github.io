import { useState, type ReactNode } from 'react'
import { ChevronDown, ChevronRight } from 'lucide-react'
import './fold.css'

/**
 * A card whose body folds away under its title. The title is a button, so the whole
 * header opens and closes it; `actions` sit at the right and stay clickable when folded.
 */
export function Fold({
  title,
  className = '',
  defaultOpen = true,
  actions,
  children,
}: {
  title: string
  className?: string
  defaultOpen?: boolean
  actions?: ReactNode
  children: ReactNode
}) {
  const [open, setOpen] = useState(defaultOpen)

  return (
    <section className={`fold ${className}`.trim()} aria-label={title}>
      <header className="fold-head">
        <button type="button" className="fold-toggle" aria-expanded={open} onClick={() => setOpen((value) => !value)}>
          {open ? <ChevronDown size={15} aria-hidden="true" /> : <ChevronRight size={15} aria-hidden="true" />}
          <span>{title}</span>
        </button>
        {open ? actions : null}
      </header>
      {open ? <div className="fold-body">{children}</div> : null}
    </section>
  )
}
