'use client';

import { useState } from 'react';
import { brand } from '@/data/brand.config';
import { posts } from '@/data/site';
import { fmt, type Messages } from '@/i18n';
import { formatDate, whatsappLink } from '@/lib/format';
import { useI18n } from '@/lib/i18n-client';
import { PageHead } from '@/components/ui/PageHead';
import { Badge, Button, Eyebrow, LocLink, Media, Rich } from '@/components/ui/Primitives';

type Site = Messages['site'];

function Cta({ title }: { title: string }) {
  const { t } = useI18n();
  return (
    <section className="section">
      <div className="container">
        <div className="box box--blue box--pad-lg split split--center blue-block" style={{ padding: 'clamp(2rem, 1rem + 4vw, 5rem)' }}>
          <h2 className="display-3">
            <Rich text={title} />
          </h2>
          <div className="inline">
            <Button href="/journeys" variant="lime">{t.btn.bookJourney}</Button>
          </div>
        </div>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------- bus */
export function BusPage({ m }: { m: Site['bus'] }) {
  const seatNumbers = Array.from({ length: brand.booking.seatsTotal }, (_, i) => i + 1);
  return (
    <>
      <PageHead kicker={m.kicker} title={m.title} />
      <div className="container">
        <div className="ph ph--wide ph--hard-blue">
          <Media id="bus-aisle" alt={m.heroAlt} priority sizes="(min-width: 1440px) 1300px, 95vw" />
        </div>
      </div>
      <section className="section">
        <div className="container split split--wide-right">
          <div className="stack">
            <Eyebrow>{m.storyKicker}</Eyebrow>
            <h2 className="display-3"><Rich text={m.storyTitle} /></h2>
            <p className="lead">{m.storyP1}</p>
            <p className="lead">{m.storyP2}</p>
          </div>
          <dl className="cols-2">
            {m.specs.map((s) => (
              <div key={s.k} className="box box--pad">
                <dt className="mono muted">{s.k}</dt>
                <dd className="display-3">{s.v}</dd>
              </div>
            ))}
          </dl>
        </div>
      </section>
      <section className="section">
        <div className="container split split--center">
          <div className="stack">
            <Eyebrow>{m.floorKicker}</Eyebrow>
            <h2 className="display-3"><Rich text={m.floorTitle} /></h2>
            <p className="mono muted">{m.planNote}</p>
          </div>
          <figure className="box box--pad-lg" style={{ margin: 0 }}>
            <svg viewBox="0 0 400 140" role="img" aria-label={m.floorTitle.replace(/\*/g, '')} width="100%" fill="none" stroke="currentColor">
              <rect x="4" y="4" width="392" height="132" rx="10" strokeWidth="2" />
              <rect x="12" y="52" width="44" height="36" strokeWidth="1.5" />
              <text x="34" y="74" textAnchor="middle" fontSize="8" fill="currentColor" stroke="none">{m.driver.split(' · ')[0]}</text>
              {seatNumbers.map((n, i) => {
                const col = Math.floor(i / 2);
                const top = i % 2 === 0;
                return (
                  <g key={n}>
                    <rect x={80 + col * 40} y={top ? 18 : 90} width="30" height="30" strokeWidth="1.5" fill="var(--c-surface)" />
                    <text x={95 + col * 40} y={top ? 37 : 109} textAnchor="middle" fontSize="11" fill="currentColor" stroke="none">{n}</text>
                  </g>
                );
              })}
              <rect x="72" y="56" width="212" height="28" strokeWidth="1.5" strokeDasharray="4 3" />
              <rect x="300" y="18" width="84" height="104" strokeWidth="1.5" />
              <text x="342" y="72" textAnchor="middle" fontSize="9" fill="currentColor" stroke="none">{m.galley}</text>
            </svg>
          </figure>
        </div>
      </section>
      <section className="section">
        <div className="container">
          <Eyebrow>{m.onBoard}</Eyebrow>
          <ul className="cols-3" style={{ listStyle: 'none', padding: 0, marginBlockStart: '1.5rem' }}>
            {m.amenities.map((a) => (
              <li key={a.t} className="box box--pad">
                <h3 className="heading">{a.t}</h3>
                <p className="muted">{a.d}</p>
              </li>
            ))}
          </ul>
          <div className="cols-3" style={{ marginBlockStart: '2rem' }}>
            {['galley-stairs', 'bus-nook', 'bus-dusk'].map((id) => (
              <div key={id} className="ph ph--portrait zoom"><Media id={id} sizes="(min-width: 1024px) 30vw, 100vw" /></div>
            ))}
          </div>
        </div>
      </section>
      <Cta title={m.ctaTitle} />
      <div style={{ blockSize: '6rem' }} />
    </>
  );
}

/* ----------------------------------------------------------------- about */
export function AboutPage({ m }: { m: Site['about'] }) {
  return (
    <>
      <PageHead kicker={m.kicker} title={m.title}>
        <div className="split split--center">
          <div className="stack">
            <p className="lead">{m.lead1}</p>
            <p className="lead">{m.lead2}</p>
          </div>
          <figure className="plate plate--blue" style={{ margin: 0 }}>
            <div className="plate__ph" style={{ aspectRatio: '4 / 5' }}><Media id="bus-snow" alt={m.portraitAlt} priority sizes="(min-width: 1024px) 40vw, 95vw" /></div>
            <figcaption className="plate__cap"><span>{m.portraitCap}</span></figcaption>
          </figure>
        </div>
      </PageHead>
      <div className="container">
        <dl className="cols-4">
          {m.facts.map((f) => (
            <div key={f.k} className="box box--pad"><dt className="mono muted">{f.k}</dt><dd className="heading">{f.v}</dd></div>
          ))}
        </dl>
      </div>
      <section className="section">
        <div className="container stack--lg stack">
          <div className="stack--sm stack"><Eyebrow>{m.storyKicker}</Eyebrow><h2 className="display-3"><Rich text={m.storyTitle} /></h2></div>
          <ol className="cols-2" style={{ listStyle: 'none', padding: 0 }}>
            {m.chapters.map((c, i) => (
              <li key={c.when} className="box box--pad-lg stack--sm stack" style={{ padding: '1.75rem' }}>
                <p className="mono muted">{String(i + 1).padStart(2, '0')} · {c.when}</p>
                <h3 className="heading">{c.t}</h3>
                <p>{c.d}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>
      <section className="section">
        <div className="container">
          <blockquote className="box box--blue blue-block display-3" style={{ padding: 'clamp(2rem, 1rem + 4vw, 5rem)', margin: 0 }}>
            <Rich text={m.quote} />
            <footer className="mono" style={{ marginBlockStart: '1.5rem' }}>{m.quoteBy}</footer>
          </blockquote>
        </div>
      </section>
      <section className="section">
        <div className="container stack--lg stack">
          <div className="stack--sm stack"><Eyebrow>{m.workKicker}</Eyebrow><h2 className="display-3"><Rich text={m.workTitle} /></h2></div>
          <ul className="cols-2" style={{ listStyle: 'none', padding: 0 }}>
            {m.promises.map((p) => (
              <li key={p.t} className="box box--pad"><h3 className="heading">{p.t}</h3><p className="muted">{p.d}</p></li>
            ))}
          </ul>
        </div>
      </section>
      <section className="section">
        <div className="container split split--center">
          <div className="stack--sm stack"><Eyebrow>{m.dayKicker}</Eyebrow><h2 className="display-3"><Rich text={m.dayTitle} /></h2></div>
          <ol className="stack" style={{ listStyle: 'none', padding: 0 }}>
            {m.day.map((d) => (
              <li key={d.time} style={{ display: 'grid', gridTemplateColumns: '5rem 1fr', gap: '1rem', borderBlockEnd: '1px solid var(--c-line)', paddingBlockEnd: '1rem' }}>
                <span className="mono" style={{ color: 'var(--c-accent-text)' }}>{d.time}</span>
                <div><b>{d.t}</b><p className="muted small">{d.d}</p></div>
              </li>
            ))}
          </ol>
        </div>
      </section>
      <section className="section">
        <div className="container split split--center">
          <div className="ph ph--land ph--hard"><Media id="campfire-rock" alt={m.eveningAlt} sizes="(min-width: 1024px) 45vw, 95vw" /></div>
          <div className="stack">
            <Eyebrow>{m.workshopKicker}</Eyebrow>
            <h2 className="display-3"><Rich text={m.workshopTitle} /></h2>
            <p className="lead">{m.workshopLead}</p>
            <p className="mono muted">{m.eveningCap}</p>
            <div><Button href="/journal/laying-the-floor" variant="ink">{m.workshopKicker.split(' / ')[1]}</Button></div>
          </div>
        </div>
      </section>
      <section className="section">
        <div className="container">
          <div className="box box--blue blue-block split split--center" style={{ padding: 'clamp(2rem, 1rem + 4vw, 5rem)' }}>
            <h2 className="display-3"><Rich text={m.ctaTitle} /></h2>
            <div className="inline">
              <Button href="/journeys" variant="lime">Journeys</Button>
              <Button href={whatsappLink(m.waText)} variant="ghost">{m.ctaWa}</Button>
            </div>
          </div>
        </div>
      </section>
      <div style={{ blockSize: '6rem' }} />
    </>
  );
}

/* ------------------------------------------------------------------- faq */
export function FaqPage({ m }: { m: Site['faq'] }) {
  const { t } = useI18n();
  return (
    <>
      <PageHead kicker={m.kicker} title={m.title} lead={m.lead} />
      <div className="container split split--aside" style={{ paddingBlockStart: '1rem' }}>
        <div className="stack--sm stack">
          {m.items.map((it) => (
            <details key={it.q} className="box box--pad" style={{ padding: '1.25rem 1.5rem' }}>
              <summary className="heading" style={{ cursor: 'pointer' }}>{it.q}</summary>
              <p style={{ marginBlockStart: '0.75rem' }}>{it.a}</p>
            </details>
          ))}
        </div>
        <aside className="box box--soft box--pad-lg stack" style={{ padding: '1.75rem' }}>
          <h2 className="heading">{m.stillTitle}</h2>
          <p className="muted">{m.stillText}</p>
          <Button href="/contact" block>{t.btn.contact}</Button>
          <Button href={whatsappLink('Hello')} variant="ghost" block>{t.btn.whatsapp}</Button>
        </aside>
      </div>
      <div style={{ blockSize: '6rem' }} />
    </>
  );
}

/* --------------------------------------------------------------- journal */
export function JournalList({ m }: { m: Site['journal'] }) {
  const { locale } = useI18n();
  const [cat, setCat] = useState<'all' | (typeof posts)[number]['category']>('all');
  const shown = posts.filter((p) => cat === 'all' || p.category === cat);
  const cats = ['all', 'build', 'story', 'bus', 'photography'] as const;
  return (
    <>
      <PageHead kicker={m.kicker} title={m.title} lead={m.lead} />
      <div className="container stack--lg stack">
        <div className="chips" role="group" aria-label={m.kicker}>
          {cats.map((c) => (
            <button key={c} type="button" className="chip" aria-pressed={cat === c} onClick={() => setCat(c)}>{m.filters[c]}</button>
          ))}
        </div>
        <ul className="cols-2" style={{ listStyle: 'none', padding: 0 }}>
          {shown.map((p) => {
            const post = m.posts[p.slug as keyof typeof m.posts];
            return (
              <li key={p.slug} className="box stack" style={{ padding: 0 }}>
                <LocLink href={`/journal/${p.slug}`} className="ph ph--land zoom" aria-label={post.title} style={{ border: 0 }}>
                  <Media id={p.cover} sizes="(min-width: 1024px) 45vw, 95vw" />
                </LocLink>
                <div className="stack--sm stack" style={{ padding: '0 1.5rem 1.5rem' }}>
                  <div className="inline"><Badge tone="lime">{m.filters[p.category]}</Badge><span className="mono muted">{formatDate(p.date, locale, 'long')} · {fmt(m.minRead, { n: p.minutes })}</span></div>
                  <h2 className="title">{post.title}</h2>
                  <p className="muted">{post.excerpt}</p>
                  <LocLink href={`/journal/${p.slug}`} className="link-underline">{m.read}</LocLink>
                </div>
              </li>
            );
          })}
        </ul>
      </div>
      <div style={{ blockSize: '6rem' }} />
    </>
  );
}

export function JournalPost({ m, slug }: { m: Site['journal']; slug: string }) {
  const { locale } = useI18n();
  const meta = posts.find((p) => p.slug === slug)!;
  const idx = posts.findIndex((p) => p.slug === slug);
  const post = m.posts[slug as keyof typeof m.posts];
  const prev = posts[idx + 1];
  const next = posts[idx - 1];
  const headings = post.blocks.map((b, i) => (b.t === 'h' ? i : -1)).filter((i) => i >= 0);
  return (
    <>
      <PageHead kicker={`${m.filters[meta.category]} · ${formatDate(meta.date, locale, 'long')} · ${fmt(m.minRead, { n: meta.minutes })}`} title={post.title} lead={post.excerpt} />
      <div className="container split split--aside" style={{ paddingBlockStart: '2rem' }}>
        <article className="prose stack">
          {post.blocks.map((b, i) => {
            if (b.t === 'h') {
              return <h2 key={i} id={`s${headings.indexOf(i) + 1}`}>{b.v}</h2>;
            }
            if (b.t === 'q') return <blockquote key={i} className="title box box--highlight box--pad" style={{ margin: 0 }}>{b.v}</blockquote>;
            if (b.t === 'f') return (
              <figure key={i} style={{ margin: 0 }}>
                <div className="ph ph--land"><Media id={b.photo} sizes="(min-width: 1024px) 55vw, 95vw" /></div>
                <figcaption className="mono muted" style={{ marginBlockStart: '0.5rem' }}>{b.v}</figcaption>
              </figure>
            );
            return <p key={i}>{b.v}</p>;
          })}
        </article>
        <aside className="stack" style={{ position: 'sticky', insetBlockStart: 'calc(var(--header-h) + 1rem)' }}>
          <div className="box box--pad">
            <p className="mono muted">{m.inPost}</p>
            <ol style={{ paddingInlineStart: '1.25rem', marginBlockStart: '0.75rem' }}>
              {post.toc.map((x, i) => <li key={x}><a href={`#s${i + 1}`} className="link-underline">{x}</a></li>)}
            </ol>
          </div>
        </aside>
      </div>
      <div className="container row-between" style={{ marginBlockStart: '4rem', paddingBlockEnd: '6rem' }}>
        {prev ? <LocLink href={`/journal/${prev.slug}`} className="link-underline">← {m.prev}: {m.posts[prev.slug as keyof typeof m.posts].title}</LocLink> : <span />}
        {next ? <LocLink href={`/journal/${next.slug}`} className="link-underline">{m.next}: {m.posts[next.slug as keyof typeof m.posts].title} →</LocLink> : <span />}
      </div>
    </>
  );
}
