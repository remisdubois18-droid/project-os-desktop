/** Mise au point d’un contrôle de l’éditeur (DOM), séparée des chemins purs de `paths.ts`. */
const FIELDS = 'input:not(:disabled), select:not(:disabled), textarea:not(:disabled)';
/** Bouton disponible et sans risque : ni grisé, ni destructeur (« Retirer… », variante `danger`). */
const SAFE_BUTTONS = 'button:not(:disabled):not(.btn-danger)';

/**
 * Met au point le premier contrôle existant parmi les identifiants candidats. Un contrôle grisé (« ↑ » de la première ligne)
 * n'est jamais visé, ni un bouton destructeur (« Retirer… ») : on prend le premier champ du candidat, sinon son premier bouton sans risque, sinon le
 * candidat suivant (D-168, SM-10 relance 3 ; D-171).
 */
export function focusFirst(ids: string[]): boolean {
  for (const id of ids) {
    const el = document.getElementById(id);
    if (!el) continue;
    const hasControls = el.querySelector('input, select, textarea, button') !== null;
    let target: HTMLElement | null;
    if (el.matches('input, select, textarea, button')) target = el.matches(':disabled') ? null : el;
    else if (el.hasAttribute('tabindex')) target = el;
    else target = el.querySelector<HTMLElement>(FIELDS) ?? el.querySelector<HTMLElement>(SAFE_BUTTONS) ?? (hasControls ? null : el); // groupe sans contrôle : lui-même ; rien de sûr : suivant
    if (!target) continue;
    // V-18 : un réglage rangé dans un bloc replié l'ouvre avant de recevoir la saisie.
    for (let fold = target.closest('details'); fold; fold = fold.parentElement?.closest('details') ?? null) fold.open = true;
    if (!target.hasAttribute('tabindex') && !target.matches('input, select, textarea, button')) target.setAttribute('tabindex', '-1');
    target.focus();
    target.scrollIntoView({ block: 'center' });
    return true;
  }
  return false;
}
