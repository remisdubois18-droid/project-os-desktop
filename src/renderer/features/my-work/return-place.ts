/**
 * Retour à la ligne quittée : une fiche ouverte depuis « Mon travail » se referme sur la même ligne, à l'écran et avec le focus, pour passer
 * à la suivante. L'écran est refait à neuf entre-temps ; la place est donc retenue à l'ouverture, par ce que la ligne montre et par son rang.
 */
import { useEffect, useRef } from 'react';
import { focusLost } from '../../components/focus-back';
import { focusWhenReady } from '../../components/focus-when-ready';

interface Place {
  itemId: string;
  /** Référence de la ligne, sinon tout son texte. */
  name: string;
  /** Partie de l'écran, par son nom lu, et rang du bouton parmi ceux qui ouvrent une fiche. */
  part: string;
  rank: number;
}

let place: Place | null = null;

const OPENERS = 'li button.link-button';
const partOf = (el: Element): string => el.closest('section')?.getAttribute('aria-labelledby') ?? el.closest('section')?.getAttribute('data-cockpit') ?? '';
const openersOf = (part: string): HTMLElement[] => [...document.querySelectorAll<HTMLElement>(`.my-work ${OPENERS}`)].filter((b) => partOf(b) === part);
const nameOf = (el: Element): string => ((el.querySelector('.ref') ?? el).textContent ?? '').trim();

/** À appeler au clic, avant de quitter l'écran. */
export function keepPlace(itemId: string): void {
  const pressed = document.activeElement?.closest<HTMLElement>('button');
  if (!pressed?.closest('.my-work')) {
    place = null;
    return;
  }
  const part = partOf(pressed);
  place = { itemId, name: nameOf(pressed), part, rank: openersOf(part).indexOf(pressed) };
}

/** La même ligne dans la même partie, sinon ailleurs sur l'écran ; partie de la liste (terminée, reportée), celle qui a pris son rang. */
function lineOf(p: Place): HTMLElement | null {
  const here = openersOf(p.part);
  const same = (b: HTMLElement) => nameOf(b) === p.name;
  return here.find(same) ?? [...document.querySelectorAll<HTMLElement>(`.my-work ${OPENERS}`)].find(same) ?? here[Math.min(Math.max(p.rank, 0), here.length - 1)] ?? null;
}

/** `itemId` : élément de la fiche refermée, porté par la route du retour ; `ready` : la liste et le plan du jour sont affichés. */
export function useReturnToPlace(itemId: string | undefined, ready: boolean): void {
  const done = useRef(false);
  useEffect(() => {
    if (!ready || done.current) return;
    done.current = true;
    const kept = place;
    place = null;
    if (!itemId || kept?.itemId !== itemId) return;
    return focusWhenReady(() => lineOf(kept), {
      settle: (el) => {
        if (!focusLost()) return true;
        el.focus({ preventScroll: true });
        el.scrollIntoView({ block: 'center' });
        return true;
      },
    });
  }, [ready, itemId]);
}
