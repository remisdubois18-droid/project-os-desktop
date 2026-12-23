/** Encart qui disparaît avec son bouton : le focus qu'il portait va à la zone autour, jamais au début de la page. Sinon, il ne bouge pas. */
import { useLayoutEffect, type RefObject } from 'react';

export function useFocusBack(box: RefObject<HTMLElement | null>): void {
  useLayoutEffect(() => {
    const el = box.current;
    const zone = el?.parentElement?.closest<HTMLElement>('[tabindex="-1"], main');
    return () => {
      if (!el || !zone || !el.contains(document.activeElement)) return;
      // Zone principale : focalisable le temps du saut seulement, comme par le lien d'évitement (`WorkspaceLayout`).
      if (!zone.hasAttribute('tabindex')) {
        zone.setAttribute('tabindex', '-1');
        zone.addEventListener('blur', () => zone.removeAttribute('tabindex'), { once: true });
      }
      zone.focus({ preventScroll: true });
    };
  }, [box]);
}
