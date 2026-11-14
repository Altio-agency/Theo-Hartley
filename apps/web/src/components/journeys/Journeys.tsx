'use client';

import { useRouter } from 'next/navigation';
import { useMemo, useState } from 'react';
import { brand } from '@/data/brand.config';
import { journeys as allJourneys } from '@/data/journeys';
import { fmt, type Messages } from '@/i18n';
import { dateRange, formatDate } from '@/lib/format';
import { pathFor, useFormatMoney, useI18n } from '@/lib/i18n-client';
import { currentUser, limitFor, seatsFor, takenSeats, useDemo } from '@/lib/store';
import type { Journey, Kind } from '@/lib/types';
import { Badge, Button, Eyebrow, Kv, LocLink, Media, Rich } from '@/components/ui/Primitives';
import { priceBooking } from '@/lib/booking/pricing';
import { PageHead } from '@/components/ui/PageHead';

type ItemsCopy = Messages['journeys']['items'];
const copyOf = (items: ItemsCopy, slug: string) => items[slug as keyof ItemsCopy];

function Meter({ left, total }: { left: number; total: number }) {
  return (
    <span className="seats" aria-hidden="true">
      {Array.from({ length: total }, (_, i) => (
        <span key={i} className={`seat ${i >= total - left ? 'seat--free' : ''}`} />
      ))}
    </span>
  );
}

/* ----------------------------------------------------------------- list */
export function JourneysList({ list, items }: { list: Messages['journeys']['list']; items: ItemsCopy }) {
  const { t, locale } = useI18n();
  const demo = useDemo();
  const money = useFormatMoney();
  const [month, setMonth] = useState('all');
  const visible = allJourneys.filter((j) => j.status === 'open' || j.status === 'full');
  const months = useMemo(() => Array.from(new Set(visible.map((j) => j.start.slice(0, 7)))), [visible]);
  const shown = month === 'all' ? visible : visible.filter((j) => j.start.startsWith(month));
  const soon = allJourneys.find((j) => j.status === 'draft');

  return (
    <>
      <PageHead kicker={fmt(list.kicker, { n: visible.length })} title={list.title} lead={list.lead} />
      <section className="section--flush">
        <div className="container" style={{ paddingBlockStart: '2.5rem' }}>
          <div className="chips" role="group" aria-label={list.allMonths}>
            <button type="button" className="chip" aria-pressed={month === 'all'} onClick={() => setMonth('all')}>
              {list.allMonths}
            </button>
            {months.map((m) => (
              <button key={m} type="button" className="chip" aria-pressed={month === m} onClick={() => setMonth(m)}>
                {formatDate(`${m}-15T12:00:00Z`, locale, 'monthYear')}
              </button>
            ))}
          </div>
          <ul className="stack--lg stack" style={{ listStyle: 'none', padding: 0, marginBlockStart: '2.5rem' }}>
            {shown.map((j) => {
              const c = copyOf(items, j.slug);
              const s = seatsFor(demo, j.slug);
              return (
                <li key={j.slug} className="box split split--center" style={{ padding: 0 }}>
                  <div className="ph zoom" style={{ aspectRatio: '3 / 2', border: 0 }}>
                    <Media id={j.cover} sizes="(min-width: 1024px) 45vw, 100vw" />
                  </div>
                  <div className="stack box--pad-lg" style={{ padding: '2rem' }}>
                    <div className="inline">
                      <Badge tone="lime">{dateRange(j.start, j.end, locale)}</Badge>
                      <Badge tone={j.status === 'full' ? 'danger' : undefined}>{t.status[j.status]}</Badge>
                    </div>
                    <h2 className="title">{c.title}</h2>
                    <p className="muted">{c.tagline}</p>
                    <p className="mono muted">{j.towns.join(' · ')}</p>
                    <div className="kv-list">
                      <Kv k={list.length}>{fmt(t.units.days, { n: j.days })}</Kv>
                      <Kv k={list.distance}>{fmt(t.units.km, { n: j.km })}</Kv>
                      <Kv k={list.group}>{fmt(t.units.seatsLeft, { n: s.seats, total: j.seats })}</Kv>
                      <Kv k={list.ownVehicle}>{fmt(t.units.left, { n: s.own })}</Kv>
                    </div>
                    <Meter left={s.seats} total={j.seats} />
                    <div className="row-between" style={{ alignItems: 'center' }}>
                      <p className="title">
                        {money(j.price)} <span className="mono muted">{t.units.perSeat}</span>
                      </p>
                      <Button href={`/journeys/${j.slug}`}>{t.btn.viewDetails}</Button>
                    </div>
                  </div>
                </li>
              );
            })}
            {soon && (
              <li className="box box--dashed box--pad" style={{ padding: '2rem' }}>
                <div className="row-between" style={{ alignItems: 'center' }}>
                  <div>
                    <p className="mono muted">{list.opensSoon}</p>
                    <h2 className="title">{list.soonTitle}</h2>
                    <p className="muted">{list.soonNote}</p>
                  </div>
                  <Badge tone="mute">{list.opensSoon}</Badge>
                </div>
              </li>
            )}
          </ul>
          <p className="mono muted" style={{ marginBlockStart: '2rem', maxWidth: '56rem' }}>
            {fmt(list.rule, { price: money(allJourneys[0].ownPrice) })}
          </p>
        </div>
      </section>
      <div style={{ blockSize: '6rem' }} />
    </>
  );
}

/* --------------------------------------------------------------- detail */
export function JourneyDetail({ journey: j, m }: { journey: Journey; m: Messages['journeys'] }) {
  const { t, locale } = useI18n();
  const router = useRouter();
  const demo = useDemo();
  const money = useFormatMoney();
  const c = copyOf(m.items, j.slug);
  const d = m.detail;
  const [kind, setKind] = useState<Kind>('seat');
  const [party, setParty] = useState(1);
  const [seat, setSeat] = useState<number | null>(null);
  const [error, setError] = useState('');
  const left = seatsFor(demo, j.slug);
  const taken = takenSeats(demo, j.slug);
  const user = currentUser(demo);
  const limit = limitFor(demo, user?.id ?? null);
  const price = priceBooking(j, kind, party);
  const bookable = j.status === 'open';
  const cap = kind === 'seat' ? left.seats : left.own;
  const full = bookable && left.seats === 0 && left.own === 0;

  const submit = () => {
    setError('');
    if (!bookable) return setError(d.notOpen);
    if (kind === 'seat' && seat === null) return setError(d.pickSeat);
    if (party > cap) return setError(m.book.noSeats);
    const q = new URLSearchParams({ journey: j.slug, kind, party: String(party) });
    if (seat !== null && kind === 'seat') q.set('seat', String(seat));
    router.push(`${pathFor(locale, '/book')}?${q.toString()}`);
  };

  // seat grid: 4 per row with an aisle after the second column, seat 1 at the front
  const rows = Array.from({ length: Math.ceil(j.seats / 4) }, (_, r) => [1, 2, 3, 4].map((k) => r * 4 + k).filter((n) => n <= j.seats));

  return (
    <>
      <PageHead
        kicker={
          <>
            <LocLink href="/journeys">{d.breadcrumb}</LocLink> / {c.title}
          </>
        }
        title={c.title}
        lead={c.tagline}
      >
        <p className="mono muted">{dateRange(j.start, j.end, locale)} · {j.towns.join(' · ')}</p>
      </PageHead>
      <div className="container" style={{ paddingBlockStart: '3rem' }}>
        <div className="split split--aside">
          <div className="stack--lg stack">
            <div className="ph ph--wide ph--hard">
              <Media id={j.cover} priority sizes="(min-width: 1024px) 60vw, 100vw" />
            </div>
            <div className="cols-4">
              <div className="box box--pad"><p className="mono muted">{d.length}</p><p className="title">{fmt(t.units.days, { n: j.days })}</p></div>
              <div className="box box--pad"><p className="mono muted">{d.distance}</p><p className="title">{fmt(t.units.km, { n: j.km })}</p></div>
              <div className="box box--pad"><p className="mono muted">{d.group}</p><p className="title">{fmt(t.units.max, { n: j.seats })}</p></div>
              <div className="box box--pad"><p className="mono muted">{d.pace}</p><p className="title">{d.paceValue}</p></div>
            </div>
            <section aria-labelledby="dbd">
              <h2 id="dbd" className="display-3"><Rich text={d.dayByDay} /></h2>
              <ol className="stack" style={{ listStyle: 'none', padding: 0, marginBlockStart: '2rem' }}>
                {j.stops.map((s, i) => {
                  const text = c.stops[i] ?? c.stops[c.stops.length - 1];
                  return (
                    <li key={s.day} className="box box--pad" style={{ display: 'grid', gridTemplateColumns: 'minmax(0,7rem) minmax(0,1fr)', gap: '1.5rem', alignItems: 'start' }}>
                      <div className="ph" style={{ aspectRatio: '1 / 1' }}>
                        <Media id={s.photo} sizes="7rem" />
                      </div>
                      <div>
                        <p className="mono muted">
                          {s.day} {s.rest ? `· ${d.restDay}` : `· ${fmt(t.units.km, { n: s.km })}`}
                        </p>
                        <h3 className="heading">{text.t}</h3>
                        <p className="muted">{text.d}</p>
                      </div>
                    </li>
                  );
                })}
              </ol>
            </section>
            <div className="cols-2">
              <div className="box box--pad">
                <h2 className="heading">{d.included}</h2>
                <ul className="stack--sm stack" style={{ paddingInlineStart: '1.25rem', marginBlockStart: '1rem' }}>
                  {d.includedItems.map((x) => <li key={x}>{x}</li>)}
                </ul>
              </div>
              <div className="box box--pad">
                <h2 className="heading">{d.notIncluded}</h2>
                <ul className="stack--sm stack" style={{ paddingInlineStart: '1.25rem', marginBlockStart: '1rem' }}>
                  {d.notIncludedItems.map((x) => <li key={x}>{x}</li>)}
                </ul>
              </div>
            </div>
            <section>
              <Eyebrow>{d.plates}</Eyebrow>
              <div className="cols-4" style={{ marginBlockStart: '1rem' }}>
                {j.plates.map((p) => (
                  <div key={p} className="ph ph--portrait zoom"><Media id={p} sizes="(min-width: 1024px) 15vw, 45vw" /></div>
                ))}
              </div>
            </section>
          </div>

          <aside className="box box--pad-lg stack" style={{ position: 'sticky', insetBlockStart: 'calc(var(--header-h) + 1rem)', padding: '1.75rem' }} aria-label={t.btn.holdSeat}>
            {full ? (
              <>
                <h2 className="heading">{d.full}</h2>
                <p className="muted">{d.fullNote}</p>
                <Button href="/contact" block>{t.btn.contact}</Button>
              </>
            ) : (
              <>
                <fieldset className="stack--sm stack" style={{ border: 0, padding: 0, margin: 0 }}>
                  <legend className="sr-only">{d.travellers}</legend>
                  <label className="radio-card">
                    <input type="radio" name="kind" checked={kind === 'seat'} onChange={() => { setKind('seat'); setParty((p) => Math.min(p, left.seats || 1)); }} disabled={left.seats === 0} />
                    <span className="radio-card__body">
                      <span className="radio-card__title">{d.onBus}</span>
                      <span className="hint" style={{ display: 'block' }}>{fmt(d.onBusSub, { total: j.seats, left: left.seats })}</span>
                    </span>
                    <span className="radio-card__price">{money(j.price)}</span>
                  </label>
                  <label className="radio-card">
                    <input type="radio" name="kind" checked={kind === 'own_vehicle'} onChange={() => { setKind('own_vehicle'); setSeat(null); setParty((p) => Math.min(p, left.own || 1)); }} disabled={left.own === 0} />
                    <span className="radio-card__body">
                      <span className="radio-card__title">{d.ownVehicle}</span>
                      <span className="hint" style={{ display: 'block' }}>{fmt(d.ownSub, { left: left.own })}</span>
                    </span>
                    <span className="radio-card__price">{money(j.ownPrice)}</span>
                  </label>
                </fieldset>

                {kind === 'seat' && (
                  <div>
                    <p className="mono muted">{d.chooseSeat}</p>
                    <div role="group" aria-label={d.chooseSeat} style={{ display: 'grid', gap: '6px', marginBlockStart: '0.75rem', maxWidth: '16rem' }}>
                      <p className="mono muted" style={{ textAlign: 'center' }}>{d.front}</p>
                      {rows.map((r, ri) => (
                        <div key={ri} style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 0.5fr 1fr 1fr', gap: '6px' }}>
                          {r.slice(0, 2).map((n) => <SeatButton key={n} n={n} taken={taken.includes(n)} mine={seat === n} onPick={() => setSeat(n)} label={`${n}`} />)}
                          <span aria-hidden="true" />
                          {r.slice(2).map((n) => <SeatButton key={n} n={n} taken={taken.includes(n)} mine={seat === n} onPick={() => setSeat(n)} label={`${n}`} />)}
                        </div>
                      ))}
                    </div>
                    <p className="hint" style={{ marginBlockStart: '0.5rem' }}>
                      <span className="seat seat--free" /> {d.free} · <span className="seat" /> {d.taken} · <span className="seat seat--mine" /> {d.yours}
                    </p>
                  </div>
                )}

                <label className="field">
                  <span className="field__label">{d.travellers}</span>
                  <select className="input" value={party} onChange={(e) => setParty(Number(e.target.value))}>
                    {Array.from({ length: Math.max(1, Math.min(brand.booking.maxParty, cap)) }, (_, i) => i + 1).map((n) => (
                      <option key={n} value={n}>{n === 1 ? t.units.person : fmt(t.units.people, { n })}</option>
                    ))}
                  </select>
                </label>

                <div>
                  <Kv k={fmt(d.line, { n: party, price: money(price.unit) })}>{money(price.total)}</Kv>
                  <Kv k={fmt(d.depositNow, { pct: brand.booking.depositPercent })}><b>{money(price.deposit)}</b></Kv>
                </div>
                {user && <p className="hint">{fmt(d.signedLimit, { n: limit.active, max: limit.max })}</p>}
                {!user && <p className="hint">{d.guestHint}</p>}
                {error && <p className="field__error" role="alert">{error}</p>}
                <Button onClick={submit} block disabled={!bookable}>{d.holdThis}</Button>
                <p className="hint">{fmt(d.holdNote, { h: brand.booking.holdHours })}</p>
              </>
            )}
          </aside>
        </div>
      </div>
      <div style={{ blockSize: '6rem' }} />
    </>
  );
}

function SeatButton({ n, taken, mine, onPick, label }: { n: number; taken: boolean; mine: boolean; onPick: () => void; label: string }) {
  return (
    <button
      type="button"
      disabled={taken}
      aria-pressed={mine}
      aria-label={`${label}${taken ? ' (taken)' : ''}`}
      onClick={onPick}
      className="chip"
      style={{
        minHeight: '2.75rem',
        minWidth: 0,
        justifyContent: 'center',
        padding: 0,
        background: mine ? 'var(--c-text)' : taken ? 'var(--c-line)' : 'var(--c-surface)',
        color: mine ? 'var(--c-page)' : taken ? 'var(--c-muted)' : 'var(--c-text)',
        borderColor: taken ? 'var(--c-line)' : undefined,
        cursor: taken ? 'not-allowed' : 'pointer',
      }}
    >
      {n}
    </button>
  );
}
