import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Engine } from './engine/engine.js';
import { FORMATS, demoProject, makeSequence, normalizeProject, uid } from './engine/project.js';
import { ensureProjectFonts, fontFromFile, registerFont, clearMeasureCache } from './engine/typography.js';
import { autosave, loadAutosave, saveNamed, loadNamed, listNamed, deleteNamed, downloadJSON } from './engine/storage.js';
import { exportMP4 } from './engine/exporter.js';
import { createClock } from './ui/clock.js';
import Preview from './ui/Preview.jsx';
import { TypePanel, ColourPanel, MotionPanel } from './ui/Panels.jsx';
import { Transport, Timeline, SequenceEditor } from './ui/Sequencer.jsx';
import ExportDialog from './ui/ExportDialog.jsx';

export default function App() {
  const [project, setProject] = useState(null);
  const [selectedId, setSelectedId] = useState(null);
  const [fontsVersion, setFontsVersion] = useState(0);
  const [showExport, setShowExport] = useState(false);
  const [menu, setMenu] = useState(null); // 'open'
  const [saved, setSaved] = useState([]);
  const [toast, setToast] = useState(null);
  const clock = useMemo(() => createClock(), []);
  const importRef = useRef(null);

  const flash = (msg) => { setToast(msg); clearTimeout(flash.t); flash.t = setTimeout(() => setToast(null), 2200); };

  // ------------------------------------------------------------ boot + autosave
  useEffect(() => {
    (async () => {
      let p = null;
      try { const a = await loadAutosave(); if (a) p = normalizeProject(a); } catch (e) { console.warn(e); }
      if (!p) p = demoProject();
      await ensureProjectFonts(p);
      setProject(p);
      setSelectedId(p.sequences[0].id);
      setFontsVersion((v) => v + 1);
    })();
  }, []);

  useEffect(() => {
    if (!project) return;
    const t = setTimeout(() => autosave(project).catch(() => {}), 350);
    return () => clearTimeout(t);
  }, [project]);

  // ------------------------------------------------------------ engine
  const engine = useMemo(() => {
    if (!project) return null;
    try { return new Engine(project, project.format); } catch (e) { console.error(e); return null; }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [project, fontsVersion]);
  useEffect(() => () => engine && engine.dispose(), [engine]);
  useEffect(() => {
    if (engine) { clock.duration = engine.duration; if (clock.t > engine.duration) clock.set(0); clock.emit(); }
  }, [engine, clock]);

  // dev / test hook
  useEffect(() => {
    window.__TM = { project, engine, clock, exportMP4, Engine, setProject };
  }, [project, engine, clock]);

  // ------------------------------------------------------------ mutations
  const update = useCallback((fn) => setProject((p) => fn(p)), []);
  const seq = project && (project.sequences.find((s) => s.id === selectedId) || project.sequences[0]);

  const patchSeqId = useCallback((id, patch) => update((p) => ({
    ...p, sequences: p.sequences.map((s) => (s.id === id ? { ...s, ...patch } : s)),
  })), [update]);
  const patchSeq = (patch) => patchSeqId(seq.id, patch);
  const onTypo = (patch) => patchSeq({ typo: { ...seq.typo, ...patch } });
  const onMotion = (patch) => patchSeq({ motion: { ...seq.motion, ...patch } });
  const onColors = (patch) => patchSeq({ colors: { ...seq.colors, ...patch } });
  const onFormat = (patch) => patchSeq({ formats: { ...seq.formats, [project.format]: { ...seq.formats[project.format], ...patch } } });
  const onProject = (patch) => update((p) => ({ ...p, ...patch }));

  const onApplyTypoAll = () => {
    update((p) => ({ ...p, sequences: p.sequences.map((s) => ({ ...s, typo: { ...seq.typo } })) }));
    flash('Typography applied to all sequences');
  };

  const jumpTo = (id) => {
    const it = engine && engine.items.find((x) => x.seq.id === id);
    if (it) clock.set(it.start + Math.min(it.end - it.start - 0.01, (it.seq.motion.entry === 'cut' ? 0 : it.seq.motion.inDur) / it.seq.motion.speed + 0.05));
  };

  const addSeq = () => {
    const s = makeSequence({
      text: 'NEW WORDS',
      typo: { ...seq.typo },
      colors: { ...seq.colors, fg: seq.colors.bg, bg: seq.colors.fg },
    });
    const i = project.sequences.findIndex((x) => x.id === seq.id);
    update((p) => { const a = [...p.sequences]; a.splice(i + 1, 0, s); return { ...p, sequences: a }; });
    setSelectedId(s.id);
  };
  const dupSeq = (id) => {
    const i = project.sequences.findIndex((x) => x.id === id);
    const copy = JSON.parse(JSON.stringify(project.sequences[i]));
    copy.id = uid();
    update((p) => { const a = [...p.sequences]; a.splice(i + 1, 0, copy); return { ...p, sequences: a }; });
    setSelectedId(copy.id);
  };
  const delSeq = (id) => {
    if (project.sequences.length < 2) return;
    const i = project.sequences.findIndex((x) => x.id === id);
    update((p) => ({ ...p, sequences: p.sequences.filter((s) => s.id !== id) }));
    if (id === selectedId) setSelectedId(project.sequences[i === 0 ? 1 : i - 1].id);
  };
  const moveSeq = (from, to) => update((p) => {
    const a = [...p.sequences];
    const [x] = a.splice(from, 1);
    a.splice(to, 0, x);
    return { ...p, sequences: a };
  });

  const uploadFont = async (file) => {
    try {
      const f = await fontFromFile(file);
      await registerFont(f);
      clearMeasureCache();
      update((p) => ({
        ...p,
        fonts: [...p.fonts.filter((x) => x.family !== f.family), f],
        sequences: p.sequences.map((s) => (s.id === seq.id ? { ...s, typo: { ...s.typo, font: f.family } } : s)),
      }));
      setFontsVersion((v) => v + 1);
      flash('Font loaded: ' + f.family);
    } catch (e) { flash('Font error: ' + e.message); }
  };

  // ------------------------------------------------------------ project menu
  const loadProject = async (raw) => {
    const p = normalizeProject(raw);
    await ensureProjectFonts(p);
    clearMeasureCache();
    setProject(p);
    setSelectedId(p.sequences[0].id);
    setFontsVersion((v) => v + 1);
    clock.set(0);
  };
  const doSave = async () => { await saveNamed(project.name || 'Untitled', project); flash('Saved “' + project.name + '” locally'); };
  const doOpenMenu = async () => { setSaved(await listNamed()); setMenu(menu === 'open' ? null : 'open'); };
  const doNew = () => { if (confirm('Start a new project? Unsaved changes to the current project will be replaced (save it first).')) loadProject(demoProject()); };
  const doImport = async (file) => {
    try { await loadProject(JSON.parse(await file.text())); flash('Imported ' + file.name); } catch (e) { flash('Import failed: ' + e.message); }
  };

  useEffect(() => {
    if (!menu) return;
    const close = (e) => { if (e.type === 'keydown' ? e.key === 'Escape' : !e.target.closest('.menu-wrap')) setMenu(null); };
    window.addEventListener('pointerdown', close);
    window.addEventListener('keydown', close);
    return () => { window.removeEventListener('pointerdown', close); window.removeEventListener('keydown', close); };
  }, [menu]);

  if (!project || !seq) return <div className="boot">BLANKO® TYPE MACHINE</div>;

  return (
    <div className="app">
      <header className="top">
        <div className="brand">BLANKO<sup>®</sup> TYPE MACHINE <em>V.01</em></div>
        <div className="seg fmt">
          {Object.values(FORMATS).map((f) => (
            <button key={f.id} className={project.format === f.id ? 'on' : ''} onClick={() => onProject({ format: f.id })}>
              <i className={'ratio ' + f.id} />{f.label} <small>{f.name}</small>
            </button>
          ))}
        </div>
        <div className="proj">
          <input className="pname" value={project.name} onChange={(e) => onProject({ name: e.target.value })} spellCheck={false} />
          <button className="mini" onClick={doNew}>New</button>
          <button className="mini" onClick={doSave}>Save</button>
          <div className="menu-wrap">
            <button className="mini" onClick={doOpenMenu}>Open</button>
            {menu === 'open' && (
              <div className="menu">
                {saved.length === 0 && <span className="empty">No saved projects</span>}
                {saved.map((n) => (
                  <div key={n} className="menu-i">
                    <button onClick={async () => { await loadProject(await loadNamed(n)); setMenu(null); flash('Opened ' + n); }}>{n}</button>
                    <button className="x" onClick={async () => { await deleteNamed(n); setSaved(await listNamed()); }}>×</button>
                  </div>
                ))}
              </div>
            )}
          </div>
          <button className="mini" onClick={() => importRef.current.click()}>Import</button>
          <button className="mini" onClick={() => downloadJSON(project)}>JSON</button>
          <input ref={importRef} type="file" accept=".json,application/json" hidden onChange={(e) => { const f = e.target.files[0]; e.target.value = ''; if (f) doImport(f); }} />
        </div>
        <button className="btn-export" onClick={() => setShowExport(true)}>Export MP4</button>
      </header>

      <aside className="left">
        <TypePanel seq={seq} project={project} onTypo={onTypo} onSeq={patchSeq} onFormat={onFormat} onUploadFont={uploadFont} onApplyTypoAll={onApplyTypoAll} />
      </aside>

      <main className="center">
        <Preview engine={engine} clock={clock} />
      </main>

      <aside className="right">
        <div className="panel">
          <ColourPanel seq={seq} project={project} onColors={onColors} onProject={onProject} />
          <MotionPanel seq={seq} project={project} onSeq={patchSeq} onMotion={onMotion} onProject={onProject} />
        </div>
      </aside>

      <footer className="bottom">
        <Transport clock={clock} engine={engine} fps={project.fps} onFps={(f) => onProject({ fps: f })} />
        <Timeline clock={clock} engine={engine} selectedId={seq.id} onSelect={setSelectedId} />
        <SequenceEditor
          project={project}
          selectedId={seq.id}
          onSelect={setSelectedId}
          onSeqId={patchSeqId}
          onAdd={addSeq}
          onDuplicate={dupSeq}
          onDelete={delSeq}
          onMove={moveSeq}
          onJump={jumpTo}
        />
      </footer>

      {showExport && <ExportDialog project={project} onClose={() => setShowExport(false)} onFps={(f) => onProject({ fps: f })} />}
      {toast && <div className="toast">{toast}</div>}
    </div>
  );
}
