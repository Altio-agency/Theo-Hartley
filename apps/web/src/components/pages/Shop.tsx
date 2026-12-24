'use client';

import { useState, type FormEvent } from 'react';
import { brand } from '@/data/brand.config';
import { isPortrait, photo } from '@/data/photos';
import { shopMeta, shopPhotos } from '@/data/site';
import { fmt, type Messages } from '@/i18n';
import { useFormatMoney, useI18n } from '@/lib/i18n-client';
import { addToCart, clearCart, currentUser, placeOrder, removeFromCart, useDemo } from '@/lib/store';
import type { LicenceKind, Order } from '@/lib/types';
import { CheckField, RadioCard, TextField } from '@/components/ui/Fields';
import { PageHead } from '@/components/ui/PageHead';
import { Badge, Button, Kv, LocLink, Media, Rich, Steps } from '@/components/ui/Primitives';
import { useToast } from '@/components/ui/Toast';

type Site = Messages['site'];
const priceOf = (l: LicenceKind) => (l === 'personal' ? brand.licences.personal : brand.licences.commercial);

/* ------------------------------------------------------------------ list */
export function ShopList({ m }: { m: Site['shop'] }) {
  const { t, locale } = useI18n();
  const demo = useDemo();
  const money = useFormatMoney();
  const [orient, setOrient] = useState<'all' | 'landscape' | 'portrait'>('all');
  const shown = shopPhotos.filter((id) => orient === 'all' || (orient === 'portrait') === isPortrait(id));
  return (
    <>
      <PageHead kicker={m.kicker} title={m.title} lead={m.lead}>
        <div className="inline">
          <Badge tone="lime">{m.personal.replace('{price}', money(brand.licences.personal))}</Badge>
          <Badge>{m.commercial.replace('{price}', money(brand.licences.commercial))}</Badge>
        </div>
      </PageHead>
      <div className="container stack--lg stack">
        <div className="row-between" style={{ alignItems: 'center' }}>
          <div className="chips" role="group" aria-label={m.orientation}>
            {(['all', 'landscape', 'portrait'] as const).map((o) => (
              <button key={o} type="button" className="chip" aria-pressed={orient === o} onClick={() => setOrient(o)}>
                {o === 'all' ? fmt(m.all, { n: shopPhotos.length }) : o}
              </button>
            ))}
          </div>
          <LocLink href="/cart" className="link-underline">
            {demo.cart.length > 0 ? fmt(m.cartCount, { n: demo.cart.length, total: money(demo.cart.reduce((s, c) => s + priceOf(c.licence), 0)) }) : m.openCart}
          </LocLink>
        </div>
        <ul className="cols-3" style={{ listStyle: 'none', padding: 0 }}>
          {shown.map((id) => {
            const meta = photo(id);
            return (
              <li key={id}>
                <LocLink href={`/prints/${id}`} className="plate plate--blue" style={{ display: 'block' }}>
                  <div className="plate__ph wm" style={{ aspectRatio: '4 / 5' }}>
                    <Media id={id} sizes="(min-width: 1024px) 30vw, 95vw" />
                  </div>
                  <div className="plate__cap">
                    <span>{meta.cap[locale]}</span>
                    <span>{money(brand.licences.personal)}</span>
                  </div>
                </LocLink>
              </li>
            );
          })}
        </ul>
        <div className="box box--soft box--pad stack--sm stack" style={{ padding: '1.5rem' }}>
          <h2 className="heading">{m.delivery}</h2>
          <p>{fmt(m.deliveryText, { d: brand.downloadDays })}</p>
          <p className="mono muted">{t.watermarkNote}</p>
        </div>
      </div>
      <div style={{ blockSize: '6rem' }} />
    </>
  );
}

/* ---------------------------------------------------------------- detail */
export function PhotoDetail({ m, id }: { m: Site['photo']; id: string }) {
  const { t, locale } = useI18n();
  const demo = useDemo();
  const money = useFormatMoney();
  const toast = useToast();
  const meta = photo(id);
  const info = shopMeta[id];
  const inCart = demo.cart.find((c) => c.photo === id);
  const [licence, setLicence] = useState<LicenceKind>(inCart?.licence ?? 'personal');
  const more = shopPhotos.filter((p) => p !== id && shopMeta[p].chapter === info.chapter).slice(0, 4);
  const add = () => {
    addToCart({ photo: id, licence });
    toast(m.added);
  };
  return (
    <>
      <PageHead kicker={<><LocLink href="/prints">{m.breadcrumb}</LocLink> / {meta.cap[locale]}</>} title={meta.cap[locale]}>
        <p className="mono muted">{fmt(m.meta, { place: info.place, time: info.time })}</p>
      </PageHead>
      <div className="container split split--aside">
        <div className="stack">
          <div className="ph wm ph--hard-blue" style={{ aspectRatio: `${meta.w} / ${meta.h}`, maxHeight: '80svh' }}>
            <Media id={id} priority sizes="(min-width: 1024px) 60vw, 95vw" />
          </div>
          <p className="mono muted">{m.preview} · {t.watermarkNote}</p>
        </div>
        <aside className="box box--pad-lg stack" style={{ padding: '1.75rem' }}>
          <fieldset className="stack--sm stack" style={{ border: 0, padding: 0, margin: 0 }}>
            <legend className="sr-only">{m.personal}</legend>
            <RadioCard name="licence" checked={licence === 'personal'} onChange={() => setLicence('personal')} title={m.personal} sub={m.personalSub} price={money(brand.licences.personal)} />
            <RadioCard name="licence" checked={licence === 'commercial'} onChange={() => setLicence('commercial')} title={m.commercial} sub={m.commercialSub} price={money(brand.licences.commercial)} />
          </fieldset>
          <div>
            <p className="mono muted">{m.receive}</p>
            <ul style={{ paddingInlineStart: '1.25rem', marginBlockStart: '0.5rem' }}>
              {m.receiveItems.map((x) => <li key={x}>{fmt(x, { w: meta.w, h: meta.h, d: brand.downloadDays })}</li>)}
            </ul>
          </div>
          <Button onClick={add} block>{inCart ? m.inCart : t.btn.addToCart}</Button>
          {inCart && <Button href="/cart" variant="ghost" block>{m.viewCart}</Button>}
        </aside>
      </div>
      {more.length > 0 && (
        <section className="section">
          <div className="container stack">
            <h2 className="display-3"><Rich text={m.more} /></h2>
            <ul className="cols-4" style={{ listStyle: 'none', padding: 0 }}>
              {more.map((p) => <li key={p}><LocLink href={`/prints/${p}`} className="ph ph--portrait wm zoom" style={{ display: 'block' }}><Media id={p} sizes="(min-width: 1024px) 22vw, 45vw" /></LocLink></li>)}
            </ul>
            <LocLink href="/prints" className="link-underline">{m.allPrints}</LocLink>
          </div>
        </section>
      )}
      <div style={{ blockSize: '6rem' }} />
    </>
  );
}

/* ------------------------------------------------------------------ cart */
export function CartPage({ m }: { m: Site['cart'] }) {
  const { t, locale } = useI18n();
  const demo = useDemo();
  const money = useFormatMoney();
  const user = currentUser(demo);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [ok, setOk] = useState(false);
  const [news, setNews] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [done, setDone] = useState<Order | null>(null);
  const items = demo.cart;
  const total = items.reduce((s, c) => s + priceOf(c.licence), 0);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const n = name || (user ? user.name : '');
    const em = email || (user ? user.email : '');
    const next: Record<string, string> = {};
    if (!n.trim()) next.name = t.forms.required;
    if (!/.+@.+\..+/.test(em)) next.email = t.forms.email;
    if (!ok) next.ok = t.forms.terms;
    setErrors(next);
    if (Object.keys(next).length > 0) return;
    if (!brand.acceptOrders) return setErrors({ form: m.justTaken });
    const order = placeOrder(n, em);
    if (order) setDone(order);
  };

  if (done) {
    return (
      <>
        <PageHead kicker={<Steps items={m.steps} current={3} />} title={m.thanksTitle} lead={fmt(m.thanksText, { ref: done.ref, email: done.email })} />
        <div className="container" style={{ paddingBlockEnd: '6rem' }}><Button href="/account/orders">{m.myOrders}</Button></div>
      </>
    );
  }
  if (items.length === 0) {
    return (
      <>
        <PageHead kicker={<Steps items={m.steps} current={0} />} title={m.emptyTitle} lead={m.emptyText} />
        <div className="container" style={{ paddingBlockEnd: '6rem' }}><Button href="/prints">{m.browse}</Button></div>
      </>
    );
  }

  return (
    <>
      <PageHead kicker={<Steps items={m.steps} current={1} />} title={m.title} />
      <div className="container split split--aside">
        <form onSubmit={submit} noValidate className="stack--lg stack">
          <section className="stack">
            <h2 className="heading">{fmt(m.items, { n: items.length })}</h2>
            <ul className="stack--sm stack" style={{ listStyle: 'none', padding: 0 }}>
              {items.map((c) => (
                <li key={c.photo} className="box" style={{ display: 'grid', gridTemplateColumns: '6rem 1fr auto', gap: '1rem', alignItems: 'center', padding: '0.75rem' }}>
                  <div className="ph wm" style={{ aspectRatio: '1 / 1' }}><Media id={c.photo} sizes="6rem" /></div>
                  <div><b>{photo(c.photo).cap[locale]}</b><p className="mono muted">{m.licence[c.licence]}</p></div>
                  <div className="stack--sm stack" style={{ justifyItems: 'end' }}>
                    <b className="tabular">{money(priceOf(c.licence))}</b>
                    <button type="button" className="tbtn tbtn--line" onClick={() => removeFromCart(c.photo)}>{t.btn.remove}</button>
                  </div>
                </li>
              ))}
            </ul>
          </section>
          <section className="stack">
            <h2 className="heading">{m.where}</h2>
            <div className="form-grid form-grid--2">
              <TextField label={m.name} value={name || user?.name || ''} onChange={(e) => setName(e.target.value)} error={errors.name} autoComplete="name" />
              <TextField label={m.email} hint={m.emailHint} type="email" inputMode="email" value={email || user?.email || ''} onChange={(e) => setEmail(e.target.value)} error={errors.email} autoComplete="email" />
            </div>
          </section>
          <fieldset className="stack--sm stack" style={{ border: 0, padding: 0, margin: 0 }}>
            <legend className="heading">{m.pay}</legend>
            <RadioCard name="pay" defaultChecked title={m.bank} sub={m.bankSub} />
            <RadioCard name="pay" disabled title={m.card} sub={m.cardSub} />
          </fieldset>
          <CheckField label={m.licenceOk} checked={ok} onChange={(e) => setOk(e.target.checked)} error={errors.ok} />
          <CheckField label={m.newsletter} checked={news} onChange={(e) => setNews(e.target.checked)} />
          {errors.form && <p className="notice" role="alert">{errors.form}</p>}
          <div className="inline">
            <Button type="submit">{m.place}</Button>
            <button type="button" className="tbtn tbtn--line" onClick={() => clearCart()}>{t.btn.remove}</button>
          </div>
        </form>
        <aside className="box box--pad-lg stack" style={{ padding: '1.75rem', position: 'sticky', insetBlockStart: 'calc(var(--header-h) + 1rem)' }}>
          <h2 className="heading">{m.summary}</h2>
          <Kv k={fmt(m.files, { n: items.length, licence: '' }).replace(/ · $/, '')}>{money(total)}</Kv>
          <Kv k={m.tax}>{m.taxIncl}</Kv>
          <Kv k={m.total}><b>{money(total)}</b></Kv>
          <p className="small muted">{fmt(m.fine, { d: brand.downloadDays })}</p>
        </aside>
      </div>
      <div style={{ blockSize: '6rem' }} />
    </>
  );
}
