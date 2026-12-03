/*
 * Composition root. The only file that knows both layers exist.
 *
 *   system/      the record, the horizon, the ledger: precise, predictable
 *   expression/  the lettering and how it remembers: allowed to misbehave
 *
 * They share one thing: the record. The expression reads all of it and
 * writes only the ink of the live pass.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { forget, persist, recall } from './system/memory.js';
import Ledger from './system/Ledger.jsx';
import Residue from './expression/Residue.jsx';
import { PLACEHOLDER, sequence, signature } from './expression/glyphs.js';

const LETTERS = sequence.length;

export default function App() {
  const [record, setRecord] = useState(() => recall(signature, LETTERS));
  const [epoch, setEpoch] = useState(0);
  const expression = useRef(null);

  useEffect(() => {
    const save = () => persist(record);
    const onVisibility = () => document.visibilityState === 'hidden' && save();
    const id = setInterval(save, 2000);
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('pagehide', save);
    return () => {
      clearInterval(id);
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pagehide', save);
    };
  }, [record]);

  const onForget = useCallback(async () => {
    await expression.current?.release();
    setRecord((current) => forget(current, signature, LETTERS));
    setEpoch((e) => e + 1);
  }, []);

  return (
    <>
      <Residue key={epoch} ref={expression} record={record} />
      <main className="system">
        {PLACEHOLDER && <p className="note">Placeholder lettering</p>}
        <h1 className="horizon">
          <span>Easy to use.</span> <span>Difficult to forget.</span>
        </h1>
        <Ledger record={record} onForget={onForget} />
      </main>
    </>
  );
}
