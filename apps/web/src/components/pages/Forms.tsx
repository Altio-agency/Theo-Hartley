'use client';

import { useState, type FormEvent } from 'react';
import { brand } from '@/data/brand.config';
import { legalDocs, type LegalDoc } from '@/data/site';
import { fmt, type Messages } from '@/i18n';
import { whatsappLink } from '@/lib/format';
import { useI18n } from '@/lib/i18n-client';
import { sendMessage } from '@/lib/store';
import { CheckField, Honeypot, RadioCard, SelectField, TextAreaField, TextField } from '@/components/ui/Fields';
import { PageHead } from '@/components/ui/PageHead';
import { useToast } from '@/components/ui/Toast';
import { Button, Eyebrow, LocLink, Rich } from '@/components/ui/Primitives';

/* --------------------------------------------------------------- contact */
export function ContactPage({ m }: { m: Messages['site']['contact'] }) {
  const { t } = useI18n();
  const toast = useToast();
  const [form, setForm] = useState({ name: '', email: '', topic: m.topics[0], body: '', consent: false });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [sent, setSent] = useState(false);

  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const trap = (e.currentTarget.elements.namedItem('website') as HTMLInputElement | null)?.value;
    const next: Record<string, string> = {};
    if (!form.name.trim()) next.name = t.forms.required;
    if (!/.+@.+\..+/.test(form.email)) next.email = t.forms.email;
    if (form.body.trim().length < 5) next.body = t.forms.required;
    if (!form.consent) next.consent = t.forms.terms;
    setErrors(next);
    if (Object.keys(next).length > 0 || trap) return;
    sendMessage({ name: form.name, email: form.email, topic: form.topic, body: form.body });
    setSent(true);
    toast(t.forms.sent);
  };

  return (
    <>
      <PageHead kicker={m.kicker} title={m.title} lead={m.lead} />
      <div className="container split split--wide-left" style={{ paddingBlockStart: '1rem' }}>
        <div className="box box--pad-lg" style={{ padding: '2rem' }}>
          {sent ? (
            <div className="stack" role="status">
              <h2 className="heading">{t.forms.sent}</h2>
              <p className="muted">{t.forms.demoNote}</p>
            </div>
          ) : (
            <form onSubmit={submit} noValidate className="stack">
              <h2 className="heading">{m.send}</h2>
              <div className="form-grid form-grid--2">
                <TextField label={m.name} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} error={errors.name} autoComplete="name" />
                <TextField label={m.email} type="email" inputMode="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} error={errors.email} autoComplete="email" />
              </div>
              <SelectField label={m.topic} value={form.topic} onChange={(e) => setForm({ ...form, topic: e.target.value })}>
                {m.topics.map((x) => <option key={x}>{x}</option>)}
              </SelectField>
              <TextAreaField label={m.message} placeholder={m.messagePh} rows={6} value={form.body} onChange={(e) => setForm({ ...form, body: e.target.value })} error={errors.body} />
              <CheckField label={m.consent} checked={form.consent} onChange={(e) => setForm({ ...form, consent: e.target.checked })} error={errors.consent} />
              <Honeypot />
              <div><Button type="submit">{m.submit}</Button></div>
              {brand.demoMode && <p className="hint">{t.forms.demoNote}</p>}
            </form>
          )}
        </div>
        <aside className="stack">
          <div className="box box--blue blue-block box--pad-lg stack--sm stack" style={{ padding: '1.75rem' }}>
            <p className="mono muted">{m.fastest}</p>
            <Button href={whatsappLink('Hello')} variant="lime" block>{m.wa}</Button>
          </div>
          <dl className="box box--pad stack--sm stack">
            <div><dt className="mono muted">{m.emailLabel}</dt><dd><a className="link-underline" href={`mailto:${brand.email}`}>{brand.email}</a></dd></div>
            <div><dt className="mono muted">{m.wa}</dt><dd>{brand.phone}</dd></div>
            <div><dt className="mono muted">{m.basedIn}</dt><dd>{brand.base}</dd></div>
            <div><dt className="mono muted">{m.reply}</dt><dd>{m.replyValue}</dd></div>
          </dl>
        </aside>
      </div>
      <div style={{ blockSize: '6rem' }} />
    </>
  );
}

/* ---------------------------------------------------------- data request */
export function DataRequestPage({ m }: { m: Messages['site']['data'] }) {
  const { t } = useI18n();
  const [kind, setKind] = useState(0);
  const [email, setEmail] = useState('');
  const [extra, setExtra] = useState('');
  const [err, setErr] = useState('');
  const [sent, setSent] = useState(false);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!/.+@.+\..+/.test(email)) return setErr(t.forms.email);
    setErr('');
    sendMessage({ name: email, email, topic: m.kinds[kind].t, body: extra || m.kinds[kind].d });
    setSent(true);
  };
  return (
    <>
      <PageHead kicker={m.kicker} title={m.title} lead={m.lead} />
      <div className="container split split--wide-left">
        {sent ? (
          <p className="notice" role="status">{m.sent}</p>
        ) : (
          <form onSubmit={submit} noValidate className="stack">
            <fieldset className="stack--sm stack" style={{ border: 0, padding: 0, margin: 0 }}>
              <legend className="heading">{m.what}</legend>
              {m.kinds.map((k, i) => <RadioCard key={k.t} name="kind" checked={kind === i} onChange={() => setKind(i)} title={k.t} sub={k.d} />)}
            </fieldset>
            <TextField label={m.email} type="email" inputMode="email" value={email} onChange={(e) => setEmail(e.target.value)} error={err} autoComplete="email" />
            <TextAreaField label={m.extra} placeholder={m.extraPh} rows={4} value={extra} onChange={(e) => setExtra(e.target.value)} />
            <div><Button type="submit">{m.submit}</Button></div>
          </form>
        )}
        <aside className="stack">
          <h2 className="heading">{m.how}</h2>
          <ol className="stack--sm stack" style={{ listStyle: 'none', padding: 0 }}>
            {m.steps.map((s, i) => <li key={s.t} className="box box--pad"><b>{i + 1}. {s.t}</b><p className="muted small">{s.d}</p></li>)}
          </ol>
          <p className="notice">{m.promise}</p>
        </aside>
      </div>
      <div style={{ blockSize: '6rem' }} />
    </>
  );
}

/* ----------------------------------------------------------------- legal */
export function LegalPage({ m, doc }: { m: Messages['legal']; doc: LegalDoc }) {
  const d = m.docs[doc];
  return (
    <>
      <PageHead kicker={fmt(m.version, { v: '1.0' })} title={d.title}>
        <p className="notice">{m.notice}</p>
      </PageHead>
      <div className="container split split--aside">
        <div className="prose">
          {d.sections.map((s, i) => (
            <section key={s.h} id={`s${i + 1}`}>
              <h2>{s.h}</h2>
              <p>{s.p}</p>
            </section>
          ))}
        </div>
        <aside className="stack" style={{ position: 'sticky', insetBlockStart: 'calc(var(--header-h) + 1rem)' }}>
          <div className="box box--pad">
            <p className="mono muted">{m.onThisPage}</p>
            <ol style={{ paddingInlineStart: '1.25rem', marginBlockStart: '0.75rem' }}>
              {d.sections.map((s, i) => <li key={s.h}><a href={`#s${i + 1}`} className="link-underline">{s.h}</a></li>)}
            </ol>
          </div>
          <div className="box box--pad">
            <p className="mono muted">{m.other}</p>
            <ul className="stack--sm stack" style={{ listStyle: 'none', padding: 0, marginBlockStart: '0.75rem' }}>
              {legalDocs.filter((x) => x !== doc).map((x) => <li key={x}><LocLink href={`/legal/${x}`} className="link-underline">{m.names[x]}</LocLink></li>)}
            </ul>
          </div>
        </aside>
      </div>
      <div style={{ blockSize: '6rem' }} />
    </>
  );
}

/* ------------------------------------------------------------- not found */
export function NotFoundView({ m }: { m: Messages['site']['notFound'] }) {
  return (
    <div className="container page-head stack" style={{ minHeight: '70svh', alignContent: 'center' }}>
      <Eyebrow>{m.kicker}</Eyebrow>
      <h1 className="display-1">{m.title}</h1>
      <p className="lead">{m.text}</p>
      <div className="inline">
        <Button href="/">{m.home}</Button>
        <LocLink href="/journeys" className="link-underline">{m.journeys}</LocLink>
      </div>
    </div>
  );
}

export { Rich };
