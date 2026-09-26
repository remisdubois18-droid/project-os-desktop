/** Mise au point d’un contrôle de l’éditeur (DOM), séparée des chemins purs de `paths.ts`. */
/** Met au point le premier contrôle existant parmi les identifiants candidats. */
export function focusFirst(ids: string[]): boolean {
  for (const id of ids) {
    const el = document.getElementById(id);
    if (el) {
      const target = el.matches('input, select, textarea, button, [tabindex]') ? el : el.querySelector<HTMLElement>('input, select, textarea, button') ?? el;
      if (!target.hasAttribute('tabindex') && !target.matches('input, select, textarea, button')) target.setAttribute('tabindex', '-1');
      target.focus();
      target.scrollIntoView({ block: 'center' });
      return true;
    }
  }
  return false;
}
