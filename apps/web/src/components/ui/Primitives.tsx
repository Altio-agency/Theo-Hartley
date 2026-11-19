'use client';

import Link from 'next/link';
import type { ComponentProps, ReactNode } from 'react';
import { photo, photoSrc, photoSrcSet } from '@/data/photos';
import { splitEm } from '@/i18n';
import { pathFor, useFormatMoney, useI18n } from '@/lib/i18n-client';

/** Locale-aware link: <LocLink href="/journeys"> becomes /en/journeys/ or /fr/journeys/ */
export function LocLink({ href, ...rest }: Omit<ComponentProps<typeof Link>, 'href'> & { href: string }) {
  const { locale } = useI18n();
  const external = /^(https?:|mailto:|tel:)/.test(href);
  if (external) return <a href={href} {...(rest as ComponentProps<'a'>)} target={rest.target ?? '_blank'} rel="noopener noreferrer" />;
  // prefetch is off: a static export names its prefetch files in a way plain hosts do not serve, so each one would be a 404 in the console.
  return <Link href={pathFor(locale, href)} prefetch={false} {...rest} />;
}

/** 'The long *way round* Morocco.' with the starred words in the accent italic. */
export function Rich({ text }: { text: string }) {
  return (
    <>
      {splitEm(text).map((part, i) => (part.em ? <em key={i}>{part.text}</em> : <span key={i}>{part.text}</span>))}
    </>
  );
}

type ButtonProps = {
  children: ReactNode;
  href?: string;
  onClick?: () => void;
  variant?: 'blue' | 'ink' | 'lime' | 'ghost';
  size?: 'md' | 'sm';
  block?: boolean;
  arrow?: string | false;
  type?: 'button' | 'submit';
  disabled?: boolean;
  className?: string;
  'aria-label'?: string;
};

export function Button({ children, href, onClick, variant = 'blue', size = 'md', block, arrow = '→', type = 'button', disabled, className = '', ...rest }: ButtonProps) {
  const cls = ['btn', variant !== 'blue' && `btn--${variant}`, size === 'sm' && 'btn--sm', block && 'btn--block', className].filter(Boolean).join(' ');
  const inner = (
    <>
      <span className="btn__label">{children}</span>
      {arrow !== false && (
        <span className="btn__arrow" aria-hidden="true">
          {arrow}
        </span>
      )}
    </>
  );
  if (href && !disabled) {
    return (
      <LocLink href={href} className={cls} {...rest}>
        {inner}
      </LocLink>
    );
  }
  return (
    <button type={type} className={cls} onClick={onClick} disabled={disabled} {...rest}>
      {inner}
    </button>
  );
}

/** Small flat button for tables and toolbars */
export function SmallButton({ children, onClick, href, tone = 'ink', className = '', type = 'button', disabled }: { children: ReactNode; onClick?: () => void; href?: string; tone?: 'ink' | 'line' | 'lime' | 'danger'; className?: string; type?: 'button' | 'submit'; disabled?: boolean }) {
  const cls = `tbtn ${tone === 'ink' ? '' : `tbtn--${tone}`} tbtn--sm ${className}`;
  if (href) return <LocLink href={href} className={cls}>{children}</LocLink>;
  return (
    <button type={type} className={cls} onClick={onClick} disabled={disabled}>
      {children}
    </button>
  );
}

export function Eyebrow({ children, plain }: { children: ReactNode; plain?: boolean }) {
  return <div className={`eyebrow ${plain ? 'eyebrow--plain' : ''}`}>{children}</div>;
}

export function Badge({ children, tone }: { children: ReactNode; tone?: 'lime' | 'blue' | 'ink' | 'danger' | 'mute' }) {
  return <span className={`badge ${tone ? `badge--${tone}` : ''}`}>{children}</span>;
}

/** Responsive photograph from the manifest: srcset, intrinsic size, blur placeholder, lazy by default. */
export function Media({
  id,
  sizes = '(min-width: 1024px) 33vw, 100vw',
  priority,
  alt,
  className,
  fit = 'cover',
  position,
}: {
  id: string;
  sizes?: string;
  priority?: boolean;
  alt?: string;
  className?: string;
  fit?: 'cover' | 'contain';
  position?: string;
}) {
  const { locale } = useI18n();
  const meta = photo(id);
  const largest = meta.sizes[meta.sizes.length - 1];
  return (
    // eslint-disable-next-line @next/next/no-img-element -- static export: images are already responsive WebP
    <img
      src={photoSrc(id, meta.sizes.includes(960) ? 960 : largest)}
      srcSet={photoSrcSet(id)}
      sizes={sizes}
      width={meta.w}
      height={meta.h}
      alt={alt ?? meta.alt[locale]}
      loading={priority ? 'eager' : 'lazy'}
      fetchPriority={priority ? 'high' : undefined}
      decoding="async"
      className={className}
      style={{ objectFit: fit, objectPosition: position, backgroundImage: `url(${meta.blur})`, backgroundSize: 'cover', width: '100%', height: '100%' }}
    />
  );
}

export function Price({ minor }: { minor: number }) {
  const fmt = useFormatMoney();
  return <span className="tabular">{fmt(minor)}</span>;
}

export function Kv({ k, children }: { k: ReactNode; children: ReactNode }) {
  return (
    <div className="kv">
      <span className="kv__k">{k}</span>
      <span>{children}</span>
    </div>
  );
}

export function Steps({ items, current }: { items: string[]; current: number }) {
  return (
    <ol className="steps" aria-label="Progress">
      {items.map((label, i) => (
        <li key={label} className={`steps__item ${i < current ? 'is-done' : ''} ${i === current ? 'is-on' : ''}`} aria-current={i === current ? 'step' : undefined}>
          <b>{i < current ? '✓' : i + 1}</b>
          {label}
        </li>
      ))}
    </ol>
  );
}
