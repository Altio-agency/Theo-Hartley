'use client';

import { useId, type ComponentProps, type ReactNode } from 'react';

type Common = { label: ReactNode; hint?: ReactNode; error?: string | null };

function Wrap({ id, label, hint, error, children }: Common & { id: string; children: ReactNode }) {
  return (
    <div className="field">
      <label className="field__label" htmlFor={id}>
        {label}
      </label>
      {children}
      {hint && !error && (
        <div className="field__hint" id={`${id}-hint`}>
          {hint}
        </div>
      )}
      {error && (
        <div className="field__error" id={`${id}-err`} role="alert">
          {error}
        </div>
      )}
    </div>
  );
}

const describedBy = (id: string, hint: unknown, error: unknown) => (error ? `${id}-err` : hint ? `${id}-hint` : undefined);

export function TextField({ label, hint, error, ...props }: Common & ComponentProps<'input'>) {
  const uid = useId();
  const id = props.id ?? uid;
  return (
    <Wrap id={id} label={label} hint={hint} error={error}>
      <input id={id} className="input" aria-invalid={error ? true : undefined} aria-describedby={describedBy(id, hint, error)} {...props} />
    </Wrap>
  );
}

export function SelectField({ label, hint, error, children, ...props }: Common & ComponentProps<'select'>) {
  const uid = useId();
  const id = props.id ?? uid;
  return (
    <Wrap id={id} label={label} hint={hint} error={error}>
      <select id={id} className="input" aria-invalid={error ? true : undefined} aria-describedby={describedBy(id, hint, error)} {...props}>
        {children}
      </select>
    </Wrap>
  );
}

export function TextAreaField({ label, hint, error, ...props }: Common & ComponentProps<'textarea'>) {
  const uid = useId();
  const id = props.id ?? uid;
  return (
    <Wrap id={id} label={label} hint={hint} error={error}>
      <textarea id={id} className="input" aria-invalid={error ? true : undefined} aria-describedby={describedBy(id, hint, error)} {...props} />
    </Wrap>
  );
}

export function CheckField({ label, error, ...props }: { label: ReactNode; error?: string | null } & Omit<ComponentProps<'input'>, 'type'>) {
  const uid = useId();
  return (
    <div>
      <label className="check" htmlFor={props.id ?? uid}>
        <input id={props.id ?? uid} type="checkbox" aria-invalid={error ? true : undefined} {...props} />
        <span>{label}</span>
      </label>
      {error && (
        <div className="field__error" role="alert" style={{ marginBlockStart: '0.25rem' }}>
          {error}
        </div>
      )}
    </div>
  );
}

export function RadioCard({ title, sub, price, ...props }: { title: ReactNode; sub?: ReactNode; price?: ReactNode } & Omit<ComponentProps<'input'>, 'type' | 'title'>) {
  return (
    <label className="radio-card">
      <input type="radio" {...props} />
      <span className="radio-card__body">
        <span className="radio-card__title">{title}</span>
        {sub && <span className="hint" style={{ display: 'block' }}>{sub}</span>}
      </span>
      {price && <span className="radio-card__price">{price}</span>}
    </label>
  );
}

export function Toggle({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return <button type="button" role="switch" aria-checked={checked} aria-label={label} className="toggle" onClick={() => onChange(!checked)} />;
}

export const Honeypot = () => (
  <div className="honeypot" aria-hidden="true">
    <label>
      Leave this empty
      <input type="text" name="website" tabIndex={-1} autoComplete="off" />
    </label>
  </div>
);
