/** Gestes qui comptent un par un, même quand une case garde le focus : « Entrée » ajoute une ligne, puis une autre. */
const GESTURES = new Set(['submit', 'keydown', 'click', 'pointerup', 'mouseup', 'drop']);

/** Champ de saisie qui a le focus (texte, nombre, date, zone de texte), ou `null` : regroupe une frappe en une seule entrée. */
export function typingSource(): Element | null {
  if (typeof document === 'undefined') return null;
  if (GESTURES.has(window.event?.type ?? '')) return null;
  const el = document.activeElement;
  return el && el.matches('input:not([type="checkbox"]):not([type="radio"]), textarea') ? el : null;
}
