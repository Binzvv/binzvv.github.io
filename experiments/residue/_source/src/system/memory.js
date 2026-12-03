/*
 * SYSTEM — the record.
 *
 * Plain data, persisted in this browser only. Nothing here knows how the
 * record is drawn. The expression layer reads it and may write to exactly
 * one place: the ink of the live (last) pass.
 *
 *   {
 *     signature,      which lettering the ink belongs to
 *     firstSeen,      ms timestamp of the first visit
 *     lastSeen,       ms timestamp of the last moment the page was open
 *     previousVisit,  lastSeen as it stood when this visit began (or null)
 *     visits,         count; a return within SAME_VISIT_MS continues a visit
 *     settled[],      per letter: ink folded in from passes older than MAX_PASSES
 *     passes[]        one per visit: { at, seed, ink[] }, ink 0..1 per letter
 *   }
 */

const KEY = 'residue.record.v1';
const SAME_VISIT_MS = 30 * 60 * 1000;
const MAX_PASSES = 40;

const storage = (() => {
  try {
    const s = window.localStorage;
    s.setItem('residue.probe', '1');
    s.removeItem('residue.probe');
    return s;
  } catch {
    return null; // private mode or storage disabled: the page still works, it just cannot remember.
  }
})();

const zeros = (n) => new Array(n).fill(0);

function read(count) {
  if (!storage) return null;
  try {
    const r = JSON.parse(storage.getItem(KEY));
    const valid =
      r &&
      Number.isFinite(r.firstSeen) &&
      Number.isFinite(r.lastSeen) &&
      Number.isInteger(r.visits) &&
      Array.isArray(r.settled) &&
      Array.isArray(r.passes);
    if (!valid) return null;
    if (r.settled.length !== count || r.passes.some((p) => p.ink?.length !== count)) {
      r.signature = null; // shape changed: keep the ledger, drop the ink
    }
    return r;
  } catch {
    return null;
  }
}

function write(record) {
  if (!storage || record.forgotten) return;
  const round = (v) => Math.round(v * 1000) / 1000;
  try {
    storage.setItem(
      KEY,
      JSON.stringify({
        ...record,
        settled: record.settled.map(round),
        passes: record.passes.map((p) => ({ ...p, ink: p.ink.map(round) })),
      }),
    );
  } catch {
    /* quota or privacy settings: fail quietly */
  }
}

function compact(record) {
  while (record.passes.length > MAX_PASSES) {
    const oldest = record.passes.shift();
    oldest.ink.forEach((v, i) => (record.settled[i] += v));
  }
}

/** Open the record for this visit. */
export function recall(signature, count, now = Date.now()) {
  let record = read(count);

  if (!record) {
    record = { signature, firstSeen: now, lastSeen: now, previousVisit: null, visits: 0, settled: zeros(count), passes: [] };
  } else if (record.signature !== signature) {
    record.signature = signature;
    record.settled = zeros(count);
    record.passes = [];
  }

  const continuing = record.visits > 0 && record.passes.length > 0 && now - record.lastSeen < SAME_VISIT_MS;
  if (!continuing) {
    record.previousVisit = record.visits > 0 ? record.lastSeen : null;
    record.visits += 1;
    record.passes.push({ at: now, seed: (Math.random() * 2 ** 32) >>> 0, ink: zeros(count) });
    compact(record);
  }

  record.lastSeen = now;
  write(record);
  return record;
}

/** Store the record as it stands. */
export function persist(record) {
  if (record.forgotten) return;
  record.lastSeen = Date.now();
  write(record);
}

/** Erase everything and begin again as a first visit. */
export function forget(record, signature, count) {
  record.forgotten = true;
  storage?.removeItem(KEY);
  return recall(signature, count);
}

/** The live pass: the only thing the expression layer may write to. */
export const livePass = (record) => record.passes[record.passes.length - 1];
