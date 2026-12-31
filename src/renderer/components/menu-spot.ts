/** Clic droit sur une ligne (D-1389, D-1541) : ce qui laisse sa place au menu du texte (D-1297), et l'endroit où poser le nôtre. */
import { useEffect, useState } from 'react';

const TEXT_FIELD = 'input:not([type="checkbox"], [type="radio"]), textarea, select, [contenteditable="true"], [role="menu"]';

const textChosenAt = (target: Node): boolean => {
  const chosen = window.getSelection();
  return !!chosen && !chosen.isCollapsed && chosen.toString().trim() !== '' && chosen.containsNode(target, true);
};

/** Dit si le clic droit vise un champ ou un texte choisi. À appeler une fois par clic. */
export function useTextTarget(): (target: Element) => boolean {
  const [watch] = useState(() => {
    // Le texte choisi se lit quand le bouton s'enfonce : sous Windows, le clic droit choisit parfois lui-même le mot qu'il vise.
    let chosen: boolean | null = null;
    return {
      press: (e: MouseEvent) => void (chosen = e.button === 2 && e.target instanceof Node ? textChosenAt(e.target) : null),
      onText: (target: Element): boolean => {
        const onText = chosen ?? textChosenAt(target);
        chosen = null;
        return onText || target.closest(TEXT_FIELD) !== null;
      },
    };
  });
  useEffect(() => {
    document.addEventListener('mousedown', watch.press, true);
    return () => document.removeEventListener('mousedown', watch.press, true);
  }, [watch]);
  return watch.onText;
}

/** Sous le curseur ; au clavier, sous la ligne. */
export function spotIn(el: Element, e: Pick<MouseEvent, 'clientX' | 'clientY'>): { x: number; y: number } {
  const box = el.getBoundingClientRect();
  const inBox = e.clientX >= box.left && e.clientX <= box.right && e.clientY >= box.top && e.clientY <= box.bottom;
  return inBox ? { x: e.clientX, y: e.clientY } : { x: box.left + 12, y: box.bottom };
}
