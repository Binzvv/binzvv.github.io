import { useEffect, useMemo, useRef, useState } from 'react';
import { Stage } from './scene/Stage.js';
import { drawMapFaces } from './map/artwork.js';
import { drawTestFace } from './map/testTexture.js';
import { LANDMARKS, ROUTE, COAST, HILLS, PARKS, STREET_GRIDS, byId } from './map/data.js';
import { toSheet, haversine, formatLatLon, lineLengthKm } from './map/projection.js';

const FERRY = byId.ferry.at;
const POINTS = LANDMARKS.items.map((l) => {
  const [x, y] = toSheet(...l.at);
  const stop = ROUTE.stops.indexOf(l.id);
  return { ...l, x, y, km: haversine(FERRY, l.at), stop: stop >= 0 ? stop + 1 : null };
});
const ROUTE_KM = lineLengthKm(ROUTE.line);

const params = new URLSearchParams(location.search);
const TOUCH = window.matchMedia?.('(pointer: coarse)').matches;

export default function App() {
  const host = useRef(null);
  const pin = useRef(null);
  const hover = useRef(null);
  const card = useRef(null);
  const stageRef = useRef(null);
  const mapFaces = useRef(null);
  const [ready, setReady] = useState(false);
  const [state, setState] = useState('folded');
  const [selected, setSelected] = useState(null);
  const [zoom, setZoom] = useState(1);
  const [about, setAbout] = useState(false);
  const [test, setTest] = useState(params.has('test'));
  const hoverRef = useRef(null);

  useEffect(() => {
    let stage;
    let cancelled = false;
    (async () => {
      await document.fonts.ready;
      await Promise.all(['400', '500', '600'].map((w) => document.fonts.load(`${w} 16px Inter`)));
      const faces = test
        ? { front: drawTestFace('front'), back: drawTestFace('back') }
        : (mapFaces.current ||= await drawMapFaces());
      if (cancelled) return;
      stage = new Stage(host.current, {
        faces,
        landmarks: POINTS,
        overlay: { pin: pin.current, hover: hover.current, card: card.current },
        onState: setState,
        onSelect: setSelected,
        onZoom: setZoom,
      });
      stageRef.current = stage;
      window.__stage = stage;
      if (params.has('open')) stage.unfold();
      setReady(true);
    })();
    return () => {
      cancelled = true;
      stage?.dispose();
    };
    // Stage is created once; texture swaps happen below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Calibration print toggle (T): validates folding independent of the artwork.
  useEffect(() => {
    const onKey = async (e) => {
      if (e.key !== 't' && e.key !== 'T') return;
      setTest((t) => !t);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
  useEffect(() => {
    const s = stageRef.current;
    if (!s) return;
    (async () => {
      if (test) s.setFaces({ front: drawTestFace('front'), back: drawTestFace('back') });
      else s.setFaces((mapFaces.current ||= await drawMapFaces()));
    })();
  }, [test]);

  // Hover label element follows the pointer target (positioned by Stage)
  useEffect(() => {
    const id = setInterval(() => {
      const s = stageRef.current;
      if (!s || !hover.current) return;
      if (hoverRef.current !== s.hoverId) {
        hoverRef.current = s.hoverId;
        hover.current.querySelector('span').textContent = s.hoverId ? byId[s.hoverId].name : '';
      }
    }, 50);
    return () => clearInterval(id);
  }, []);

  const sel = useMemo(() => POINTS.find((p) => p.id === selected), [selected]);
  const open = state === 'open';

  return (
    <div className={`app is-${state}`}>
      <div ref={host} className="stage" aria-label="Folding pocket map of San Francisco" role="img" />

      <div ref={hover} className="hover-ring" data-visible="false"><i /><span /></div>

      <div ref={pin} className="pin" data-visible="false">
        <svg key={selected || 'none'} viewBox="0 0 24 34" width="22" height="31" aria-hidden="true">
          <path d="M12 33C12 33 2 19.6 2 12a10 10 0 1 1 20 0c0 7.6-10 21-10 21Z" fill="#f4f4f2" />
          <circle cx="12" cy="12" r="3.6" fill="#1a1a1b" />
        </svg>
      </div>

      <div ref={card} className="card" data-visible="false" role="dialog" aria-live="polite">
        {sel && (
          <article key={sel.id}>
            <h2>{sel.name}</h2>
            <p className="meta">
              {sel.kind}
              {' · '}
              {sel.id === 'ferry' ? 'Start of the walk' : `${sel.km.toFixed(1)} km from the Ferry Building`}
            </p>
            <p className="body">{sel.text}</p>
            <p className="foot">
              {sel.stop && <span>Walk stop {sel.stop} of {ROUTE.stops.length}</span>}
              <span title="Surveyed position, WGS 84">{formatLatLon(sel.at)}</span>
            </p>
          </article>
        )}
      </div>

      <p className={`hint ${ready && state === 'folded' ? 'on' : ''}`}>{TOUCH ? 'Tap' : 'Click'} the map to unfold it</p>
      {!ready && <p className="loading">Printing the map…</p>}

      <button className={`fold-btn ${open ? 'on' : ''}`} onClick={() => stageRef.current?.fold()} aria-label="Fold the map">
        <svg viewBox="0 0 16 16" width="12" height="12" aria-hidden="true">
          <path d="M2 4.5 6 2.5v9l-4 2v-9Zm4-2 4 2v9l-4-2m4-7 4-2v9l-4 2" fill="none" stroke="currentColor" strokeWidth="1.1" strokeLinejoin="round" />
        </svg>
        Fold
      </button>

      <div className={`zoom ${open ? 'on' : ''}`}>
        <button onClick={() => stageRef.current?.zoomBy(1 / 1.4)} aria-label="Zoom out" disabled={zoom <= 1.001}>−</button>
        <button className="pct" onClick={() => stageRef.current?.resetView()} aria-label="Reset zoom">{Math.round(zoom * 100)}%</button>
        <button onClick={() => stageRef.current?.zoomBy(1.4)} aria-label="Zoom in" disabled={zoom >= 3.39}>+</button>
      </div>

      <div className={`about ${open ? 'on' : ''}`}>
        <button onClick={() => setAbout((a) => !a)} aria-expanded={about}>About the data</button>
        {about && open && (
          <div className="about-panel">
            <h3>What is accurate</h3>
            <dl>
              <dt>Surveyed</dt>
              <dd>{LANDMARKS.items.length} landmark positions and the walk’s {ROUTE.stops.length} stops (WGS 84). Distances in cards are great-circle.</dd>
              <dt>Illustrative</dt>
              <dd>Coastline, islands and lakes ({COAST.note.toLowerCase().replace(/\.$/, '')}). Terrain ({HILLS.note.toLowerCase().replace(/\.$/, '')}). Park outlines ({PARKS.items.length}), street grids ({STREET_GRIDS.items.length} districts) and the route line.</dd>
            </dl>
            <p>Walk: {ROUTE.name}, about {ROUTE_KM.toFixed(1)} km along the drawn line. Not for navigation.</p>
            <p className="keys">Drag to pan · scroll or pinch to zoom · F folds · T shows the calibration print</p>
          </div>
        )}
      </div>

      {test && <p className="badge">Calibration print</p>}
    </div>
  );
}
