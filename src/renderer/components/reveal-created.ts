import { modalOpen } from './ui';

/**
 * Élément tout juste créé (UX-N05, lot C5 de l'audit du 16/12/2026) : la ligne de la Liste, la carte du Kanban ou la ligne de la
 * Frise qui porte sa référence (`data-item-ref`) défile jusque dans la partie visible et reste surlignée deux secondes
 * (`.just-created`). La vue se met à jour après l'enregistrement : on cherche l'élément pendant une seconde et demie au plus.
 * Le défilement attend que la fenêtre de création ait rendu le focus au bouton « + Action », en haut de l'écran : ce focus fait
 * remonter la vue (ligne hors de vue sur un poste lent, recette Windows du 18/12). La fenêtre quitte l'écran avant de rendre le
 * focus : son absence du document ne suffit donc pas, `modalOpen` dit quand c'est fait. Cette attente a sa propre limite.
 */
const WAIT_MS = 1500;
const MODAL_WAIT_MS = 10_000;
const HIGHLIGHT_MS = 2000;

export function revealCreated(ref: string, root: ParentNode = document, now: () => number = () => performance.now(), isModalOpen: () => boolean = modalOpen): void {
  const start = now();
  let closedAt: number | null = null;
  const look = () => {
    if (closedAt === null && (!isModalOpen() || now() - start >= MODAL_WAIT_MS)) closedAt = now();
    if (closedAt !== null) {
      const el = root.querySelector<HTMLElement>(`[data-item-ref="${CSS.escape(ref)}"]`);
      if (el) {
        el.scrollIntoView({ block: 'nearest', inline: 'nearest' });
        el.classList.add('just-created');
        setTimeout(() => el.classList.remove('just-created'), HIGHLIGHT_MS);
        return;
      }
      if (now() - closedAt >= WAIT_MS) return;
    }
    requestAnimationFrame(look);
  };
  requestAnimationFrame(look);
}
