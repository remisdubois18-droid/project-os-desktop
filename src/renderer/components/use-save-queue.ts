/** File d'enregistrement (`save-queue.ts`) reliée à l'écran : redessine à chaque geste, relit après un refus, finit d'écrire avant la fermeture. */
import { useEffect, useRef, useState } from 'react';
import { toApiError } from '../api/client';
import { registerBeforeClose } from './before-close';
import { SaveQueue, type Saved } from './save-queue';

export function useSaveQueue<T extends Saved>(save: (value: T) => Promise<T>, reload: () => void) {
  const [, redraw] = useState(0);
  const latest = useRef({ save, reload });
  useEffect(() => {
    latest.current = { save, reload };
  });
  const [queue] = useState(
    () =>
      new SaveQueue<T>(
        (v) => latest.current.save(v),
        (event) => {
          redraw((n) => n + 1);
          if (event === 'refused') latest.current.reload();
        },
      ),
  );
  // Un tour d'attente : le champ en cours de saisie, inscrit avant ou après, a déposé son geste dans la file.
  useEffect(() => registerBeforeClose(() => new Promise((r) => setTimeout(r, 0)).then(() => queue.settled())), [queue]);
  return {
    shown: (saved: T) => queue.shown(saved),
    change: (saved: T, patch: Partial<T>) => queue.change(saved, patch),
    settled: (id?: string) => queue.settled(id),
    error: queue.refused === null ? null : toApiError(queue.refused),
  };
}
