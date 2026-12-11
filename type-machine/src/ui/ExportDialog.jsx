import React, { useEffect, useRef, useState } from 'react';
import { FORMATS, totalDuration } from '../engine/project.js';
import { exportMP4, checkEncoder } from '../engine/exporter.js';

export default function ExportDialog({ project, onClose, onFps }) {
  const [formatId, setFormatId] = useState(project.format);
  const [fps, setFps] = useState(project.fps);
  const total = totalDuration(project);
  const [duration, setDuration] = useState(Number(total.toFixed(2)));
  const [filename, setFilename] = useState(
    (project.name || 'blanko').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') + '-' + project.format
  );
  const [enc, setEnc] = useState(null);
  const [state, setState] = useState({ phase: 'idle', frame: 0, total: 0 });
  const [error, setError] = useState(null);
  const abort = useRef(null);
  const t0 = useRef(0);

  useEffect(() => { checkEncoder().then(setEnc); }, []);
  useEffect(() => {
    setFilename((f) => f.replace(/-(mobile|desktop)$/, '') + '-' + formatId);
  }, [formatId]);

  const busy = state.phase === 'render' || state.phase === 'encode' || state.phase === 'start';
  const F = FORMATS[formatId];

  const run = async () => {
    setError(null);
    abort.current = new AbortController();
    t0.current = performance.now();
    setState({ phase: 'start', frame: 0, total: Math.round(duration * fps) });
    try {
      const res = await exportMP4({
        project, formatId, fps, duration, filename,
        signal: abort.current.signal,
        onProgress: (p) => setState(p),
      });
      setState({ phase: 'done', frame: res.frames, total: res.frames, size: res.size, secs: (performance.now() - t0.current) / 1000 });
    } catch (e) {
      if (e.name === 'AbortError') setState({ phase: 'idle', frame: 0, total: 0 });
      else { setError(e.message); setState({ phase: 'idle', frame: 0, total: 0 }); }
    }
  };

  const pct = state.total ? Math.round((100 * state.frame) / state.total) : 0;

  return (
    <div className="modal-bg" onMouseDown={(e) => e.target === e.currentTarget && !busy && onClose()}>
      <div className="modal">
        <header>
          <span>EXPORT MP4</span>
          <button className="mini" disabled={busy} onClick={onClose}>Close</button>
        </header>
        <div className="modal-b">
          <div className="row"><label className="lbl">Filename</label>
            <div className="ctl"><input className="field" value={filename} disabled={busy} onChange={(e) => setFilename(e.target.value)} /><i className="ext">.mp4</i></div>
          </div>
          <div className="row"><label className="lbl">Format</label>
            <div className="ctl seg">
              {Object.values(FORMATS).map((f) => (
                <button key={f.id} disabled={busy} className={formatId === f.id ? 'on' : ''} onClick={() => setFormatId(f.id)}>
                  {f.name} {f.label} · {f.width}×{f.height}
                </button>
              ))}
            </div>
          </div>
          <div className="row"><label className="lbl">Frame rate</label>
            <div className="ctl seg">
              {[30, 60].map((f) => <button key={f} disabled={busy} className={fps === f ? 'on' : ''} onClick={() => { setFps(f); onFps(f); }}>{f} FPS</button>)}
            </div>
          </div>
          <div className="row"><label className="lbl">Duration</label>
            <div className="ctl">
              <input className="field short" type="number" min={0.5} step={0.5} value={duration} disabled={busy} onChange={(e) => setDuration(Math.max(0.1, Number(e.target.value) || 0.1))} />
              <i className="ext">s</i>
              <button className="mini" disabled={busy} onClick={() => setDuration(Number(total.toFixed(2)))}>1× loop</button>
              <button className="mini" disabled={busy} onClick={() => setDuration(Number((total * 2).toFixed(2)))}>2×</button>
              <button className="mini" disabled={busy} onClick={() => setDuration(15)}>15s</button>
            </div>
          </div>
          <p className="spec">
            H.264 High · yuv420p · BT.709 · fast-start · {F.width}×{F.height} · {fps} fps · {Math.round(duration * fps)} frames · no watermark · no UI
            {duration > total + 0.01 ? ` · animation loops ${(duration / total).toFixed(2)}×` : ''}
          </p>
          <p className={'enc ' + (enc ? (enc.ok ? 'ok' : 'bad') : '')}>
            {enc ? (enc.ok ? 'ENCODER READY — FFmpeg ' + ((enc.version || '').match(/version (\S+)/) || [, ''])[1] + ' · libx264' : 'ENCODER OFFLINE — ' + enc.error) : 'Checking encoder…'}
          </p>
          <div className="progress">
            <div className="bar" style={{ width: (state.phase === 'done' ? 100 : pct) + '%' }} />
            <span>
              {state.phase === 'idle' && 'Ready'}
              {state.phase === 'start' && 'Starting…'}
              {state.phase === 'render' && `Rendering frame ${state.frame} / ${state.total} — ${pct}%`}
              {state.phase === 'encode' && 'Finalising MP4…'}
              {state.phase === 'done' && `Done — ${state.total} frames, ${(state.size / 1048576).toFixed(1)} MB in ${state.secs.toFixed(1)}s. Download started.`}
            </span>
          </div>
          {error && <p className="err">{error}</p>}
        </div>
        <footer>
          {busy ? (
            <button className="btn-ghost" onClick={() => abort.current && abort.current.abort()}>Cancel export</button>
          ) : (
            <button className="btn-export" disabled={!enc || !enc.ok} onClick={run}>Render MP4</button>
          )}
        </footer>
      </div>
    </div>
  );
}
