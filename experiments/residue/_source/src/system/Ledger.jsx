import { useEffect, useRef, useState } from 'react';
import { count, date, time } from './format.js';

/*
 * SYSTEM — the ledger. States facts, offers one action.
 * Forgetting asks once, defaults to No, and Escape always backs out.
 */
export default function Ledger({ record, onForget }) {
  const [phase, setPhase] = useState('idle'); // idle | asking | forgetting
  const [announcement, setAnnouncement] = useState('');
  const forgetButton = useRef(null);
  const noButton = useRef(null);
  const restoreFocus = useRef(false);

  useEffect(() => {
    if (phase === 'asking') noButton.current?.focus();
    if (phase === 'idle' && restoreFocus.current) {
      restoreFocus.current = false;
      forgetButton.current?.focus();
    }
  }, [phase]);

  useEffect(() => {
    if (phase !== 'asking') return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') cancel();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [phase]);

  function ask() {
    setAnnouncement('');
    setPhase('asking');
  }

  function cancel() {
    restoreFocus.current = true;
    setPhase('idle');
  }

  async function confirm() {
    setPhase('forgetting');
    await onForget();
    restoreFocus.current = true;
    setPhase('idle');
    setAnnouncement('Forgotten.');
  }

  return (
    <footer className="ledger">
      <p className="ledger-record">
        <span>First seen {date(record.firstSeen)}</span>
        {record.previousVisit && (
          <span>
            Last seen {date(record.previousVisit)} {time(record.previousVisit)}
          </span>
        )}
        <span>Visit {count(record.visits)}</span>
      </p>

      <div className="ledger-action">
        {phase === 'idle' && (
          <button ref={forgetButton} type="button" onClick={ask}>
            Forget
          </button>
        )}
        {phase === 'asking' && (
          <div role="group" aria-labelledby="forget-question" className="ledger-question">
            <span id="forget-question">Forget everything?</span>
            <button type="button" onClick={confirm}>
              Yes
            </button>
            <button ref={noButton} type="button" onClick={cancel}>
              No
            </button>
          </div>
        )}
        {phase === 'forgetting' && <span>Forgetting</span>}
      </div>

      <p className="visually-hidden" aria-live="polite">
        {announcement}
      </p>
    </footer>
  );
}
