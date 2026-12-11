import React, { useRef } from 'react';
import { Group, Row, Slider, Seg, Toggle, Select, ColorRow } from './Controls.jsx';
import { FORMATS, PRESETS, PRESET_INFO, DEFAULT_FONT, defaultFormatOverride } from '../engine/project.js';
import { EASE_LABELS } from '../engine/presets.js';
import { COMBOS } from '../engine/colors.js';

// ------------------------------------------------------------------ TYPE

export function TypePanel({ seq, project, onTypo, onSeq, onFormat, onUploadFont, onApplyTypoAll }) {
  const fileRef = useRef(null);
  const t = seq.typo;
  const fid = project.format;
  const fo = seq.formats[fid];
  const fonts = [{ value: DEFAULT_FONT, label: DEFAULT_FONT }, ...project.fonts.map((f) => ({ value: f.family, label: f.family }))];

  return (
    <div className="panel">
      <Group title="Copy">
        <textarea
          className="copy"
          value={seq.text}
          rows={3}
          spellCheck={false}
          onChange={(e) => onSeq({ text: e.target.value })}
          placeholder="Type your words. Enter = manual line break."
        />
      </Group>

      <Group title="Typography" aside={<button className="mini" onClick={onApplyTypoAll} title="Copy these type settings to every sequence">Apply to all</button>}>
        <Row label="Font">
          <Select value={t.font} options={fonts} onChange={(v) => onTypo({ font: v })} />
          <button className="mini" onClick={() => fileRef.current.click()} title="Upload TTF, OTF or WOFF2">+ Font</button>
          <input
            ref={fileRef}
            type="file"
            accept=".ttf,.otf,.woff2,.woff,font/ttf,font/otf,font/woff2"
            hidden
            onChange={(e) => { const f = e.target.files[0]; e.target.value = ''; if (f) onUploadFont(f); }}
          />
        </Row>
        <Slider label="Weight" value={t.weight} min={100} max={900} step={100} onChange={(v) => onTypo({ weight: v })} />
        <Slider label="Size" value={t.size} min={10} max={t.fit ? 300 : 600} step={1} unit={t.fit ? '%' : 'pt'} onChange={(v) => onTypo({ size: v })}
          hint={t.fit ? 'Percent of auto-fit size. Over 100% bleeds off canvas.' : 'Absolute size (×4 px at export resolution)'} />
        <Slider label="Tracking" value={t.tracking} min={-25} max={40} step={0.5} unit="%" onChange={(v) => onTypo({ tracking: v })} />
        <Slider label="Leading" value={t.lineHeight} min={50} max={200} step={1} unit="%" onChange={(v) => onTypo({ lineHeight: v })} />
        <Slider label="Scale X" value={t.scaleX} min={20} max={400} step={1} unit="%" onChange={(v) => onTypo({ scaleX: v })} />
        <Slider label="Scale Y" value={t.scaleY} min={20} max={400} step={1} unit="%" onChange={(v) => onTypo({ scaleY: v })} />
        <Row label="Align">
          <Seg value={t.align} options={[{ value: 'left', label: 'L' }, { value: 'center', label: 'C' }, { value: 'right', label: 'R' }]} onChange={(v) => onTypo({ align: v })} />
        </Row>
        <Toggle label="Fit canvas" value={t.fit} onChange={(v) => onTypo({ fit: v })} hint="Automatically size the type block to the canvas" />
        <Toggle label="Auto breaks" value={t.autoBreak} onChange={(v) => onTypo({ autoBreak: v })} hint="Choose the strongest line breaks per format (ignored when copy has manual breaks)" />
        <Toggle label="Uppercase" value={t.uppercase} onChange={(v) => onTypo({ uppercase: v })} />
      </Group>

      <Group
        title={`Composition — ${FORMATS[fid].name} ${FORMATS[fid].label}`}
        aside={<button className="mini" onClick={() => onFormat(defaultFormatOverride())}>Reset</button>}
      >
        <textarea
          className="copy small"
          value={fo.text}
          rows={2}
          spellCheck={false}
          onChange={(e) => onFormat({ text: e.target.value })}
          placeholder={`Line-break override for ${FORMATS[fid].name} (blank = auto)`}
        />
        <Slider label="Size" value={fo.size} min={10} max={300} step={1} unit="%" onChange={(v) => onFormat({ size: v })} />
        <Slider label="Pos X" value={fo.offsetX} min={-60} max={60} step={0.5} unit="%" onChange={(v) => onFormat({ offsetX: v })} />
        <Slider label="Pos Y" value={fo.offsetY} min={-60} max={60} step={0.5} unit="%" onChange={(v) => onFormat({ offsetY: v })} />
      </Group>
    </div>
  );
}

// ------------------------------------------------------------------ COLOUR

export function ColourPanel({ seq, project, onColors, onProject }) {
  const c = seq.colors;
  const cyc = project.cycle;
  return (
    <Group title="Colour">
      <ColorRow label="Type" value={c.fg} onChange={(v) => onColors({ fg: v })} />
      <ColorRow label="Ground" value={c.bg} onChange={(v) => onColors({ bg: v })} />
      <Row label="Combos">
        <div className="combos">
          {COMBOS.map((k, i) => (
            <button key={i} className="combo" style={{ background: k.bg, color: k.fg }} onClick={() => onColors({ fg: k.fg, bg: k.bg })} title={`${k.fg} on ${k.bg}`}>
              Aa
            </button>
          ))}
        </div>
      </Row>
      <Row label="Invert">
        <button className={'tog' + (c.invert ? ' on' : '')} onClick={() => onColors({ invert: !c.invert })}><span />{c.invert ? 'ON' : 'OFF'}</button>
        <button className="mini" onClick={() => onColors({ fg: c.bg, bg: c.fg })}>Swap</button>
      </Row>
      <Row label="Auto cycle" hint="Project-wide automatic colour cycling">
        <Seg small value={cyc.mode} options={[{ value: 'off', label: 'Off' }, { value: 'sequence', label: 'Per seq' }, { value: 'beat', label: 'On beat' }]}
          onChange={(v) => onProject({ cycle: { ...cyc, mode: v } })} />
      </Row>
      {cyc.mode === 'beat' && (
        <Slider label="Beat" value={cyc.beat} min={0.1} max={2} step={0.05} unit="s" onChange={(v) => onProject({ cycle: { ...cyc, beat: v } })} />
      )}
    </Group>
  );
}

// ------------------------------------------------------------------ MOTION

export function MotionPanel({ seq, project, onSeq, onMotion, onProject }) {
  const m = seq.motion;
  return (
    <Group title="Motion">
      <div className="presets">
        {PRESETS.map((p) => (
          <button key={p} className={seq.preset === p ? 'on' : ''} onClick={() => onSeq({ preset: p })} title={PRESET_INFO[p]}>
            {p}
          </button>
        ))}
      </div>
      <p className="note">{PRESET_INFO[seq.preset]}</p>
      <Slider label="Intensity" value={m.intensity} min={0} max={100} step={1} unit="%" onChange={(v) => onMotion({ intensity: v })} />
      <Slider label="Speed" value={m.speed} min={0.25} max={3} step={0.05} unit="×" onChange={(v) => onMotion({ speed: v })} />
      <Slider label="In" value={m.inDur} min={0.04} max={2} step={0.01} unit="s" onChange={(v) => onMotion({ inDur: v })} />
      <Slider label="Hold" value={m.hold} min={0} max={6} step={0.05} unit="s" onChange={(v) => onMotion({ hold: v })} />
      <Slider label="Out" value={m.outDur} min={0.04} max={2} step={0.01} unit="s" onChange={(v) => onMotion({ outDur: v })} />
      <Row label="Easing">
        <Select value={m.ease} options={Object.entries(EASE_LABELS).map(([value, label]) => ({ value, label }))} onChange={(v) => onMotion({ ease: v })} />
      </Row>
      <Row label="Direction">
        <Seg small value={m.direction} onChange={(v) => onMotion({ direction: v })}
          options={[{ value: 'left', label: '←' }, { value: 'right', label: '→' }, { value: 'up', label: '↑' }, { value: 'down', label: '↓' }, { value: 'alternate', label: '⇄' }]} />
      </Row>
      <Row label="Entry">
        <Seg small value={m.entry} options={[{ value: 'animate', label: 'Animate' }, { value: 'cut', label: 'Cut' }]} onChange={(v) => onMotion({ entry: v })} />
      </Row>
      <Row label="Exit">
        <Seg small value={m.exit} options={[{ value: 'animate', label: 'Animate' }, { value: 'cut', label: 'Cut' }]} onChange={(v) => onMotion({ exit: v })} />
      </Row>
      <Slider label="Seq delay" value={project.gap} min={0} max={2} step={0.05} unit="s" onChange={(v) => onProject({ gap: v })} hint="Delay between every sequence (project-wide)" />
    </Group>
  );
}
