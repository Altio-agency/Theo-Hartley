import type { ReactNode } from 'react';
import { Eyebrow, Rich } from '@/components/ui/Primitives';

/** Top of an inner page: kicker, one h1, optional lead and an actions slot. */
export function PageHead({ kicker, title, lead, children, grid = true }: { kicker: ReactNode; title: string; lead?: ReactNode; children?: ReactNode; grid?: boolean }) {
  return (
    <header className={grid ? 'grid-bg' : undefined}>
      <div className="container page-head stack">
        <Eyebrow>{kicker}</Eyebrow>
        <h1 className="display-2 balance">
          <Rich text={title} />
        </h1>
        {lead && <p className="lead">{lead}</p>}
        {children}
      </div>
    </header>
  );
}

/** Breadcrumb trail; the last item is the current page. */
export function Crumbs({ items }: { items: { label: string; href?: string; link: (href: string, label: string) => ReactNode }[] }) {
  return (
    <nav aria-label="Breadcrumb" className="mono muted">
      <ol className="inline" style={{ listStyle: 'none', padding: 0, margin: 0 }}>
        {items.map((it, i) => (
          <li key={it.label} aria-current={i === items.length - 1 ? 'page' : undefined}>
            {it.href ? it.link(it.href, it.label) : it.label}
            {i < items.length - 1 && <span aria-hidden="true"> / </span>}
          </li>
        ))}
      </ol>
    </nav>
  );
}
