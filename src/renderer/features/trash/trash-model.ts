/**
 * Corbeille (A4, UC-37, UC-16 ; D-326) : fonctions pures de l'onglet « Éléments supprimés ». L'écran liste les éléments supprimés
 * depuis leur fiche, les points d'avancement et les sondages supprimés ; il les restaure (`items.restore`, `trash.restore`) ou les
 * supprime définitivement (`trash.purge`, `trash.empty`), après confirmation.
 */
import type { Item, Project } from '../../../core/contracts/entities';
import type { ProjectCopyState } from '../../../core/contracts/project-copy';
import type { TrashEntry, TrashTarget } from '../../../core/trash';
import { plural } from '../../components/text';

/** Ce que l'écran liste : seulement les éléments supprimés depuis leur fiche. */
export const TRASH_SCOPE_NOTE = 'Éléments, points d’avancement et sondages supprimés restent ici jusqu’à leur suppression définitive. Une pièce jointe retirée reste seulement sur l’ordinateur où elle a été retirée.';

type AsideCopies = ProjectCopyState['aside'];
/** D-485 : sort des copies du projet mises de côté dans un dossier, quand il y en a. */
function asideText(aside: AsideCopies | undefined): string {
  if (!aside) return '';
  const leaves = aside.leaves ? ' Les copies du projet mises de côté dans son dossier partiront aussi : elles le contiennent peut-être encore. Vous ne pourrez plus les reprendre.' : '';
  const stays = aside.stays.map((folder) => ` Une copie mise de côté restera dans « ${folder} », que cet Espace de travail ne tient plus : elle le contient peut-être encore.`);
  return leaves + stays.join('');
}

/** Projet partagé : l'effacement vaut pour toute l'équipe. */
const sharedText = (shared: boolean): string => (shared ? ' L’effacement vaut aussi chez toutes les personnes qui ont accès au projet.' : '');

/** Confirmation d'une suppression définitive (une ligne). `aside` : copies du projet mises de côté. */
export function purgeConfirmMessage(label: string, aside?: AsideCopies, shared = false): string {
  return `« ${label} » sera effacé définitivement, avec tout ce qui lui appartient (commentaires, pièces jointes, listes, temps, réponses…), et son contenu sera retiré du journal.${sharedText(shared)}${asideText(aside)} Ce geste ne se défait pas. Les sauvegardes déjà faites en gardent une copie jusqu’à leur remplacement.`;
}

/** Pièce jointe retirée (D-1031) : elle n'est que sur ce poste, et rien ne lui appartient. Partagé, le Journal reste celui de l'équipe. */
export function purgeFileMessage(label: string, aside?: AsideCopies, shared = false): string {
  const log = shared ? '. Son nom reste dans le journal du projet partagé.' : ', et son nom sera retiré du journal.';
  return `La pièce jointe « ${label} » sera effacée définitivement de cet ordinateur${log}${asideText(aside)} Ce geste ne se défait pas. Les sauvegardes déjà faites en gardent une copie jusqu’à leur remplacement.`;
}

/** Confirmation du vidage de la corbeille d'un projet. */
export function emptyConfirmMessage(count: number, projectName: string, aside?: AsideCopies, shared = false): string {
  const what =
    count > 1
      ? `${count} objets de la corbeille du projet « ${projectName} » seront effacés définitivement, avec tout ce qui leur appartient. Leur contenu sera retiré du journal.`
      : `1 objet de la corbeille du projet « ${projectName} » sera effacé définitivement, avec tout ce qui lui appartient. Son contenu sera retiré du journal.`;
  return `${what}${sharedText(shared)}${asideText(aside)} Ce geste ne se défait pas. Les sauvegardes déjà faites en gardent une copie jusqu’à leur remplacement.`;
}

export type TrashScope = 'project' | 'all';

export interface TrashGroup {
  project: Project;
  items: Item[];
  /** Points d'avancement et sondages en corbeille (`trash.list`, genres autres que `item`), le plus récent d'abord. */
  others?: TrashEntry[];
}

/** Nombre d'objets d'un groupe (éléments et autres genres). */
export const groupCount = (g: TrashGroup) => g.items.length + (g.others?.length ?? 0);

/**
 * Objets **affichés** d'un groupe, envoyés tels quels par « Vider la corbeille » (`trash.purge`) : le compte confirmé est celui
 * effacé ; un objet mis à la corbeille après l'affichage n'est pas emporté (D-326).
 */
export const groupTargets = (g: TrashGroup): TrashTarget[] => [
  ...g.items.map((i) => ({ kind: 'item' as const, id: i.id })),
  ...(g.others ?? []).map((e) => ({ kind: e.kind, id: e.id })),
];

const byRef = (a: Item, b: Item) => a.ref.localeCompare(b.ref, 'fr', { numeric: true });

/** Éléments supprimés, le plus récemment supprimé d'abord (`updatedAt` ne bouge plus après la suppression), puis référence. */
export function trashedItems(items: readonly Item[]): Item[] {
  return items
    .filter((i) => i.deletedAt)
    .sort((a, b) => (b.deletedAt ?? '').localeCompare(a.deletedAt ?? '') || byRef(a, b));
}

/** Regroupe par projet pour « Tous les projets » : projets sans élément supprimé omis, copies partielles ignorées. */
export function groupTrash(entries: readonly { project: Project; items: readonly Item[]; others?: readonly TrashEntry[] }[]): TrashGroup[] {
  return entries
    .filter((e) => !e.project.copy)
    .map((e) => {
      const others = (e.others ?? []).filter((o) => o.kind !== 'item').sort((a, b) => b.deletedAt.localeCompare(a.deletedAt));
      return { project: e.project, items: trashedItems(e.items.filter((i) => !i.copy)), ...(others.length > 0 ? { others } : {}) };
    })
    .filter((g) => groupCount(g) > 0);
}

// Réexportés du composant partagé (A5, Demande 7) : la fiche d'un élément supprimé s'en sert aussi.
export { restoreBlockedReason, restoreMessage } from '../../components/restore-item';

export function trashSummary(count: number): string {
  return plural(count, 'élément supprimé', 'éléments supprimés', 'Aucun élément supprimé');
}

export function trashEmptyText(scope: TrashScope): string {
  return scope === 'project' ? 'Aucun élément supprimé dans ce projet.' : 'Aucun élément supprimé dans vos projets.';
}

/** Fichiers d'éléments effacés, encore sur le disque (D-841) ; `null` : rien à dire. */
export function filesLeftText(count: number): string | null {
  if (count <= 0) return null;
  return count > 1
    ? `${count} fichiers d’éléments supprimés définitivement n’ont pas encore pu être retirés : un autre logiciel les utilise peut-être. Fermez-le ; ils seront retirés à la prochaine ouverture de l’Espace de travail.`
    : '1 fichier d’un élément supprimé définitivement n’a pas encore pu être retiré : un autre logiciel l’utilise peut-être. Fermez-le ; il sera retiré à la prochaine ouverture de l’Espace de travail.';
}

/** Projet partagé (D-535) : pourquoi la corbeille ne se vide ou ne se restaure pas. */
export const TRASH_RIGHT_NOTE = 'Restaurer demande la Suppression dans ce projet. Demandez-la à la personne responsable.';
export const PURGE_RIGHT_NOTE = 'Effacer pour de bon demande la Suppression sur tous les éléments. Demandez-la à la personne responsable.';
