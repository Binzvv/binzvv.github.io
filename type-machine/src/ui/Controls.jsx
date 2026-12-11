import React, { useEffect, useState } from 'react';
import { normalizeHex, SWATCHES } from '../engine/colors.js';

export function Group({ title, children, aside }) {
  return (
    <section className="group">
      <header className="group-h">
        <span>{title}</span>
        {aside}
      </header>
      <div className="group-b">{children}</div>
    </section>
  );
}

export function Row({ label, children, hint }) {
  return (
    <div className="row" title={hint}>
      <label className="lbl">{label}</label>
      <div className="ctl">{children}</div>
    </div>
  );
}

function fmt(v, step) {
  const d = step < 1 ? Math.min(3, String(step).split('.')[1]?.length || 2) : 0;
  return Number(v).toFixed(d);
}

export function Slider({ label, value, min, max, step = 1, unit = '', onChange, hint }) {
  const [draft, setDraft] = useState(null);
  return (
    <Row label={label} hint={hint}>
      <input
        className="range"
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        onDoubleClick={() => hint && null}
      />
      <span className="num">
        <input
          value={draft ?? fmt(value, step)}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={() => {
            const n = Number(draft);
            if (draft !== null && Number.isFinite(n)) onChange(n);
            setDraft(null);
          }}
          onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); if (e.key === 'Escape') { setDraft(null); e.currentTarget.blur(); } }}
        />
        <i>{unit}</i>
      </span>
    </Row>
  );
}

export function Seg({ value, options, onChange, small }) {
  return (
    <div className={'seg' + (small ? ' small' : '')}>
      {options.map((o) => {
        const v = typeof o === 'object' ? o.value : o;
        const l = typeof o === 'object' ? o.label : o;
        return (
          <button key={v} className={v === value ? 'on' : ''} onClick={() => onChange(v)} title={typeof o === 'object' ? o.title : undefined}>
            {l}
          </button>
        );
      })}
    </div>
  );
}

export function Toggle({ label, value, onChange, hint }) {
  return (
    <Row label={label} hint={hint}>
      <button className={'tog' + (value ? ' on' : '')} onClick={() => onChange(!value)}>
        <span />
        {value ? 'ON' : 'OFF'}
      </button>
    </Row>
  );
}

export function Select({ value, options, onChange }) {
  return (
    <select className="dropdown" value={value} onChange={(e) => onChange(e.target.value)}>
      {options.map((o) => (
        <option key={o.value} value={o.value}>{o.label}</option>
      ))}
    </select>
  );
}

export function ColorRow({ label, value, onChange }) {
  const [draft, setDraft] = useState(value);
  useEffect(() => setDraft(value), [value]);
  return (
    <Row label={label}>
      <div className="colorrow">
        {SWATCHES.map((s) => (
          <button
            key={s.hex}
            className={'sw' + (s.hex.toUpperCase() === value.toUpperCase() ? ' on' : '')}
            style={{ background: s.hex }}
            title={s.name + ' ' + s.hex}
            onClick={() => onChange(s.hex)}
          />
        ))}
        <span className="hex">
          <span className="chip" style={{ background: value }}>
            <input type="color" value={value} onChange={(e) => onChange(normalizeHex(e.target.value))} />
          </span>
          <input
            value={draft}
            spellCheck={false}
            onChange={(e) => setDraft(e.target.value)}
            onBlur={() => { const h = normalizeHex(draft, null); if (h) onChange(h); else setDraft(value); }}
            onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
          />
        </span>
      </div>
    </Row>
  );
}
