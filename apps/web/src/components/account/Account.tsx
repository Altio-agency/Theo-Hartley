'use client';

import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { brand } from '@/data/brand.config';
import { getJourney } from '@/data/journeys';
import { fmt, type Messages } from '@/i18n';
import { dateRange, formatDate, splitRemaining, whatsappLink } from '@/lib/format';
import { pathFor, useCurrency, useFormatMoney, useI18n } from '@/lib/i18n-client';
import { cancelBooking, currentUser, deleteAccount, limitFor, myBookings, signIn, signOut, signUp, updateProfile, useDemo } from '@/lib/store';
import { photo, photoSrc } from '@/data/photos';
import { CheckField, SelectField, TextField } from '@/components/ui/Fields';
import { PageHead } from '@/components/ui/PageHead';
import { useToast } from '@/components/ui/Toast';
import { Badge, Button, Eyebrow, LocLink, Media, Rich } from '@/components/ui/Primitives';

type Acc = Messages['account'];

/* ---------------------------------------------------------------- sign in */
export function SignInPage({ m }: { m: Acc['signIn'] }) {
  const { locale } = useI18n();
  const router = useRouter();
  const params = useSearchParams();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [forgot, setForgot] = useState(false);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const res = signIn(email.trim(), password);
    if (!res.ok) return setError(m.error);
    const next = params.get('next');
    router.push(next && next.startsWith('/') ? pathFor(locale, next) : pathFor(locale, '/account/bookings'));
  };
  return (
    <AuthLayout kicker={m.kicker} title={m.title} lead={m.lead} photoId="bus-snow" caption={m.caption}>
      <form onSubmit={submit} noValidate className="stack">
        <TextField label={m.email} type="email" inputMode="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
        <TextField label={m.password} type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} error={error || null} />
        <div className="row-between" style={{ alignItems: 'center' }}>
          <CheckField label={m.keep} defaultChecked />
          <button type="button" className="link-underline" onClick={() => setForgot(true)}>{m.forgot}</button>
        </div>
        {forgot && <p className="notice" role="status">{m.forgotNote}</p>}
        <div><Button type="submit">{m.submit}</Button></div>
        <p>{m.newHere} <LocLink href="/account/sign-up" className="link-underline">{m.create}</LocLink></p>
        {brand.demoMode && <p className="hint">{fmt(m.demoHint, { email: brand.demoUser.email, password: brand.demoUser.password })}</p>}
      </form>
    </AuthLayout>
  );
}

function AuthLayout({ kicker, title, lead, photoId, caption, children }: { kicker: string; title: string; lead: string; photoId: string; caption: string; children: ReactNode }) {
  return (
    <div className="container split split--center" style={{ paddingBlock: 'clamp(2.5rem, 2rem + 3vw, 5rem) 6rem' }}>
      <div className="stack--lg stack">
        <div className="stack">
          <Eyebrow>{kicker}</Eyebrow>
          <h1 className="display-3"><Rich text={title} /></h1>
          <p className="lead">{lead}</p>
        </div>
        {children}
      </div>
      <figure className="plate plate--blue" style={{ margin: 0 }}>
        <div className="plate__ph" style={{ aspectRatio: '4 / 5' }}><Media id={photoId} priority sizes="(min-width: 1024px) 40vw, 95vw" /></div>
        <figcaption className="plate__cap"><span>{caption}</span></figcaption>
      </figure>
    </div>
  );
}

/* ---------------------------------------------------------------- sign up */
const strengthOf = (p: string) => {
  if (p.length < 12) return 0;
  let s = 1;
  if (/[A-Z]/.test(p) && /[a-z]/.test(p)) s += 1;
  if (/\d/.test(p) || /[^A-Za-z0-9]/.test(p) || p.length >= 18) s += 1;
  return s;
};

export function SignUpPage({ m }: { m: Acc['signUp'] }) {
  const { t, locale } = useI18n();
  const router = useRouter();
  const [f, setF] = useState({ first: '', last: '', email: '', password: '', terms: false, news: false });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const strength = strengthOf(f.password);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const next: Record<string, string> = {};
    if (!f.first.trim()) next.first = t.forms.required;
    if (!f.last.trim()) next.last = t.forms.required;
    if (!/.+@.+\..+/.test(f.email)) next.email = t.forms.email;
    if (f.password.length < 12) next.password = t.forms.password;
    if (!f.terms) next.terms = t.forms.terms;
    setErrors(next);
    if (Object.keys(next).length > 0) return;
    const res = signUp({ firstName: f.first.trim(), lastName: f.last.trim(), email: f.email.trim(), password: f.password, newsletter: f.news });
    if (!res.ok) return setErrors({ email: m.exists });
    router.push(pathFor(locale, '/account/bookings'));
  };
  return (
    <AuthLayout kicker={m.kicker} title={m.title} lead={m.lead} photoId="bus-dusk" caption={m.caption}>
      <form onSubmit={submit} noValidate className="stack">
        <div className="form-grid form-grid--2">
          <TextField label={m.first} autoComplete="given-name" value={f.first} onChange={(e) => setF({ ...f, first: e.target.value })} error={errors.first} />
          <TextField label={m.last} autoComplete="family-name" value={f.last} onChange={(e) => setF({ ...f, last: e.target.value })} error={errors.last} />
        </div>
        <TextField label={m.email} hint={m.emailHint} type="email" inputMode="email" autoComplete="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} error={errors.email} />
        <div>
          <TextField label={m.password} hint={m.passwordHint} type="password" autoComplete="new-password" value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} error={errors.password} />
          <div className="bar" style={{ marginBlockStart: '0.5rem' }} aria-hidden="true"><i style={{ inlineSize: `${(strength / 3) * 100}%` }} /></div>
          <p className="mono muted" aria-live="polite">{m.strength[strength]}</p>
        </div>
        <CheckField label={m.terms} checked={f.terms} onChange={(e) => setF({ ...f, terms: e.target.checked })} error={errors.terms} />
        <CheckField label={m.newsletter} checked={f.news} onChange={(e) => setF({ ...f, news: e.target.checked })} />
        <div><Button type="submit">{m.submit}</Button></div>
        <p>{m.already} <LocLink href="/account/sign-in" className="link-underline">{m.signInLink}</LocLink></p>
      </form>
    </AuthLayout>
  );
}

/* ------------------------------------------------------------------- hub */
function Hub({ m, tab, children }: { m: Acc['hub']; tab: 'bookings' | 'orders' | 'profile'; children: ReactNode }) {
  const demo = useDemo();
  const router = useRouter();
  const { locale } = useI18n();
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const user = currentUser(demo);
  if (!mounted) return <PageHead kicker={m.kicker} title="…" />;
  if (!user) {
    return (
      <>
        <PageHead kicker={m.kicker} title={m.needSignIn.title} lead={m.needSignIn.text} />
        <div className="container" style={{ paddingBlockEnd: '6rem' }}><Button href={`/account/sign-in?next=/account/${tab}`}>{m.needSignIn.cta}</Button></div>
      </>
    );
  }
  return (
    <>
      <PageHead kicker={m.kicker} title={fmt(m.hello, { name: user.firstName })}>
        <div className="row-between" style={{ alignItems: 'center' }}>
          <nav className="chips" aria-label={m.kicker}>
            {(['bookings', 'orders', 'profile'] as const).map((k) => (
              <LocLink key={k} href={`/account/${k}`} className="chip" aria-current={tab === k ? 'page' : undefined} aria-pressed={tab === k}>{m.tabs[k]}</LocLink>
            ))}
          </nav>
          <button type="button" className="tbtn tbtn--line" onClick={() => { signOut(); router.push(pathFor(locale, '/')); }}>{m.signOut}</button>
        </div>
      </PageHead>
      <div className="container" style={{ paddingBlockEnd: '6rem' }}>{children}</div>
    </>
  );
}

function HeldLeft({ until, label }: { until: string; label: string }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 30000);
    return () => window.clearInterval(id);
  }, []);
  const { h, m } = splitRemaining(new Date(until).getTime() - now);
  return <Badge tone="lime">{fmt(label, { t: `${h}h ${m}m` })}</Badge>;
}

/* -------------------------------------------------------------- bookings */
export function BookingsPage({ hub, m, items }: { hub: Acc['hub']; m: Acc['bookings']; items: Messages['journeys']['items'] }) {
  const { t, locale } = useI18n();
  const demo = useDemo();
  const money = useFormatMoney();
  const toast = useToast();
  const user = currentUser(demo);
  const list = myBookings(demo);
  const limit = limitFor(demo, user?.id ?? null);
  return (
    <Hub m={hub} tab="bookings">
      <div className="split split--aside">
        <div className="stack">
          {list.length === 0 && (
            <div className="box box--pad-lg stack" style={{ padding: '2rem' }}>
              <h2 className="heading">{m.emptyTitle}</h2>
              <p className="muted">{m.emptyText}</p>
              <div><Button href="/journeys">{m.emptyCta}</Button></div>
            </div>
          )}
          {list.map((b) => {
            const j = getJourney(b.journey)!;
            const title = items[b.journey as keyof typeof items].title;
            const expired = b.status === 'expired' || (b.status === 'held' && !!b.holdExpiresAt && new Date(b.holdExpiresAt).getTime() <= Date.now());
            return (
              <article key={b.ref} className="box" style={{ display: 'grid', gap: '1rem', padding: '1.25rem' }}>
                <div className="inline">
                  {b.status === 'held' && !expired && b.holdExpiresAt ? <HeldLeft until={b.holdExpiresAt} label={m.heldBadge} /> : expired ? <Badge tone="danger">{m.expiredBadge}</Badge> : <Badge tone={b.status === 'confirmed' ? 'blue' : 'mute'}>{t.status[b.status === 'no_show' ? 'cancelled' : b.status]}</Badge>}
                  <span className="mono muted">{fmt(m.refLine, { dates: dateRange(j.start, j.end, locale), kind: b.kind === 'seat' ? 'Bus' : 'Convoy', ref: b.ref })}</span>
                </div>
                <h2 className="heading">{title}</h2>
                <p className="muted">
                  {b.status === 'held' && !expired ? fmt(m.due, { price: money(b.deposit) }) : b.status === 'confirmed' ? fmt(m.depositPaid, { date: formatDate(new Date(new Date(j.start).getTime() - brand.booking.balanceDueDays * 86400000).toISOString(), locale, 'long') }) : ''}
                </p>
                <div className="inline">
                  {b.status === 'held' && !expired && <Button href={`/booking?ref=${encodeURIComponent(b.ref)}`} size="sm">{m.payDeposit}</Button>}
                  {(b.status === 'held' || b.status === 'confirmed') && !expired && (
                    <button type="button" className="tbtn tbtn--line" onClick={() => { cancelBooking(b.ref); toast(m.cancelled); }}>{b.status === 'held' ? m.cancelHold : m.cancelBooking}</button>
                  )}
                  <LocLink href={`/journeys/${b.journey}`} className="link-underline">{m.details}</LocLink>
                </div>
              </article>
            );
          })}
        </div>
        <aside className="stack">
          <div className="box box--pad stack--sm stack" style={{ padding: '1.5rem' }}>
            <p className="mono muted">{m.limitTitle}</p>
            <p className="title">{fmt(m.activeOf, { n: limit.active, max: limit.max })} <span className="mono muted">{m.activeLabel}</span></p>
            <div className="bar" aria-hidden="true"><i style={{ inlineSize: `${Math.min(100, (limit.active / limit.max) * 100)}%` }} /></div>
            <p className="small muted">{fmt(m.limitText, { after: brand.booking.breakAfter, months: brand.booking.breakMonths })}</p>
            {limit.state === 'cool_off' && limit.canBookAfter && <p className="notice">{fmt(m.coolOff, { date: formatDate(limit.canBookAfter, locale, 'long') })}</p>}
          </div>
          <div className="box box--soft box--pad stack--sm stack" style={{ padding: '1.5rem' }}>
            <h2 className="heading">{m.helpTitle}</h2>
            <p className="muted">{m.helpText}</p>
            <Button href={whatsappLink('Hello')} variant="ghost" size="sm">{m.helpCta}</Button>
          </div>
        </aside>
      </div>
    </Hub>
  );
}

/* ---------------------------------------------------------------- orders */
export function OrdersPage({ hub, m }: { hub: Acc['hub']; m: Acc['orders'] }) {
  const { locale } = useI18n();
  const demo = useDemo();
  const money = useFormatMoney();
  const user = currentUser(demo);
  const list = demo.orders.filter((o) => o.email.toLowerCase() === user?.email.toLowerCase());
  return (
    <Hub m={hub} tab="orders">
      <div className="stack">
        <h2 className="display-3"><Rich text={m.title} /></h2>
        {list.length === 0 && (
          <div className="box box--pad-lg stack" style={{ padding: '2rem' }}>
            <h3 className="heading">{m.emptyTitle}</h3>
            <p className="muted">{m.emptyText}</p>
            <div><Button href="/prints">{m.emptyCta}</Button></div>
          </div>
        )}
        {list.map((o) => (
          <article key={o.ref} className="box stack" style={{ padding: '1.5rem' }}>
            <div className="row-between" style={{ alignItems: 'center' }}>
              <p className="mono">{fmt(m.order, { ref: o.ref, date: formatDate(o.createdAt, locale, 'long') })}</p>
              <Badge tone={o.status === 'paid' ? 'lime' : 'mute'}>{o.status === 'paid' ? m.paidReady : m.waiting}</Badge>
            </div>
            <ul className="stack--sm stack" style={{ listStyle: 'none', padding: 0 }}>
              {o.items.map((it) => (
                <li key={it.photo} style={{ display: 'grid', gridTemplateColumns: '5rem 1fr auto', gap: '1rem', alignItems: 'center' }}>
                  <div className="ph wm" style={{ aspectRatio: '1 / 1' }}><Media id={it.photo} sizes="5rem" /></div>
                  <div><b>{photo(it.photo).cap[locale]}</b><p className="mono muted">{fmt(m.licenceLine, { licence: it.licence, w: photo(it.photo).w, h: photo(it.photo).h })}</p></div>
                  <span className="tabular">{money(it.price)}</span>
                </li>
              ))}
            </ul>
            {o.status === 'paid' ? (
              <div className="stack--sm stack">
                <p className="small muted">{fmt(m.downloads, { n: brand.downloadLimit - o.downloadsUsed, max: brand.downloadLimit, date: o.linkExpiresAt ? formatDate(o.linkExpiresAt, locale, 'long') : '' })}</p>
                <div className="inline">
                  {o.items.map((it) => (
                    <a key={it.photo} className="tbtn" href={photoSrc(it.photo, photo(it.photo).sizes[photo(it.photo).sizes.length - 1])} download target="_blank" rel="noopener noreferrer">{m.download}</a>
                  ))}
                </div>
                <p className="hint">{m.downloadDemo}</p>
              </div>
            ) : (
              <p className="small muted">{m.payDetails}: {brand.legalName} · [IBAN] · {o.ref}</p>
            )}
          </article>
        ))}
        <p className="small muted">{fmt(m.note, { d: brand.downloadDays })}</p>
      </div>
    </Hub>
  );
}

/* --------------------------------------------------------------- profile */
export function ProfilePage({ hub, m }: { hub: Acc['hub']; m: Acc['profile'] }) {
  const { locale } = useI18n();
  const { currency, setCurrency } = useCurrency();
  const demo = useDemo();
  const router = useRouter();
  const toast = useToast();
  const user = currentUser(demo);
  const [f, setF] = useState({ firstName: '', lastName: '', email: '', whatsapp: '' });
  const [news, setNews] = useState(false);
  useEffect(() => {
    if (user) {
      setF({ firstName: user.firstName, lastName: user.lastName, email: user.email, whatsapp: user.whatsapp });
      setNews(user.newsletter);
    }
  }, [user?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const save = (e: FormEvent) => {
    e.preventDefault();
    updateProfile({ ...f, newsletter: news });
    toast(m.saved);
  };
  const exportData = () => {
    if (!user) return;
    const blob = new Blob([JSON.stringify({ profile: { ...user, password: undefined }, bookings: myBookings(demo), orders: demo.orders.filter((o) => o.email === user.email), consent: demo.consent }, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'my-data.json';
    a.click();
    URL.revokeObjectURL(url);
  };
  return (
    <Hub m={hub} tab="profile">
      <div className="split">
        <form onSubmit={save} className="stack box box--pad-lg" style={{ padding: '1.75rem' }}>
          <h2 className="heading">{m.details}</h2>
          <div className="form-grid form-grid--2">
            <TextField label={m.first} value={f.firstName} onChange={(e) => setF({ ...f, firstName: e.target.value })} autoComplete="given-name" />
            <TextField label={m.last} value={f.lastName} onChange={(e) => setF({ ...f, lastName: e.target.value })} autoComplete="family-name" />
          </div>
          <TextField label={m.email} type="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} autoComplete="email" />
          <TextField label={m.whatsapp} type="tel" value={f.whatsapp} onChange={(e) => setF({ ...f, whatsapp: e.target.value })} autoComplete="tel" />
          <div className="form-grid form-grid--2">
            <SelectField label={m.language} value={locale} onChange={(e) => router.push(`/${e.target.value}/account/profile/`)}>
              {brand.locales.map((l) => <option key={l} value={l}>{l.toUpperCase()}</option>)}
            </SelectField>
            <SelectField label={m.currency} value={currency} onChange={(e) => setCurrency(e.target.value as typeof currency)}>
              {brand.currencies.map((c) => <option key={c}>{c}</option>)}
            </SelectField>
          </div>
          <CheckField label={m.e2} checked={news} onChange={(e) => setNews(e.target.checked)} />
          <CheckField label={m.e1} checked disabled />
          <div><Button type="submit" size="sm">{m.save}</Button></div>
        </form>
        <div className="stack">
          <div className="box box--pad-lg stack" style={{ padding: '1.75rem' }}>
            <h2 className="heading">{m.data}</h2>
            <p className="muted">{m.dataText}</p>
            <div className="inline">
              <button type="button" className="tbtn tbtn--line" onClick={exportData}>{m.export}</button>
              <button type="button" className="tbtn tbtn--danger" onClick={() => { deleteAccount(); toast(m.deleted); router.push(pathFor(locale, '/')); }}>{m.delete}</button>
            </div>
          </div>
          <div className="box box--pad stack--sm stack" style={{ padding: '1.5rem' }}>
            <h2 className="heading">{m.consent}</h2>
            <ul style={{ listStyle: 'none', padding: 0 }}>
              {demo.consent.map((c, i) => <li key={i} className="mono muted">{formatDate(c.at, locale, 'dateTime')} · {c.what}</li>)}
            </ul>
          </div>
        </div>
      </div>
    </Hub>
  );
}
