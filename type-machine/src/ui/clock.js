// Tiny playback clock shared by the preview, transport and timeline.
// Kept outside React state so 60 fps playback doesn't re-render the UI.
export function createClock() {
  const subs = new Set();
  const c = {
    t: 0,
    playing: true,
    loop: true,
    duration: 1,
    set(t) { c.t = Math.max(0, Math.min(t, c.duration)); subs.forEach((f) => f(c)); },
    emit() { subs.forEach((f) => f(c)); },
    subscribe(f) { subs.add(f); return () => subs.delete(f); },
  };
  return c;
}
