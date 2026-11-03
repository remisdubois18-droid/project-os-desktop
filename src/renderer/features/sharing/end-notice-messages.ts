/**
 * Message de fin de prêt (F3B partie B, D-87 (3)) : logique pure du bandeau, sans React ni appel d'API. Le texte d'un message
 * vient du noyau (`relay-text`, noms nettoyés par `displayText`) ; ici on ne décide que de ce qui se montre (trois messages au
 * plus, puis une ligne « et N autres dans Partage de projets ») et de ce qui reste après une fermeture.
 */
import type { ProjectEndNotice } from '../../../core/contracts/api/projectfile';
import { plural } from '../../../core/domain/text';

export const END_NOTICE_MAX_SHOWN = 3;
export const END_NOTICE_SEE = 'Voir';
export const END_NOTICE_CLOSE = 'Fermer';

export interface ShownNotices {
  shown: ProjectEndNotice[];
  /** Phrase de la ligne « et N autres… » ; `null` quand tout se montre. */
  more: string | null;
}

export function shownNotices(all: readonly ProjectEndNotice[]): ShownNotices {
  const shown = all.slice(0, END_NOTICE_MAX_SHOWN);
  const rest = all.length - shown.length;
  return { shown, more: rest > 0 ? `et ${plural(rest, 'autre message', 'autres messages')} dans Partage de projets.` : null };
}

/** Nom accessible du bouton « Fermer » : dit de quel projet il s'agit (plusieurs messages peuvent être à l'écran). */
export const closeLabelOf = (n: Pick<ProjectEndNotice, 'projectName'>): string => `Fermer le message sur « ${n.projectName} »`;
export const seeLabelOf = (n: Pick<ProjectEndNotice, 'projectName'>): string => `Voir le message sur « ${n.projectName} » dans Partage de projets`;

/** La liste après une fermeture : le message fermé n'y est plus (idempotent). */
export const withoutNotice = (all: readonly ProjectEndNotice[], id: string): ProjectEndNotice[] => all.filter((n) => n.id !== id);

/** Où va le focus quand un message disparaît : le « Fermer » du message qui prend sa place, sinon aucun (la page choisit). */
export function nextFocusAfterClose(all: readonly ProjectEndNotice[], closedId: string): string | null {
  const rest = shownNotices(withoutNotice(all, closedId)).shown;
  return rest[0]?.id ?? null;
}

/**
 * F3C (D-129) : le message neutre d'un fichier d'une personne non reconnue. Mots simples ; ni nom de projet, ni nom ou empreinte
 * de personne, ni contenu, ni nombre (même avec plusieurs fichiers, le texte ne change pas). Le bouton mène à la page Partage,
 * où l'on reconnaît la personne (« C'est bien cette personne », D-88).
 */
export const UNKNOWN_FILE_TEXT = 'Un fichier d’une personne non reconnue est dans le dossier partagé.';
export const UNKNOWN_FILE_SEE = 'Voir dans Partage de projets';
export const UNKNOWN_FILE_SEE_LABEL = 'Voir le fichier d’une personne non reconnue dans Partage de projets, pour la reconnaître';
export const UNKNOWN_FILE_CLOSE_LABEL = 'Fermer le message sur la personne non reconnue';
/** Identifiant de repère du message neutre pour le focus (`data-end-notice-close`) : l'identifiant opaque n'est jamais écrit dans la page. */
export const UNKNOWN_FILE_DOM_ID = 'unknown-file';

/** Où va le focus quand le message neutre disparaît : le « Fermer » d'un message de prêt s'il en reste, sinon aucun (la page choisit). */
export const focusAfterUnknownClose = (all: readonly ProjectEndNotice[]): string | null => shownNotices(all).shown[0]?.id ?? null;
