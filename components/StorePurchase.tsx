'use client';

import { useState } from 'react';
import { DEFAULT_FORMAT_ID, formatAction, secondaryLink, type BookFormat } from '@/lib/store';

export function StorePurchase({ formats }: { formats: readonly BookFormat[] }) {
  const initial =
    formats.find((format) => format.id === DEFAULT_FORMAT_ID)?.id ??
    formats.find((format) => format.url)?.id ??
    formats[0]?.id;
  const [selectedId, setSelectedId] = useState(initial);
  const selected = formats.find((format) => format.id === selectedId) ?? formats[0];

  if (!selected) return null;

  const action = formatAction(selected);
  const secondary = secondaryLink(selected);

  return (
    <div className="store-purchase">
      <fieldset className="store-formats">
        <legend>Format</legend>
        <div className="store-pills">
          {formats.map((format) => {
            const selectedFormat = format.id === selected.id;
            return (
              <label className={selectedFormat ? 'store-pill is-selected' : 'store-pill'} key={format.id}>
                <input
                  type="radio"
                  name="format"
                  value={format.id}
                  checked={selectedFormat}
                  onChange={() => setSelectedId(format.id)}
                />
                {format.name}
              </label>
            );
          })}
        </div>
      </fieldset>

      <p className="store-summary">{selected.summary}</p>

      <a
        className="store-buy"
        href={action.href}
        {...(action.kind === 'buy'
          ? { target: '_blank', rel: 'noopener noreferrer' }
          : { onClick: focusNotify })}
        data-checkout={selected.mode}
        data-format={selected.id}
      >
        {action.label}
        {action.kind === 'buy' ? <span className="store-sr"> (opens in a new tab)</span> : null}
      </a>

      <a
        className="store-secondary"
        href={secondary.href}
        {...(secondary.external ? { target: '_blank', rel: 'noopener noreferrer' } : { onClick: focusNotify })}
      >
        {secondary.label}
        {secondary.external ? <span className="store-sr"> (opens in a new tab)</span> : null}
      </a>
    </div>
  );
}

function focusNotify(event: React.MouseEvent<HTMLAnchorElement>) {
  const input = document.getElementById('store-email');
  if (!input) return;
  event.preventDefault();
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  input.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'center' });
  input.focus({ preventScroll: true });
}
