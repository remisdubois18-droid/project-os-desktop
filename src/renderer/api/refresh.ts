/** Choix de relecture après une écriture, pour `useQuery` (RCI-06, audit du 21/12/2026). Dans le doute, on relit. */
import type { ChangeNotice } from '../../core/contracts/entities';

/** Donnée fixée par la version installée ou par un numéro de version : aucune écriture ne la change. */
export const neverChanges = (): boolean => false;

const PROJECT_CONTENT: ReadonlySet<string> = new Set(['item', 'comment', 'checklist', 'board', 'label', 'link']);

/**
 * Donnée de l'espace ou du poste (profil, méthodes, modèles, moteurs) : relue après toute écriture, sauf si celle-ci ne porte que sur
 * le contenu d'un projet. Une nature inconnue ou un avis vide relit.
 */
export const exceptProjectContent = (notices: readonly ChangeNotice[]): boolean =>
  notices.length === 0 || notices.some((n) => !PROJECT_CONTENT.has(n.entityKind));
