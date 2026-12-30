/**
 * Texte de réunion qui s'enregistre seul (D-1071) : après une pause de frappe, en quittant le champ, l'étape ou l'application. Entre deux
 * enregistrements, la copie de secours (`useRecoverableText`) garde chaque frappe. Un texte changé ailleurs entre-temps n'est jamais écrasé :
 * l'envoi dit ce que l'écran croyait enregistré (`before`), et les deux textes sont réunis ligne à ligne, comme entre deux ordinateurs (D-1205).
 */
import { useEffect, useRef, useState } from 'react';
import { CHANGED_ELSEWHERE } from '../../../core/contracts/api/meetings';
import { joinTwo } from '../../../core/domain/shared-text';
import { toApiError, type ApiError } from '../../api/client';
import { registerBeforeClose } from '../../components/before-close';
import { joinTyping, useRecoverableText } from './common';

/** Pause de frappe avant l'enregistrement : assez longue pour ne pas faire une ligne du Journal à chaque mot. */
export const SELF_SAVE_DELAY_MS = 5_000;
const RETRIES = 3;

/** Texte enregistré par quelqu'un d'autre, rendu avec le refus ; `null` : autre erreur. */
export const changedElsewhere = (e: ApiError): string | null => {
  const d = e.details as { reason?: unknown; current?: unknown } | null | undefined;
  return e.code === 'CONFLICT' && d?.reason === CHANGED_ELSEWHERE && typeof d.current === 'string' ? d.current : null;
};

export function useSelfSavingText(key: string, saved: string, options: { editable: boolean; send: (value: string, before: string) => Promise<unknown> }) {
  const [base, setBase] = useState(saved);
  const text = useRecoverableText(key, base);
  const [state, setState] = useState<'idle' | 'saving' | 'saved'>('idle');
  const [error, setError] = useState<ApiError | null>(null);
  const [joined, setJoined] = useState(false);
  const at = useRef({ base, value: text.value, sent: [] as string[], tail: Promise.resolve(true), timer: null as ReturnType<typeof setTimeout> | null });
  const latest = useRef({ options, text });
  latest.current = { options, text };

  /** Un autre texte est enregistré maintenant : ce qui est tapé ici s'y ajoute. */
  const take = (theirs: string) => {
    const a = at.current;
    if (theirs === a.base) return;
    const mine = a.value !== a.base;
    a.value = mine ? (joinTwo(a.base, theirs, a.value) ?? joinTyping(a.base, theirs, a.value)) : theirs;
    a.base = theirs;
    if (mine) setJoined(true);
    setBase(theirs);
    latest.current.text.rebase(theirs, a.value);
  };

  const write = async (): Promise<boolean> => {
    const a = at.current;
    for (let i = 0; i < RETRIES; i++) {
      if (a.value === a.base || !latest.current.options.editable) return true;
      const { value, base: before } = a;
      setState('saving');
      try {
        await latest.current.options.send(value, before);
      } catch (e) {
        const refused = toApiError(e);
        const theirs = changedElsewhere(refused);
        if (theirs !== null && theirs !== before) {
          take(theirs);
          continue;
        }
        setState('idle');
        setError(refused);
        return false;
      }
      a.sent = [...a.sent.slice(-20), value];
      // Changé ailleurs juste après cet envoi : ce plus récent reste la base.
      if (a.base === before) {
        a.base = value;
        setBase(value);
        latest.current.text.markSaved(value);
      }
      setError(null);
      setState('saved');
      return true;
    }
    setState('idle');
    return false;
  };
  const stop = () => {
    if (at.current.timer) clearTimeout(at.current.timer);
    at.current.timer = null;
  };
  /** Enregistre maintenant, après l'envoi en cours. Vrai si tout ce qui était tapé est enregistré. */
  const save = (): Promise<boolean> => {
    stop();
    at.current.tail = at.current.tail.then(write);
    return at.current.tail;
  };
  const later = () => {
    stop();
    at.current.timer = setTimeout(() => void save(), SELF_SAVE_DELAY_MS);
  };
  const saveRef = useRef(save);
  saveRef.current = save;

  useEffect(() => {
    // Relu après un de nos envois : une lecture partie avant le suivant peut rendre un texte à nous, déjà dépassé. Le dernier relu, plus aucun ne l'est :
    // le même texte, revenu ensuite, vient d'un collègue.
    const a = at.current;
    if (!a.sent.includes(saved)) take(saved);
    else if (a.sent.at(-1) === saved) a.sent = [];
  }, [saved]);
  useEffect(() => {
    const done = registerBeforeClose(() => saveRef.current());
    return () => {
      done();
      void saveRef.current();
    };
  }, []);

  const setValue = (v: string) => {
    at.current.value = v;
    text.setValue(v);
    setState('idle');
    setJoined(false);
    later();
  };
  return {
    value: text.value,
    dirty: text.value !== base,
    setValue,
    save,
    state,
    error,
    /** Un texte changé ailleurs vient d'être réuni avec celui-ci. */
    joined,
    recovered: text.recovered,
    restore: () => {
      const restored = text.restore();
      if (restored === undefined) return;
      at.current.value = restored;
      later();
    },
    discard: text.discard,
  };
}
