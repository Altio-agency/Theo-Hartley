'use client';

import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useState, type FormEvent } from 'react';
import { brand } from '@/data/brand.config';
import { getJourney } from '@/data/journeys';
import { fmt, type Messages } from '@/i18n';
import { priceBooking } from '@/lib/booking/pricing';
import { dateRange, formatDate, pad2, splitRemaining, whatsappLink } from '@/lib/format';
import { pathFor, useFormatMoney, useI18n } from '@/lib/i18n-client';
import { cancelBooking, createHold, currentUser, getBooking, limitFor, useDemo } from '@/lib/store';
import type { Kind, Traveller } from '@/lib/types';
import { CheckField, SelectField, TextAreaField, TextField } from '@/components/ui/Fields';
import { PageHead } from '@/components/ui/PageHead';
import { Badge, Button, Kv, LocLink, Media, Steps } from '@/components/ui/Primitives';

type Props = { m: Messages['journeys']; items: Messages['journeys']['items']; countries: string[] };

const empty: Traveller = { firstName: '', lastName: '', email: '', whatsapp: '', nationality: '', emergencyName: '', emergencyPhone: '', dietary: '', notes: '' };

/* ------------------------------------------------------------ details step */
export function BookingDetails({ m, items, countries }: Props) {
  const { t, locale } = useI18n();
  const router = useRouter();
  const params = useSearchParams();
  const demo = useDemo();
  const money = useFormatMoney();
  const user = currentUser(demo);
  const slug = params.get('journey') ?? '';
  const kind: Kind = params.get('kind') === 'own_vehicle' ? 'own_vehicle' : 'seat';
  const party = Math.min(brand.booking.maxParty, Math.max(1, Number(params.get('party')) || 1));
  const seat = Number(params.get('seat')) || undefined;
  const journey = getJourney(slug);
  const [form, setForm] = useState<Traveller>(empty);
  const [agree, setAgree] = useState({ a: false, b: false, c: false });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState('');

  useEffect(() => {
    if (user) setForm((f) => (f.email ? f : { ...f, firstName: user.firstName, lastName: user.lastName, email: user.email, whatsapp: user.whatsapp }));
  }, [user]);

  const b = m.book;
  if (!journey) {
    return <PageHead kicker={b.seoTitle} title={m.hold.notFound} />;
  }
  const copy = items[journey.slug as keyof typeof items];
  const price = priceBooking(journey, kind, party);
  const limit = limitFor(demo, user?.id ?? null);
  const set = (k: keyof Traveller) => (e: { target: { value: string } }) => setForm((f) => ({ ...f, [k]: e.target.value }));

  if (!user) {
    return (
      <>
        <PageHead kicker={<Steps items={b.steps} current={1} />} title={b.title} />
        <div className="container">
          <div className="box box--pad-lg stack" style={{ padding: '2rem', maxWidth: '36rem' }}>
            <p className="lead">{b.needSignIn}</p>
            <div className="inline">
              <Button href={`/account/sign-in?next=${encodeURIComponent(`/book?${params.toString()}`)}`}>{b.signIn}</Button>
              <Button href="/account/sign-up" variant="ghost">{b.createAccount}</Button>
            </div>
          </div>
        </div>
        <div style={{ blockSize: '6rem' }} />
      </>
    );
  }

  const blocked = limit.state !== 'ok';
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const next: Record<string, string> = {};
    if (!form.firstName.trim()) next.firstName = t.forms.required;
    if (!form.lastName.trim()) next.lastName = t.forms.required;
    if (!/.+@.+\..+/.test(form.email)) next.email = t.forms.email;
    if (form.whatsapp.replace(/\D/g, '').length < 7) next.whatsapp = t.forms.phone;
    if (!form.nationality) next.nationality = t.forms.required;
    if (!form.emergencyName.trim()) next.emergencyName = t.forms.required;
    if (form.emergencyPhone.replace(/\D/g, '').length < 7) next.emergencyPhone = t.forms.phone;
    if (!agree.a) next.a = t.forms.terms;
    if (!agree.b) next.b = t.forms.terms;
    if (!agree.c) next.c = t.forms.terms;
    setErrors(next);
    setFormError('');
    if (Object.keys(next).length > 0) return;
    const res = createHold({ slug: journey.slug, kind, party, seat, traveller: form });
    if (!res.ok) {
      setFormError(res.error === 'just_taken' ? b.justTaken : res.error === 'no_seats' ? b.noSeats : res.error === 'cool_off' ? fmt(b.coolOff, { after: brand.booking.breakAfter, date: limit.canBookAfter ? formatDate(limit.canBookAfter, locale, 'long') : '' }) : res.error === 'at_limit' ? fmt(b.atLimit, { max: limit.max }) : b.needSignIn);
      return;
    }
    router.push(`${pathFor(locale, '/booking')}?ref=${encodeURIComponent(res.value.ref)}`);
  };

  return (
    <>
      <PageHead kicker={<Steps items={b.steps} current={1} />} title={b.title} />
      <div className="container">
        <div className="split split--aside">
          <form onSubmit={submit} noValidate className="stack--lg stack">
            <fieldset className="stack" style={{ border: 0, padding: 0, margin: 0 }}>
              <legend className="heading">{b.lead}</legend>
              <div className="form-grid form-grid--2">
                <TextField label={b.first} value={form.firstName} onChange={set('firstName')} error={errors.firstName} autoComplete="given-name" />
                <TextField label={b.last} value={form.lastName} onChange={set('lastName')} error={errors.lastName} autoComplete="family-name" />
              </div>
              <div className="form-grid form-grid--2">
                <TextField label={b.email} hint={b.emailHint} type="email" inputMode="email" value={form.email} onChange={set('email')} error={errors.email} autoComplete="email" />
                <TextField label={b.whatsapp} type="tel" inputMode="tel" value={form.whatsapp} onChange={set('whatsapp')} error={errors.whatsapp} autoComplete="tel" />
              </div>
              <SelectField label={b.nationality} value={form.nationality} onChange={set('nationality')} error={errors.nationality} autoComplete="country-name">
                <option value="" />
                {countries.map((c) => <option key={c} value={c}>{c}</option>)}
              </SelectField>
            </fieldset>
            <fieldset className="stack" style={{ border: 0, padding: 0, margin: 0 }}>
              <legend className="heading">{b.practical}</legend>
              <div className="form-grid form-grid--2">
                <TextField label={b.emName} value={form.emergencyName} onChange={set('emergencyName')} error={errors.emergencyName} />
                <TextField label={b.emPhone} type="tel" inputMode="tel" value={form.emergencyPhone} onChange={set('emergencyPhone')} error={errors.emergencyPhone} />
              </div>
              <TextField label={b.diet} value={form.dietary} onChange={set('dietary')} />
              <TextAreaField label={b.notes} placeholder={b.notesPh} rows={4} value={form.notes} onChange={set('notes')} />
            </fieldset>
            <fieldset className="stack--sm stack" style={{ border: 0, padding: 0, margin: 0 }}>
              <legend className="heading">{b.before}</legend>
              <CheckField label={b.t1} checked={agree.a} onChange={(e) => setAgree({ ...agree, a: e.target.checked })} error={errors.a} />
              <CheckField label={b.t2} checked={agree.b} onChange={(e) => setAgree({ ...agree, b: e.target.checked })} error={errors.b} />
              <CheckField label={b.t3} checked={agree.c} onChange={(e) => setAgree({ ...agree, c: e.target.checked })} error={errors.c} />
            </fieldset>
            {(blocked || formError) && (
              <p className="notice" role="alert">
                {formError || (limit.state === 'cool_off' ? fmt(b.coolOff, { after: brand.booking.breakAfter, date: limit.canBookAfter ? formatDate(limit.canBookAfter, locale, 'long') : '' }) : fmt(b.atLimit, { max: limit.max }))}
              </p>
            )}
            <div className="inline">
              <Button type="submit" disabled={blocked}>{b.submit}</Button>
              <LocLink href={`/journeys/${journey.slug}`} className="link-underline">{b.back}</LocLink>
            </div>
          </form>

          <aside className="stack" style={{ position: 'sticky', insetBlockStart: 'calc(var(--header-h) + 1rem)' }}>
            <div className="box">
              <div className="ph ph--wide" style={{ border: 0 }}><Media id={journey.cover} sizes="28rem" /></div>
              <div className="stack--sm stack" style={{ padding: '1.5rem' }}>
                <p className="mono muted">{b.yourJourney}</p>
                <h2 className="heading">{copy.title}</h2>
                <p className="muted">{dateRange(journey.start, journey.end, locale)} · {b.kind[kind]}{seat ? ` · ${seat}` : ''}</p>
                <Kv k={fmt(b.line, { n: party, price: money(price.unit) })}>{money(price.total)}</Kv>
                <Kv k={fmt(b.depositNow, { pct: brand.booking.depositPercent })}><b>{money(price.deposit)}</b></Kv>
                <Kv k={fmt(b.balance, { d: brand.booking.balanceDueDays })}>{money(price.balance)}</Kv>
              </div>
            </div>
            <div className="box box--soft box--pad stack--sm stack" style={{ padding: '1.25rem' }}>
              <p className="mono">{b.limitTitle}</p>
              <div className="bar" aria-hidden="true"><i style={{ inlineSize: `${Math.min(100, ((limit.active + 1) / limit.max) * 100)}%` }} /></div>
              <p className="small muted">{fmt(b.limitOk, { n: Math.min(limit.active + 1, limit.max), max: limit.max, after: brand.booking.breakAfter, months: brand.booking.breakMonths })}</p>
            </div>
          </aside>
        </div>
      </div>
      <div style={{ blockSize: '6rem' }} />
    </>
  );
}

/* ------------------------------------------------------------- hold page */
function Countdown({ until, labels }: { until: string; labels: { hours: string; minutes: string; seconds: string } }) {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    setNow(Date.now());
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);
  const { h, m, s } = splitRemaining(now === null ? 0 : new Date(until).getTime() - now);
  return (
    <div className="inline" role="timer" aria-live="off">
      {[{ v: h, l: labels.hours }, { v: m, l: labels.minutes }, { v: s, l: labels.seconds }].map((x) => (
        <div key={x.l} className="box box--pad" style={{ minInlineSize: '6rem', textAlign: 'center' }}>
          <span className="display-3 tabular">{pad2(x.v)}</span>
          <span className="mono muted" style={{ display: 'block' }}>{x.l}</span>
        </div>
      ))}
    </div>
  );
}

export function HoldView({ m, items }: { m: Messages['journeys']; items: Messages['journeys']['items'] }) {
  const { t, locale } = useI18n();
  const params = useSearchParams();
  const demo = useDemo();
  const money = useFormatMoney();
  const ref = params.get('ref') ?? '';
  const booking = getBooking(demo, ref);
  const h = m.hold;
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  if (!mounted) return <PageHead kicker={h.seoTitle} title="…" />;
  if (!booking) {
    return (
      <>
        <PageHead kicker={h.seoTitle} title={h.notFound} />
        <div className="container" style={{ paddingBlockEnd: '6rem' }}><Button href="/journeys">{t.btn.bookJourney}</Button></div>
      </>
    );
  }
  const journey = getJourney(booking.journey)!;
  const copy = items[journey.slug as keyof typeof items];
  const expired = booking.status === 'expired' || (booking.status === 'held' && !!booking.holdExpiresAt && new Date(booking.holdExpiresAt).getTime() <= Date.now());
  const confirmed = booking.status === 'confirmed';
  const wa = whatsappLink(fmt(h.waText, { ref: booking.ref }));
  const title = confirmed ? h.confirmedTitle : expired ? h.expiredTitle : h.title;

  return (
    <>
      <PageHead kicker={<Steps items={h.steps} current={confirmed ? 3 : 2} />} title={title} lead={confirmed ? h.confirmedNote : expired ? h.expiredNote : fmt(h.lead, { what: booking.kind === 'seat' ? h.held : h.ownHeld, h: brand.booking.holdHours })}>
        <p className="inline"><Badge tone="lime">{fmt(h.ref, { ref: booking.ref })}</Badge> <span className="muted">{copy.title} · {dateRange(journey.start, journey.end, locale)}</span></p>
      </PageHead>
      <div className="container">
        <div className="split split--wide-left">
          <div className="stack--lg stack">
            {booking.status === 'held' && !expired && booking.holdExpiresAt && (
              <section className="stack">
                <p className="mono muted">{h.timeLeft}</p>
                <Countdown until={booking.holdExpiresAt} labels={{ hours: h.hours, minutes: h.minutes, seconds: h.seconds }} />
                <p className="muted small">{h.expiry}</p>
              </section>
            )}
            <section className="box box--pad-lg stack" style={{ padding: '2rem' }}>
              <h2 className="heading">{h.howPay}</h2>
              <p className="muted">{h.howPayHint}</p>
              <Kv k={h.amount}><b>{money(booking.deposit)}</b></Kv>
              <Kv k={h.account}>{brand.legalName}</Kv>
              <Kv k={h.iban}>[IBAN]</Kv>
              <Kv k={h.reference}>{booking.ref}</Kv>
              <p className="small muted">{h.bankNote}</p>
            </section>
            <section>
              <h2 className="heading">{h.next}</h2>
              <ol className="stack" style={{ listStyle: 'none', padding: 0, marginBlockStart: '1rem' }}>
                {h.nextSteps.map((s, i) => (
                  <li key={s.t} className="box box--pad" style={{ display: 'flex', gap: '1rem', padding: '1.25rem' }}>
                    <span className="title" style={{ color: 'var(--c-accent-text)' }}>{i + 1}</span>
                    <div><b>{s.t}</b><p className="muted small">{s.d}</p></div>
                  </li>
                ))}
              </ol>
            </section>
          </div>
          <aside className="stack">
            <Button href="/account/bookings" block>{h.seeBookings}</Button>
            <Button href={wa} variant="ghost" block>{h.whatsapp}</Button>
            {booking.status === 'held' && !expired && (
              <button type="button" className="tbtn tbtn--line" onClick={() => cancelBooking(booking.ref)}>{t.btn.cancel}</button>
            )}
          </aside>
        </div>
      </div>
      <div style={{ blockSize: '6rem' }} />
    </>
  );
}
