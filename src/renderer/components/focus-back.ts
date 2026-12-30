/** Focus dont le contrôle disparaît ou se désactive : il va à la suite, jamais au début de la page. Il ne bouge pas si la personne est ailleurs. */
import { useLayoutEffect, type RefObject } from 'react';

/** Titre d'un écran où le clavier vient d'être posé d'office (`shell/arrival-focus.ts`) : personne ne l'a encore choisi. */
export const ARRIVAL = 'data-arrival';

/** Vrai : le focus est tombé sur la page, le contrôle qui le portait étant désactivé ou parti ; faux dès que la personne est ailleurs. */
export function focusLost(): boolean {
  const active = document.activeElement;
  return !active || active === document.body || !active.isConnected || active.hasAttribute(ARRIVAL);
}

/** Donne le focus à une zone ; non focalisable d'elle-même, elle l'est le temps du saut seulement, comme par le lien d'évitement (`WorkspaceLayout`). */
export function focusZone(zone: HTMLElement): void {
  if (!zone.hasAttribute('tabindex')) {
    zone.setAttribute('tabindex', '-1');
    zone.addEventListener('blur', () => zone.removeAttribute('tabindex'), { once: true });
  }
  zone.focus({ preventScroll: true });
}

/** Encart qui disparaît avec son bouton : le focus qu'il portait va à la zone autour. */
export function useFocusBack(box: RefObject<HTMLElement | null>): void {
  useLayoutEffect(() => {
    const el = box.current;
    const zone = el?.parentElement?.closest<HTMLElement>('[tabindex="-1"], main');
    return () => {
      if (el && zone && el.contains(document.activeElement)) focusZone(zone);
    };
  }, [box]);
}
