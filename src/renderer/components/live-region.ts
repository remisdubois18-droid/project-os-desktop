/** Annonces au lecteur d'écran : une par geste, aucune que personne n'a demandée (D-1315). */
import { useEffect, useLayoutEffect, useState } from 'react';

/** Temps après lequel le même mot d'attente se redit : l'écran, puis ses données, sont une seule attente pour la personne. */
export const SAME_WAIT_MS = 1500;

const waits = new Map<string, { shown: number; until: number }>();

/** Une attente commence sous ce mot : vrai s'il faut le dire. Appeler `waitEnds` à sa fin. */
export function waitStarts(label: string, now: number): boolean {
  const w = waits.get(label) ?? { shown: 0, until: -Infinity };
  const spoken = w.shown === 0 && now - w.until > SAME_WAIT_MS;
  waits.set(label, { shown: w.shown + 1, until: w.until });
  return spoken;
}
export function waitEnds(label: string, now: number): void {
  const w = waits.get(label);
  if (w) waits.set(label, { shown: Math.max(0, w.shown - 1), until: now });
}

/** « Chargement… » : dit une fois, même quand plusieurs parties de l'écran attendent ensemble ou à la suite. */
export function useWaitLive(label: string): 'polite' | 'off' {
  const [live, setLive] = useState<'polite' | 'off'>('polite');
  useLayoutEffect(() => {
    setLive(waitStarts(label, performance.now()) ? 'polite' : 'off');
    return () => waitEnds(label, performance.now());
  }, [label]);
  return live;
}

/** Titre qui change au clic (« Semaine du… ») : muet à l'ouverture de l'écran, dit ensuite à chaque changement. */
export function useLiveOnceOpen(ms = 1000): 'polite' | 'off' {
  const [live, setLive] = useState<'polite' | 'off'>('off');
  useEffect(() => {
    const t = setTimeout(() => setLive('polite'), ms);
    return () => clearTimeout(t);
  }, [ms]);
  return live;
}
