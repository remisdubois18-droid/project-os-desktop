/**
 * Élément tout juste créé (UX-N05, lot C5 de l'audit du 16/12/2026) : la ligne de la Liste, la carte du Kanban ou la ligne de la
 * Frise qui porte sa référence (`data-item-ref`) défile jusque dans la partie visible et reste surlignée deux secondes
 * (`.just-created`). La vue se met à jour après l'enregistrement : on cherche l'élément pendant une seconde et demie au plus.
 * Le défilement attend la fermeture de la fenêtre de création : en se fermant, elle rend le focus au bouton « + Action », en haut
 * de l'écran, et ce focus faisait remonter la vue après coup (ligne hors de vue sur un poste lent, recette Windows du 18/12).
 */
const WAIT_MS = 1500;
const HIGHLIGHT_MS = 2000;

export function revealCreated(ref: string, root: ParentNode = document, now: () => number = () => performance.now()): void {
  const start = now();
  const look = () => {
    const el = root.querySelector<HTMLElement>(`[data-item-ref="${CSS.escape(ref)}"]`);
    const late = now() - start >= WAIT_MS;
    if (el && (late || !document.querySelector('[role="dialog"][aria-modal="true"]'))) {
      el.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      el.classList.add('just-created');
      setTimeout(() => el.classList.remove('just-created'), HIGHLIGHT_MS);
      return;
    }
    if (!late) requestAnimationFrame(look);
  };
  requestAnimationFrame(look);
}
