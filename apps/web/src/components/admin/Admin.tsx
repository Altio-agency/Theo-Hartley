'use client';

import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from 'react';
import { brand } from '@/data/brand.config';
import { chapters, archive, plateCount } from '@/data/gallery';
import { getJourney, journeys } from '@/data/journeys';
import { photo } from '@/data/photos';
import { posts, shopPhotos } from '@/data/site';
import { formatDate, dateRange } from '@/lib/format';
import { useFormatMoney } from '@/lib/i18n-client';
import { adminSignIn, adminSignOut, cancelBooking, confirmDeposit, extendHold, markMessage, markOrderPaid, resetDemo, seatsFor, setAdminNote, useDemo } from '@/lib/store';
import { limitFor } from '@/lib/store';
import { en } from '@/i18n/en';
import { Badge, Kv, Media } from '@/components/ui/Primitives';
import { TextField } from '@/components/ui/Fields';
import { useToast } from '@/components/ui/Toast';
import { Monogram } from '@/components/layout/Chrome';

const NAV = [
  { href: '/admin/', label: 'Dashboard' },
  { href: '/admin/journeys/', label: 'Journeys' },
  { href: '/admin/bookings/', label: 'Bookings' },
  { href: '/admin/customers/', label: 'Customers' },
  { href: '/admin/gallery/', label: 'Gallery' },
  { href: '/admin/shop/', label: 'Photo shop' },
  { href: '/admin/orders/', label: 'Orders' },
  { href: '/admin/journal/', label: 'Journal' },
  { href: '/admin/messages/', label: 'Messages' },
  { href: '/admin/settings/', label: 'Settings' },
  { href: '/admin/legal/', label: 'Legal and consent' },
  { href: '/admin/activity/', label: 'Activity log' },
];

const titleOf = (slug: string) => en.journeys.items[slug as keyof typeof en.journeys.items]?.title ?? slug;
const when = (iso: string) => formatDate(iso, 'en', 'dateTime');

/* ---------------------------------------------------------------- shell */
export function AdminShell({ title, actions, children }: { title: string; actions?: ReactNode; children: ReactNode }) {
  const demo = useDemo();
  const router = useRouter();
  const pathname = usePathname() ?? '';
  const [mounted, setMounted] = useState(false);
  const [open, setOpen] = useState(false);
  useEffect(() => setMounted(true), []);
  useEffect(() => {
    if (mounted && !demo.admin) router.replace('/admin/login/');
  }, [mounted, demo.admin, router]);
  useEffect(() => setOpen(false), [pathname]);
  if (!mounted || !demo.admin) return <p className="container page-head mono muted">Loading…</p>;

  const unread = demo.messages.filter((m) => !m.read).length;
  return (
    <div style={{ display: 'grid', minHeight: '100svh', gridTemplateColumns: 'minmax(0, 1fr)' }} className="admin-shell">
      <style>{`@media (min-width: 64em){.admin-shell{grid-template-columns:16rem minmax(0,1fr)!important}.admin-nav{display:flex!important}.admin-toggle{display:none!important}}`}</style>
      <aside className="admin-nav inverse" style={{ display: open ? 'flex' : 'none', flexDirection: 'column', gap: '1.5rem', padding: '1.5rem', position: 'sticky', insetBlockStart: 0, blockSize: '100svh', overflowY: 'auto' }}>
        <Link prefetch={false} href="/admin/" className="inline" style={{ color: 'inherit' }}><Monogram size={32} /><b>Owner area</b></Link>
        <nav aria-label="Admin" className="stack--sm stack">
          {NAV.map((n) => {
            const on = n.href === '/admin/' ? pathname === '/admin/' || pathname === '/admin' : pathname.startsWith(n.href.replace(/\/$/, ''));
            return (
              <Link prefetch={false} key={n.href} href={n.href} aria-current={on ? 'page' : undefined} className="mono" style={{ padding: '0.65rem 0.75rem', background: on ? 'var(--c-lime)' : 'transparent', color: on ? 'var(--c-on-lime)' : 'inherit', minHeight: '2.75rem', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                {n.label}
                {n.label === 'Messages' && unread > 0 && <span>{unread}</span>}
              </Link>
            );
          })}
        </nav>
        <div className="stack--sm stack" style={{ marginBlockStart: 'auto' }}>
          <Link prefetch={false} href="/en/" className="mono" style={{ color: 'inherit' }}>View site →</Link>
          <button type="button" className="tbtn tbtn--line" style={{ color: 'inherit', borderColor: 'var(--c-inverse-line)' }} onClick={() => { adminSignOut(); router.push('/admin/login/'); }}>Sign out</button>
        </div>
      </aside>
      <div style={{ minWidth: 0 }}>
        <header className="row-between" style={{ alignItems: 'center', padding: '1.25rem var(--gutter)', borderBlockEnd: '1px solid var(--c-border)' }}>
          <div className="inline">
            <button type="button" className="tbtn tbtn--line admin-toggle" aria-expanded={open} onClick={() => setOpen(!open)}>Menu</button>
            <h1 className="title">{title}</h1>
          </div>
          <div className="inline">{actions}</div>
        </header>
        <main id="main" tabIndex={-1} style={{ padding: 'clamp(1.25rem, 1rem + 2vw, 3rem) var(--gutter) 5rem' }} className="stack--lg stack">
          {children}
        </main>
      </div>
    </div>
  );
}

const Stat = ({ k, v, note }: { k: string; v: ReactNode; note?: string }) => (
  <div className="box box--pad"><p className="mono muted">{k}</p><p className="display-3">{v}</p>{note && <p className="small muted">{note}</p>}</div>
);

/* ---------------------------------------------------------------- login */
export function AdminLogin() {
  const router = useRouter();
  const [f, setF] = useState({ email: '', password: '', code: '' });
  const [error, setError] = useState('');
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const a = brand.demoAdmin;
    if (f.email.trim().toLowerCase() === a.email && f.password === a.password && f.code === a.code) {
      adminSignIn();
      router.push('/admin/');
    } else setError('Wrong email, password or code.');
  };
  return (
    <main className="container" style={{ minHeight: '100svh', display: 'grid', placeItems: 'center', paddingBlock: '3rem' }}>
      <form onSubmit={submit} className="box box--pad-lg stack" style={{ padding: '2rem', inlineSize: 'min(100%, 28rem)' }} noValidate>
        <Monogram size={44} />
        <h1 className="title">Owner sign in</h1>
        <TextField label="Email" type="email" autoComplete="username" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} />
        <TextField label="Password" type="password" autoComplete="current-password" value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} />
        <TextField label="Verification code" inputMode="numeric" autoComplete="one-time-code" value={f.code} onChange={(e) => setF({ ...f, code: e.target.value })} error={error || null} />
        <button type="submit" className="btn"><span className="btn__label">Sign in</span><span className="btn__arrow" aria-hidden="true">→</span></button>
        {brand.demoMode && <p className="hint">Demo account: {brand.demoAdmin.email} / {brand.demoAdmin.password} / {brand.demoAdmin.code}</p>}
      </form>
    </main>
  );
}

/* ------------------------------------------------------------ dashboard */
export function Dashboard() {
  const demo = useDemo();
  const money = useFormatMoney();
  const open = journeys.filter((j) => j.status === 'open');
  const held = demo.bookings.filter((b) => b.status === 'held');
  const deposits = demo.bookings.filter((b) => b.status === 'confirmed').reduce((s, b) => s + b.deposit, 0);
  const sales = demo.orders.filter((o) => o.status === 'paid').reduce((s, o) => s + o.items.reduce((n, i) => n + i.price, 0), 0);
  return (
    <AdminShell title="Overview">
      <div className="cols-4">
        <Stat k="Open journeys" v={open.length} />
        <Stat k="Holds waiting" v={held.length} note="Release automatically after 48 h" />
        <Stat k="Deposits received" v={money(deposits)} />
        <Stat k="Photo sales" v={money(sales)} />
      </div>
      <div className="split">
        <section className="box box--pad stack">
          <h2 className="heading">Seats by journey</h2>
          {open.map((j) => {
            const s = seatsFor(demo, j.slug);
            return <div key={j.slug}><Kv k={titleOf(j.slug)}>{j.seats - s.seats} / {j.seats}</Kv><div className="bar" aria-hidden="true"><i style={{ inlineSize: `${((j.seats - s.seats) / j.seats) * 100}%` }} /></div></div>;
          })}
        </section>
        <section className="box box--pad stack--sm stack">
          <h2 className="heading">Recent activity</h2>
          <ul style={{ listStyle: 'none', padding: 0 }} className="stack--sm stack">
            {demo.activity.slice(0, 6).map((a) => <li key={a.id}><b>{a.action}</b> <span className="muted">{a.object} · {a.who} · {when(a.at)}</span></li>)}
          </ul>
          <Link prefetch={false} href="/admin/activity/" className="link-underline">All activity</Link>
        </section>
      </div>
    </AdminShell>
  );
}

/* ------------------------------------------------------------- journeys */
export function JourneysAdmin() {
  const demo = useDemo();
  const money = useFormatMoney();
  return (
    <AdminShell title="Journeys">
      <div className="table-wrap">
        <table className="table">
          <thead><tr><th>Journey</th><th>Dates</th><th>Seats left</th><th>Own vehicle</th><th>Price</th><th>Status</th></tr></thead>
          <tbody>
            {journeys.map((j) => {
              const s = seatsFor(demo, j.slug);
              return <tr key={j.slug}><td><b>{titleOf(j.slug)}</b><br /><span className="muted small">{j.towns.join(' · ')}</span></td><td>{dateRange(j.start, j.end, 'en')}</td><td>{s.seats} / {j.seats}</td><td>{s.own} / {j.ownCap}</td><td>{money(j.price)}</td><td><Badge tone={j.status === 'open' ? 'lime' : 'mute'}>{j.status}</Badge></td></tr>;
            })}
          </tbody>
        </table>
      </div>
      <p className="notice">Journeys are edited in src/data/journeys.ts for this front-end build. The editor connects to the backend later.</p>
    </AdminShell>
  );
}

/* ------------------------------------------------------------- bookings */
export function BookingsAdmin() {
  const demo = useDemo();
  const params = useSearchParams();
  const money = useFormatMoney();
  const toast = useToast();
  const ref = params.get('ref');
  const [status, setStatus] = useState('all');
  const [note, setNote] = useState('');
  const b = ref ? demo.bookings.find((x) => x.ref === ref) : undefined;
  const list = demo.bookings.filter((x) => status === 'all' || x.status === status);
  const user = b ? demo.users.find((u) => u.id === b.userId) : undefined;
  useEffect(() => setNote(b?.adminNote ?? ''), [b?.ref]); // eslint-disable-line react-hooks/exhaustive-deps

  if (ref && b) {
    const j = getJourney(b.journey)!;
    return (
      <AdminShell title={`Booking ${b.ref}`} actions={<Link prefetch={false} href="/admin/bookings/" className="link-underline">← All bookings</Link>}>
        <div className="split">
          <section className="box box--pad-lg stack" style={{ padding: '1.75rem' }}>
            <div className="inline"><Badge tone={b.status === 'confirmed' ? 'lime' : 'mute'}>{b.status}</Badge><span className="muted">{titleOf(b.journey)} · {dateRange(j.start, j.end, 'en')}</span></div>
            <Kv k="Traveller">{b.traveller.firstName} {b.traveller.lastName}</Kv>
            <Kv k="Email">{b.traveller.email}</Kv>
            <Kv k="WhatsApp">{b.traveller.whatsapp}</Kv>
            <Kv k="Kind">{b.kind === 'seat' ? `Seat ${b.seat ?? ''}` : 'Own vehicle'} · {b.party} {b.party === 1 ? 'person' : 'people'}</Kv>
            <Kv k="Total">{money(b.total)}</Kv>
            <Kv k="Deposit">{money(b.deposit)}{b.depositPaidAt ? ` · paid ${when(b.depositPaidAt)}` : ''}</Kv>
            {b.holdExpiresAt && <Kv k="Hold expires">{when(b.holdExpiresAt)}</Kv>}
            <div className="inline">
              {b.status === 'held' && <button type="button" className="tbtn tbtn--lime" onClick={() => { confirmDeposit(b.ref); toast('Deposit marked as paid'); }}>Mark deposit paid</button>}
              {b.status === 'held' && <button type="button" className="tbtn tbtn--line" onClick={() => { extendHold(b.ref, 24); toast('Hold extended by 24 h'); }}>Extend 24 h</button>}
              {(b.status === 'held' || b.status === 'confirmed') && <button type="button" className="tbtn tbtn--danger" onClick={() => { cancelBooking(b.ref, true); toast('Booking cancelled'); }}>Cancel booking</button>}
            </div>
            <label className="field"><span className="field__label">Owner note (logged)</span><textarea className="input" rows={3} value={note} onChange={(e) => setNote(e.target.value)} /></label>
            <div><button type="button" className="tbtn" onClick={() => { setAdminNote(b.ref, note); toast('Saved'); }}>Save note</button></div>
          </section>
          <aside className="stack">
            {user && <div className="box box--pad stack--sm stack"><h2 className="heading">Booking limit</h2><p>{(() => { const l = limitFor(demo, user.id); return `${l.active} of ${l.max} active · ${l.state === 'ok' ? 'can book' : l.state === 'cool_off' ? 'on a break' : 'at the limit'}`; })()}</p></div>}
            <div className="box box--pad stack--sm stack"><h2 className="heading">History</h2><ul style={{ listStyle: 'none', padding: 0 }}>{b.history.map((h, i) => <li key={i} className="small"><span className="mono muted">{when(h.at)}</span> {h.text}</li>)}</ul></div>
          </aside>
        </div>
      </AdminShell>
    );
  }

  return (
    <AdminShell title="Bookings">
      <div className="chips" role="group" aria-label="Filter by status">
        {['all', 'held', 'confirmed', 'completed', 'cancelled'].map((s) => <button key={s} type="button" className="chip" aria-pressed={status === s} onClick={() => setStatus(s)}>{s}</button>)}
      </div>
      <div className="table-wrap">
        <table className="table">
          <thead><tr><th>Reference</th><th>Traveller</th><th>Journey</th><th>Kind</th><th>Total</th><th>Status</th><th /></tr></thead>
          <tbody>
            {list.map((x) => (
              <tr key={x.ref}><td className="mono">{x.ref}</td><td>{x.traveller.firstName} {x.traveller.lastName}</td><td>{titleOf(x.journey)}</td><td>{x.kind === 'seat' ? `Seat ${x.seat ?? ''}` : 'Convoy'} × {x.party}</td><td>{money(x.total)}</td><td><Badge tone={x.status === 'confirmed' ? 'lime' : 'mute'}>{x.status}</Badge></td><td><Link prefetch={false} className="link-underline" href={`/admin/bookings/?ref=${encodeURIComponent(x.ref)}`}>Open</Link></td></tr>
            ))}
          </tbody>
        </table>
      </div>
    </AdminShell>
  );
}

/* ------------------------------------------------------------ customers */
export function CustomersAdmin() {
  const demo = useDemo();
  return (
    <AdminShell title="Customers">
      <div className="table-wrap">
        <table className="table">
          <thead><tr><th>Name</th><th>Email</th><th>Country</th><th>Bookings</th><th>Limit</th><th>Last seen</th></tr></thead>
          <tbody>
            {demo.users.map((u) => {
              const l = limitFor(demo, u.id);
              return <tr key={u.id}><td><b>{u.name}</b></td><td>{u.email}</td><td>{u.country || '-'}</td><td>{demo.bookings.filter((b) => b.userId === u.id).length}</td><td><Badge tone={l.state === 'ok' ? 'lime' : 'danger'}>{l.active}/{l.max} {l.state === 'cool_off' ? 'break' : ''}</Badge></td><td>{when(u.lastSeen)}</td></tr>;
            })}
          </tbody>
        </table>
      </div>
    </AdminShell>
  );
}

/* -------------------------------------------------------------- gallery */
export function GalleryAdmin() {
  const all = [...chapters.flatMap((c) => c.rows.flatMap((r) => r.items.map((i) => ({ id: i.id, chapter: c.key })))), ...archive.map((id) => ({ id, chapter: 'archive' }))];
  return (
    <AdminShell title="Gallery manager">
      <p className="notice">{plateCount} plates fill the designed slots, the rest go to the archive grid. Reorder, focal point and alt text are saved by the backend; here they are shown read-only.</p>
      <ul className="cols-4" style={{ listStyle: 'none', padding: 0 }}>
        {all.map((p, i) => (
          <li key={p.id} className="box" style={{ padding: '0.5rem' }}>
            <div className="ph" style={{ aspectRatio: '1 / 1' }}><Media id={p.id} sizes="12rem" /></div>
            <p className="mono muted">{String(i + 1).padStart(2, '0')} · {p.chapter}</p>
            <p className="small">{photo(p.id).alt.en}</p>
          </li>
        ))}
      </ul>
    </AdminShell>
  );
}

/* ----------------------------------------------------------------- shop */
export function ShopAdmin() {
  const money = useFormatMoney();
  return (
    <AdminShell title="Photo shop">
      <div className="cols-3">
        <Stat k="Personal licence" v={money(brand.licences.personal)} />
        <Stat k="Commercial licence" v={money(brand.licences.commercial)} />
        <Stat k="Download links" v={`${brand.downloadDays} days`} note={`${brand.downloadLimit} downloads each`} />
      </div>
      <div className="notice">Every public preview carries the watermark. Originals stay in private storage and are only sent after payment (backend).</div>
      <div className="table-wrap">
        <table className="table"><thead><tr><th>Photo</th><th>Size</th><th>Licence</th><th>Active</th></tr></thead>
          <tbody>{shopPhotos.map((id) => <tr key={id}><td>{photo(id).cap.en}</td><td>{photo(id).w} × {photo(id).h}</td><td>Personal, commercial</td><td><Badge tone="lime">Active</Badge></td></tr>)}</tbody></table>
      </div>
    </AdminShell>
  );
}

/* --------------------------------------------------------------- orders */
export function OrdersAdmin() {
  const demo = useDemo();
  const money = useFormatMoney();
  const toast = useToast();
  return (
    <AdminShell title="Photo orders">
      <div className="table-wrap">
        <table className="table">
          <thead><tr><th>Order</th><th>Buyer</th><th>Files</th><th>Total</th><th>Status</th><th /></tr></thead>
          <tbody>
            {demo.orders.map((o) => (
              <tr key={o.ref}><td className="mono">{o.ref}</td><td>{o.name}<br /><span className="muted small">{o.email}</span></td><td>{o.items.length}</td><td>{money(o.items.reduce((s, i) => s + i.price, 0))}</td><td><Badge tone={o.status === 'paid' ? 'lime' : 'mute'}>{o.status}</Badge></td><td>{o.status === 'waiting' ? <button type="button" className="tbtn tbtn--lime" onClick={() => { markOrderPaid(o.ref); toast('Marked paid. The download link is sent.'); }}>Mark paid</button> : <button type="button" className="tbtn tbtn--line" onClick={() => toast('Link sent again')}>Resend link</button>}</td></tr>
            ))}
          </tbody>
        </table>
      </div>
    </AdminShell>
  );
}

/* -------------------------------------------------------------- journal */
export function JournalAdmin() {
  return (
    <AdminShell title="Journal">
      <div className="table-wrap">
        <table className="table"><thead><tr><th>Post</th><th>Category</th><th>Date</th></tr></thead>
          <tbody>{posts.map((p) => <tr key={p.slug}><td><b>{en.site.journal.posts[p.slug as keyof typeof en.site.journal.posts].title}</b></td><td>{p.category}</td><td>{p.date}</td></tr>)}</tbody></table>
      </div>
      <p className="notice">Posts live in src/i18n/en/site.ts and src/i18n/fr/site.ts. The rich-text editor arrives with the backend.</p>
    </AdminShell>
  );
}

/* ------------------------------------------------------------- messages */
export function MessagesAdmin() {
  const demo = useDemo();
  const [openId, setOpenId] = useState<string | null>(null);
  const msg = demo.messages.find((m) => m.id === openId) ?? demo.messages[0];
  return (
    <AdminShell title="Messages">
      <div className="split split--wide-right">
        <ul className="stack--sm stack" style={{ listStyle: 'none', padding: 0 }}>
          {demo.messages.map((m) => (
            <li key={m.id}><button type="button" className="box box--pad" style={{ inlineSize: '100%', textAlign: 'start', background: msg?.id === m.id ? 'var(--c-highlight)' : undefined }} onClick={() => { setOpenId(m.id); markMessage(m.id, { read: true }); }}>
              <b>{m.read ? '' : '● '}{m.name}</b><br /><span className="muted small">{m.topic} · {when(m.at)}</span></button></li>
          ))}
        </ul>
        {msg && (
          <article className="box box--pad-lg stack" style={{ padding: '1.75rem' }}>
            <h2 className="heading">{msg.topic}</h2>
            <p className="mono muted">{msg.name} · {msg.email} · {when(msg.at)}</p>
            <p>{msg.body}</p>
            <div className="inline"><a className="tbtn" href={`mailto:${msg.email}`} onClick={() => markMessage(msg.id, { replied: true })}>Reply by email</a>{msg.replied && <Badge tone="lime">Replied</Badge>}</div>
          </article>
        )}
      </div>
    </AdminShell>
  );
}

/* ------------------------------------------------------------- settings */
export function SettingsAdmin() {
  const toast = useToast();
  const b = brand.booking;
  const rows: [string, string][] = [
    ['Seats on the bus', String(b.seatsTotal)], ['Own-vehicle spots', String(b.ownVehicleCap)], ['Max travellers per booking', String(b.maxParty)], ['Hold time (hours)', String(b.holdHours)],
    ['Deposit (%)', String(b.depositPercent)], ['Balance due (days before)', String(b.balanceDueDays)], ['Active bookings per account', String(b.maxActive)], ['Journeys in a row before a break', String(b.breakAfter)], ['Break (months)', String(b.breakMonths)],
  ];
  return (
    <AdminShell title="Settings">
      <p className="notice">These values come from src/data/brand.config.ts. The same file drives the booking rules, so change them there.</p>
      <div className="box box--pad stack">{rows.map(([k, v]) => <Kv key={k} k={k}><b>{v}</b></Kv>)}</div>
      <div className="inline">
        <button type="button" className="tbtn tbtn--danger" onClick={() => { resetDemo(); toast('Demo data reset'); }}>Reset demo data</button>
      </div>
    </AdminShell>
  );
}

/* ---------------------------------------------------------------- legal */
export function LegalAdmin() {
  const demo = useDemo();
  const docs = useMemo(() => Object.values(en.legal.names), []);
  return (
    <AdminShell title="Legal and consent">
      <p className="notice">{en.legal.notice}</p>
      <div className="split">
        <div className="box box--pad stack--sm stack"><h2 className="heading">Documents</h2><ul style={{ paddingInlineStart: '1.25rem' }}>{docs.map((d) => <li key={d}>{d} · version 1.0</li>)}</ul></div>
        <div className="box box--pad stack--sm stack"><h2 className="heading">Consent log</h2>{demo.consent.length === 0 ? <p className="muted">Nothing recorded yet.</p> : <ul style={{ listStyle: 'none', padding: 0 }}>{demo.consent.map((c, i) => <li key={i} className="small">{when(c.at)} · {c.what}</li>)}</ul>}</div>
      </div>
    </AdminShell>
  );
}

/* -------------------------------------------------------------- activity */
export function ActivityAdmin() {
  const demo = useDemo();
  return (
    <AdminShell title="Activity log">
      <div className="table-wrap">
        <table className="table"><thead><tr><th>When</th><th>Who</th><th>Action</th><th>Object</th><th>Detail</th></tr></thead>
          <tbody>{demo.activity.map((a) => <tr key={a.id}><td>{when(a.at)}</td><td>{a.who} <span className="muted small">{a.role}</span></td><td>{a.action}</td><td className="mono">{a.object}</td><td>{a.detail}</td></tr>)}</tbody></table>
      </div>
    </AdminShell>
  );
}
