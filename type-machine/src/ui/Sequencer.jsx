import React, { useEffect, useRef, useState } from 'react';
import { PRESETS, seqDuration, totalDuration } from '../engine/project.js';

const fmtT = (t) => {
  const s = Math.max(0, t);
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${(s % 60).toFixed(2).padStart(5, '0')}`;
};

// ---------------------------------------------------------------- transport

export function Transport({ clock, engine, fps, onFps }) {
  const timeRef = useRef(null);
  const [playing, setPlaying] = useState(clock.playing);
  const [loop, setLoop] = useState(clock.loop);
  useEffect(() => clock.subscribe((c) => {
    if (timeRef.current) timeRef.current.textContent = fmtT(c.t);
    if (c.playing !== playing) setPlaying(c.playing);
  }), [clock, playing]);

  const toggle = () => {
    if (!clock.playing && clock.t >= clock.duration - 0.01) clock.set(0);
    clock.playing = !clock.playing; setPlaying(clock.playing); clock.emit();
  };
  const restart = () => { clock.set(0); clock.playing = true; setPlaying(true); };
  const step = (d) => { clock.playing = false; setPlaying(false); clock.set(clock.t + d / fps); };

  useEffect(() => {
    const k = (e) => {
      if (/INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return;
      if (e.code === 'Space') { e.preventDefault(); toggle(); }
      if (e.key === 'ArrowLeft') step(-1);
      if (e.key === 'ArrowRight') step(1);
      if (e.key === 'Home') restart();
    };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  });

  return (
    <div className="transport">
      <button className="tp" onClick={restart} title="Restart (Home)">⏮</button>
      <button className="tp play" onClick={toggle} title="Play / pause (Space)">{playing ? '❚❚' : '▶'}</button>
      <button className="tp" onClick={() => step(-1)} title="Previous frame (←)">‹</button>
      <button className="tp" onClick={() => step(1)} title="Next frame (→)">›</button>
      <span className="time"><b ref={timeRef}>{fmtT(clock.t)}</b> / {fmtT(engine ? engine.duration : 0)}</span>
      <button className={'tp txt' + (loop ? ' on' : '')} onClick={() => { clock.loop = !clock.loop; setLoop(clock.loop); }}>LOOP</button>
      <span className="sp" />
      <span className="lbl">FPS</span>
      <div className="seg small">
        {[30, 60].map((f) => <button key={f} className={fps === f ? 'on' : ''} onClick={() => onFps(f)}>{f}</button>)}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- timeline

export function Timeline({ clock, engine, selectedId, onSelect }) {
  const bar = useRef(null);
  const head = useRef(null);
  useEffect(() => clock.subscribe((c) => {
    if (head.current && engine) head.current.style.left = (100 * c.t / engine.duration) + '%';
  }), [clock, engine]);

  const scrubTo = (e) => {
    const r = bar.current.getBoundingClientRect();
    const t = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)) * engine.duration;
    clock.set(Math.min(t, engine.duration - 1e-3));
  };
  const down = (e) => {
    if (!engine) return;
    const was = clock.playing;
    clock.playing = false;
    scrubTo(e);
    const mv = (ev) => scrubTo(ev);
    const up = () => { window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', up); clock.playing = was; clock.emit(); };
    window.addEventListener('pointermove', mv);
    window.addEventListener('pointerup', up);
  };
  if (!engine) return null;
  const D = engine.duration;
  const ticks = [];
  for (let s = 0; s <= D + 1e-6; s += D > 20 ? 5 : 1) ticks.push(s);

  return (
    <div className="timeline" ref={bar} onPointerDown={down}>
      <div className="ticks">{ticks.map((s) => <span key={s} style={{ left: (100 * s / D) + '%' }}>{s}s</span>)}</div>
      <div className="lanes">
        {engine.items.map((it) => (
          <div
            key={it.seq.id}
            className={'lane' + (it.seq.id === selectedId ? ' sel' : '')}
            style={{ left: (100 * it.start / D) + '%', width: (100 * (it.end - it.start) / D) + '%', background: it.seq.colors.invert ? it.seq.colors.fg : it.seq.colors.bg, color: it.seq.colors.invert ? it.seq.colors.bg : it.seq.colors.fg }}
            onPointerDown={() => onSelect(it.seq.id)}
          >
            <span>{it.seq.text.replace(/\n/g, ' ')}</span>
          </div>
        ))}
      </div>
      <div className="head" ref={head} />
    </div>
  );
}

// ---------------------------------------------------------------- sequence editor

export function SequenceEditor({ project, selectedId, onSelect, onSeqId, onAdd, onDuplicate, onDelete, onMove, onJump }) {
  const [drag, setDrag] = useState(null);
  return (
    <div className="seqs">
      <div className="seqs-h">
        <span>SEQUENCES <b>{project.sequences.length}</b></span>
        <span>TOTAL <b>{totalDuration(project).toFixed(2)}s</b></span>
        <span className="sp" />
        <button className="mini" onClick={onAdd}>+ Add sequence</button>
      </div>
      <div className="seq-list">
        {project.sequences.map((s, i) => {
          const d = seqDuration(s);
          return (
            <div
              key={s.id}
              className={'seq' + (s.id === selectedId ? ' sel' : '') + (drag === i ? ' drag' : '')}
              onClick={() => { onSelect(s.id); onJump(s.id); }}
              draggable
              onDragStart={(e) => { setDrag(i); e.dataTransfer.effectAllowed = 'move'; }}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => { e.preventDefault(); if (drag != null && drag !== i) onMove(drag, i); setDrag(null); }}
              onDragEnd={() => setDrag(null)}
            >
              <div className="seq-top">
                <span className="idx">{String(i + 1).padStart(2, '0')}</span>
                <span className="swatch" style={{ background: s.colors.bg, color: s.colors.fg }}>A</span>
                <select value={s.preset} onClick={(e) => e.stopPropagation()} onChange={(e) => onSeqId(s.id, { preset: e.target.value })}>
                  {PRESETS.map((p) => <option key={p} value={p}>{p.toUpperCase()}</option>)}
                </select>
              </div>
              <input
                className="seq-text"
                value={s.text.replace(/\n/g, ' / ')}
                title="Use ' / ' for a manual line break"
                onClick={(e) => e.stopPropagation()}
                onFocus={() => onSelect(s.id)}
                onChange={(e) => onSeqId(s.id, { text: e.target.value.replace(/\s*\/\s*/g, '\n') })}
              />
              <div className="seq-bot">
                <label onClick={(e) => e.stopPropagation()}>
                  <input
                    type="number"
                    min={0.1}
                    step={0.05}
                    value={Number(d.toFixed(2))}
                    onChange={(e) => {
                      const nd = Math.max(0.1, Number(e.target.value) || 0.1);
                      const m = s.motion;
                      const io = (m.entry === 'cut' ? 0 : m.inDur) + (m.exit === 'cut' ? 0 : m.outDur);
                      onSeqId(s.id, { motion: { ...m, hold: Math.max(0, nd * m.speed - io) } });
                    }}
                  />s
                </label>
                <span className="sp" />
                <button title="Move left" disabled={i === 0} onClick={(e) => { e.stopPropagation(); onMove(i, i - 1); }}>←</button>
                <button title="Move right" disabled={i === project.sequences.length - 1} onClick={(e) => { e.stopPropagation(); onMove(i, i + 1); }}>→</button>
                <button title="Duplicate" onClick={(e) => { e.stopPropagation(); onDuplicate(s.id); }}>DUP</button>
                <button title="Delete" disabled={project.sequences.length < 2} onClick={(e) => { e.stopPropagation(); onDelete(s.id); }}>DEL</button>
              </div>
            </div>
          );
        })}
        <button className="seq add" onClick={onAdd}>+</button>
      </div>
    </div>
  );
}
