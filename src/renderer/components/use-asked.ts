/** Répond une seule fois à chaque demande d'un écran (une ligne à montrer, une fiche à ouvrir), dès que l'écran est prêt. */
import { useEffect, useRef } from 'react';

/** `asked` : un objet neuf par demande, pour que la même demande faite deux fois soit suivie deux fois ; `show` voit l'écran du moment. */
export function useAsked<T extends object>(asked: T | null, ready: boolean, show: (asked: T) => void): void {
  const done = useRef<T | null>(null);
  const run = useRef(show);
  run.current = show;
  useEffect(() => {
    if (asked === null || !ready || done.current === asked) return;
    done.current = asked;
    run.current(asked);
  }, [asked, ready]);
}
