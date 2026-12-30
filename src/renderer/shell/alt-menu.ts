/**
 * Alt + une touche n'ouvre pas le menu de la fenêtre (D-1310). Electron donne le clavier à la barre de menus quand Alt est relâché « seul »,
 * et il ne voit pas la touche que la page a prise entre-temps (Alt + flèche déplace une carte, un paragraphe, une forme…). Sous Linux, le
 * texte tapé ensuite était perdu. Le relâchement d'Alt est donc retenu ici, une fois pour toute l'application, dès qu'une autre touche, un
 * bouton de la souris ou la molette a servi avec lui. Alt pressé seul garde son rôle : ouvrir le menu.
 * Rien n'est retenu sous Windows : le même essai y passe sans cette règle, et Alt y sert aussi à écrire un signe par son code (Alt + 0201).
 */
export const altNeedsHolding = (userAgent: string): boolean => !userAgent.includes('Windows');

const isAlt = (e: KeyboardEvent): boolean => e.key === 'Alt' || e.key === 'AltGraph';

export function keepAltFromMenu(target: Window): () => void {
  let usedWithAlt = false;
  const onKeyDown = (e: KeyboardEvent): void => {
    if (!isAlt(e)) usedWithAlt ||= e.altKey;
    else if (!e.repeat) usedWithAlt = false;
  };
  const onPointer = (e: MouseEvent): void => {
    usedWithAlt ||= e.altKey;
  };
  const onKeyUp = (e: KeyboardEvent): void => {
    if (!isAlt(e)) return;
    if (usedWithAlt) e.preventDefault();
    usedWithAlt = false;
  };
  // En capture : un écran qui arrête la propagation de sa touche ne doit pas la cacher ici.
  const capture = { capture: true };
  target.addEventListener('keydown', onKeyDown, capture);
  target.addEventListener('keyup', onKeyUp, capture);
  target.addEventListener('pointerdown', onPointer, capture);
  target.addEventListener('wheel', onPointer, { capture: true, passive: true });
  return () => {
    target.removeEventListener('keydown', onKeyDown, capture);
    target.removeEventListener('keyup', onKeyUp, capture);
    target.removeEventListener('pointerdown', onPointer, capture);
    target.removeEventListener('wheel', onPointer, capture);
  };
}
