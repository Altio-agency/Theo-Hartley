'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { archive, chapters, plateCount } from '@/data/gallery';
import { photo, photoSrc, photoSrcSet } from '@/data/photos';
import { fmt, type Messages } from '@/i18n';
import { useI18n } from '@/lib/i18n-client';
import { useDialog } from '@/lib/useDialog';
import { PageHead } from '@/components/ui/PageHead';
import { Button, Media, Rich } from '@/components/ui/Primitives';
import { useSearchParams } from 'next/navigation';

type GalleryCopy = Messages['site']['gallery'];

const ordered: string[] = [...chapters.flatMap((c) => c.rows.flatMap((r) => r.items.map((i) => i.id))), ...archive];
const PAGE = 6;

function Lightbox({ index, onClose, onGo, m }: { index: number; onClose: () => void; onGo: (i: number) => void; m: GalleryCopy }) {
  const { locale } = useI18n();
  const ref = useRef<HTMLDivElement>(null);
  const touch = useRef<number | null>(null);
  useDialog(ref, true, onClose);
  const id = ordered[index];
  const meta = photo(id);
  const prev = useCallback(() => onGo((index + ordered.length - 1) % ordered.length), [index, onGo]);
  const next = useCallback(() => onGo((index + 1) % ordered.length), [index, onGo]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft') prev();
      if (e.key === 'ArrowRight') next();
    };
    document.addEventListener('keydown', onKey);
    // preload the neighbours so arrows feel instant
    [ordered[(index + 1) % ordered.length], ordered[(index + ordered.length - 1) % ordered.length]].forEach((n) => {
      const im = new window.Image();
      im.src = photoSrc(n, 1600);
    });
    return () => document.removeEventListener('keydown', onKey);
  }, [index, prev, next]);

  const lb = m.lightbox;
  return (
    <div
      ref={ref}
      role="dialog"
      aria-modal="true"
      aria-label={lb.dialog}
      tabIndex={-1}
      onTouchStart={(e) => (touch.current = e.touches[0].clientX)}
      onTouchEnd={(e) => {
        if (touch.current === null) return;
        const dx = e.changedTouches[0].clientX - touch.current;
        touch.current = null;
        if (Math.abs(dx) > 50) (dx < 0 ? next : prev)();
      }}
      style={{ position: 'fixed', inset: 0, zIndex: 60, background: 'rgb(6 11 28 / .96)', color: '#fff', display: 'grid', gridTemplateRows: 'auto 1fr auto', padding: 'max(1rem, env(safe-area-inset-top)) 1rem max(1rem, env(safe-area-inset-bottom))', touchAction: 'pan-y' }}
    >
      <div className="row-between" style={{ alignItems: 'center' }}>
        <span className="mono">{fmt(lb.of, { i: index + 1, n: ordered.length })}</span>
        <button type="button" className="tbtn tbtn--line" style={{ color: '#fff', borderColor: '#5a66a0' }} onClick={onClose}>{lb.close}</button>
      </div>
      <div style={{ position: 'relative', minHeight: 0, display: 'grid', placeItems: 'center' }}>
        {/* eslint-disable-next-line @next/next/no-img-element -- static export */}
        <img src={photoSrc(id, meta.sizes[meta.sizes.length - 1])} srcSet={photoSrcSet(id)} sizes="100vw" alt={meta.alt[locale]} width={meta.w} height={meta.h} style={{ maxWidth: '100%', maxHeight: '100%', objectFit: 'contain' }} />
        <button type="button" onClick={prev} aria-label={lb.prev} className="tbtn" style={{ position: 'absolute', insetInlineStart: 0, top: '50%', translate: '0 -50%' }}>←</button>
        <button type="button" onClick={next} aria-label={lb.next} className="tbtn" style={{ position: 'absolute', insetInlineEnd: 0, top: '50%', translate: '0 -50%' }}>→</button>
      </div>
      <p className="mono" style={{ textAlign: 'center', paddingBlockStart: '0.75rem' }}>{fmt(m.plate, { n: index + 1 })} · {meta.cap[locale]}</p>
    </div>
  );
}

export default function GalleryPage({ m }: { m: GalleryCopy }) {
  const { t, locale } = useI18n();
  const params = useSearchParams();
  const [filter, setFilter] = useState('all');
  const [open, setOpen] = useState<number | null>(null);
  const [more, setMore] = useState(PAGE);

  // deep link: ?photo=<id> opens the viewer on that plate
  useEffect(() => {
    const id = params.get('photo');
    if (!id) return;
    const i = ordered.indexOf(id);
    if (i >= 0) setOpen(i);
  }, [params]);

  const go = useCallback((i: number | null) => {
    setOpen(i);
    try {
      const url = new URL(window.location.href);
      if (i === null) url.searchParams.delete('photo');
      else url.searchParams.set('photo', ordered[i]);
      window.history.replaceState(null, '', url);
    } catch {
      /* ignore */
    }
  }, []);

  const filters = ['all', ...chapters.map((c) => c.filter)];
  const visible = useMemo(() => chapters.filter((c) => filter === 'all' || c.filter === filter), [filter]);
  const labelOf = (key: string) => (key === 'all' ? fmt(m.filters.all, { n: plateCount }) : m.filters[key as keyof typeof m.filters]);
  const featured = 'dunes-last-light';

  return (
    <>
      <PageHead kicker={fmt(m.kicker, { n: plateCount })} title={m.title} lead={m.lead} />
      <div className="container stack--lg stack">
        <div className="row-between" style={{ alignItems: 'center' }}>
          <div className="chips" role="group" aria-label={m.contents}>
            {filters.map((f) => (
              <button key={f} type="button" className="chip" aria-pressed={filter === f} onClick={() => setFilter(f)}>{labelOf(f)}</button>
            ))}
          </div>
          <p className="mono muted">{m.hint}</p>
        </div>

        {filter === 'all' && (
          <figure className="box split split--center" style={{ margin: 0, padding: 0 }}>
            <button type="button" className="ph zoom" style={{ aspectRatio: '3 / 2', border: 0, padding: 0, cursor: 'zoom-in' }} onClick={() => go(ordered.indexOf(featured))} aria-label={m.featured.title}>
              <Media id={featured} priority sizes="(min-width: 1024px) 50vw, 95vw" />
            </button>
            <figcaption className="stack" style={{ padding: '2rem' }}>
              <p className="mono muted">{m.featured.meta}</p>
              <h2 className="title">{m.featured.title}</h2>
              <p className="muted">{m.featured.note}</p>
              <p className="mono">{m.featured.licence}</p>
              <div><Button href={`/prints/${featured}`} size="sm" variant="ink">{t.btn.browseShop}</Button></div>
            </figcaption>
          </figure>
        )}

        {visible.map((c) => {
          const meta = m.chapters[c.key as keyof typeof m.chapters];
          return (
            <section key={c.key} id={c.key} aria-labelledby={`h-${c.key}`} className="stack">
              <div className="row-between">
                <div className="stack--sm stack">
                  <p className="mono muted">{c.no} · {c.km} · {meta.count}</p>
                  <h2 id={`h-${c.key}`} className="display-3">{meta.title}</h2>
                </div>
                <p className="muted" style={{ maxWidth: '22rem' }}>{meta.note}</p>
              </div>
              {c.rows.map((row, ri) => (
                <div key={ri} style={{ display: 'flex', gap: '0.5rem', minHeight: 0 }} className="gallery-row">
                  {row.items.map((it) => {
                    const idx = ordered.indexOf(it.id);
                    return (
                      <button
                        key={it.id}
                        type="button"
                        className="ph zoom"
                        onClick={() => go(idx)}
                        aria-label={`${fmt(m.plate, { n: idx + 1 })}: ${photo(it.id).cap[locale]}`}
                        style={{ flex: `${it.grow} 1 0`, minWidth: 0, aspectRatio: `${it.grow}`, padding: 0, cursor: 'zoom-in' }}
                      >
                        <Media id={it.id} sizes="(min-width: 1024px) 33vw, 50vw" />
                      </button>
                    );
                  })}
                </div>
              ))}
            </section>
          );
        })}

        {filter === 'all' && (
          <section className="stack" aria-labelledby="more-h">
            <p className="mono muted">{fmt(m.moreKicker, { n: plateCount + 1 })}</p>
            <h2 id="more-h" className="display-3"><Rich text={m.moreTitle} /></h2>
            <p className="muted">{m.moreLead}</p>
            <div className="cols-3" style={{ gridTemplateColumns: undefined }}>
              {archive.slice(0, more).map((id) => (
                <button key={id} type="button" className="ph ph--land zoom" onClick={() => go(ordered.indexOf(id))} aria-label={photo(id).cap[locale]} style={{ padding: 0, cursor: 'zoom-in' }}>
                  <Media id={id} sizes="(min-width: 1024px) 30vw, 95vw" />
                </button>
              ))}
            </div>
            {more < archive.length && <div><Button onClick={() => setMore((n) => n + PAGE)} variant="ghost" arrow="+">{t.btn.loadMore}</Button></div>}
          </section>
        )}
      </div>
      {open !== null && <Lightbox index={open} onClose={() => go(null)} onGo={go} m={m} />}
      <div style={{ blockSize: '6rem' }} />
    </>
  );
}
