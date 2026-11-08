/** Mise au point d’un contrôle de l’éditeur (DOM), séparée des chemins purs de `paths.ts`. */
const ENABLED = 'input:not(:disabled), select:not(:disabled), textarea:not(:disabled), button:not(:disabled)';

/**
 * Met au point le premier contrôle existant parmi les identifiants candidats. Un contrôle grisé (« ↑ » de la première ligne)
 * n'est jamais visé : on prend le premier contrôle disponible du candidat, sinon le candidat suivant (D-168, SM-10 relance 3).
 */
export function focusFirst(ids: string[]): boolean {
  for (const id of ids) {
    const el = document.getElementById(id);
    if (!el) continue;
    const hasControls = el.querySelector('input, select, textarea, button') !== null;
    let target: HTMLElement | null;
    if (el.matches('input, select, textarea, button')) target = el.matches(':disabled') ? null : el;
    else if (el.hasAttribute('tabindex')) target = el;
    else target = el.querySelector<HTMLElement>(ENABLED) ?? (hasControls ? null : el); // groupe sans contrôle : lui-même ; tout grisé : suivant
    if (!target) continue;
    if (!target.hasAttribute('tabindex') && !target.matches('input, select, textarea, button')) target.setAttribute('tabindex', '-1');
    target.focus();
    target.scrollIntoView({ block: 'center' });
    return true;
  }
  return false;
}
