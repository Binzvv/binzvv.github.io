// Local persistence. IndexedDB (not localStorage) so projects that embed
// uploaded fonts don't hit the 5 MB quota.

const DB = 'blanko-type-machine';
const STORE = 'projects';
const AUTOSAVE = '__autosave__';

function open() {
  return new Promise((resolve, reject) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(STORE);
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
}
async function tx(mode, fn) {
  const db = await open();
  return new Promise((resolve, reject) => {
    const t = db.transaction(STORE, mode);
    const s = t.objectStore(STORE);
    const req = fn(s);
    t.oncomplete = () => resolve(req && req.result);
    t.onerror = () => reject(t.error);
  });
}

export const autosave = (project) => tx('readwrite', (s) => s.put({ savedAt: Date.now(), project }, AUTOSAVE));
export const loadAutosave = async () => { const r = await tx('readonly', (s) => s.get(AUTOSAVE)); return r ? r.project : null; };

export const saveNamed = (name, project) => tx('readwrite', (s) => s.put({ savedAt: Date.now(), project: { ...project, name } }, 'p:' + name));
export const loadNamed = async (name) => { const r = await tx('readonly', (s) => s.get('p:' + name)); return r ? r.project : null; };
export const deleteNamed = (name) => tx('readwrite', (s) => s.delete('p:' + name));
export async function listNamed() {
  const keys = (await tx('readonly', (s) => s.getAllKeys())) || [];
  return keys.filter((k) => String(k).startsWith('p:')).map((k) => String(k).slice(2)).sort();
}

export function downloadJSON(project) {
  const blob = new Blob([JSON.stringify(project, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = (project.name || 'type-machine').replace(/[^\w -]+/g, '-') + '.tmproj.json';
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
