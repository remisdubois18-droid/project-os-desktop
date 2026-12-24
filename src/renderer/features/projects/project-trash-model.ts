/**
 * Supprimer un projet (A5, UC-37) : fonctions pures et phrases de l'écran. Rien n'est effacé : un projet supprimé sort des
 * listes et ne se modifie plus, il se retrouve dans « Projets », rubrique « Supprimés », et se restaure en un clic. Depuis
 * cette rubrique, il peut être effacé définitivement après confirmation par son nom (D-379, DATA-N07).
 * Tous les mots de l'écran sont ici : une décision de vocabulaire (ORCH, D-64 (1)) ne change que ce fichier.
 */
import type { Project, ProjectStatus, ProjectSummary } from '../../../core/contracts/entities';
import type { ProjectFolderRemovalReport } from '../../../core/contracts/project-folder';
import type { SharedReach } from '../../../core/team/reach';
import { plural } from '../../components/text';
import { formatDateTime } from '../../components/ui';

export const DELETE_SECTION_TITLE = 'Supprimer ce projet';
export const DELETE_SECTION_INTRO = 'Le projet disparaît de vos listes, sans rien effacer. Vous pouvez le restaurer à tout moment.';
export const DELETE_SECTION_SHARED_INTRO = 'Ce projet est partagé : il disparaît aussi chez les personnes qui y ont accès. Rien n’est effacé, et il peut être restauré.';
export const TRASHED_LIST_TITLE = 'Projets supprimés';
export const TRASHED_EMPTY = 'Aucun projet supprimé.';

export const STATUS_WORD: Record<ProjectStatus, string> = { active: 'Actif', closed: 'Clôturé', archived: 'Archivé' };

/** Puce de la page « Projets » (affichée seulement si au moins un projet est supprimé). */
export function trashedChipLabel(count: number): string {
  return `Supprimés (${count})`;
}

export function projectDeletedMessage(name: string, shared = false): string {
  return `« ${name} » a été supprimé${shared ? ', ici et partout où il est partagé' : ''}. Rien n’est effacé : retrouvez-le dans « Projets », rubrique « Supprimés ».`;
}

/** D-379 (DATA-N07) : effacement définitif d'un projet supprimé. */
export const PURGE_PROJECT_BUTTON = 'Effacer définitivement…';
export const PURGE_PROJECT_CONFIRM_LABEL = 'Pour confirmer, tapez le nom du projet';
export const PURGE_PROJECT_NOT_ACTIVE = 'Restaurez et rouvrez ce projet avant de pouvoir l’effacer.';
export function purgeProjectDialogTitle(name: string): string {
  return `Effacer définitivement « ${name} » ?`;
}
export const PURGE_PROJECT_LINES: readonly string[] = [
  'Le projet, ses éléments, ses documents, ses pièces jointes, ses réunions, ses enregistrements et le contenu de son historique sont effacés de cet Espace de travail et du disque. Son code redevient libre.',
  'Cette action ne peut pas être annulée. Le Journal de l’Espace de travail garde seulement la date, la personne et le nombre d’éléments effacés, sans le nom du projet.',
  'Les sauvegardes déjà faites gardent leur copie du projet jusqu’à leur remplacement. Les documents rangés dans un dossier partagé hors de l’Espace de travail ne sont pas touchés.',
  'Si le projet a son propre dossier, Project OS y efface les fichiers qu’il a posés. Vos autres fichiers y restent. Un ancien dossier quitté par « Reprendre sans le dossier… » garde les siens : effacez-les vous-même.',
];
export function projectPurgedMessage(name: string, folder?: ProjectFolderRemovalReport, shared = false): string {
  const done = `« ${name} » a été effacé définitivement${shared ? ', ici et partout où il était partagé' : ''}.`;
  if (folder === undefined) return done;
  if (folder.message !== null) return `${done} ${folder.message}`;
  return folder.others > 0 ? `${done} ${plural(folder.others, 'fichier ou dossier à vous reste', 'fichiers ou dossiers à vous restent')} dans ${folder.folder}.` : done;
}

export function projectRestoredMessage(name: string, shared = false): string {
  return `« ${name} » a été restauré : il revient dans vos projets${shared ? ', et partout où il est partagé' : ''}.`;
}

/* ---- Projet partagé avec une équipe : supprimer ou effacer vaut pour tout le monde, l'écran le dit avant le geste. */

/** Partagé, sans savoir encore avec qui : la phrase prudente, jamais celle d'un projet à soi seul. */
export const REACH_UNKNOWN: SharedReach = { names: null, mine: false, canStop: false };

const NAMES_SHOWN = 5;
function nameList(names: readonly string[]): string {
  const more = names.length - NAMES_SHOWN;
  const parts = more > 1 ? [...names.slice(0, NAMES_SHOWN), plural(more, 'autre personne', 'autres personnes')] : names;
  return parts.length === 1 ? parts[0]! : `${parts.slice(0, -1).join(', ')} et ${parts.at(-1)}`;
}

/** Personne d'autre n'a le projet : seuls les autres ordinateurs de la personne le perdent. */
const onlyMine = (reach: SharedReach | null): boolean => reach?.names?.length === 0;
const sharedWith = (reach: SharedReach): string => (onlyMine(reach) ? 'Ce projet est aussi sur vos autres ordinateurs.' : `Ce projet est partagé avec ${reach.names ? nameList(reach.names) : 'votre équipe'}.`);
function alsoAt(reach: SharedReach): string {
  if (!reach.names) return 'chez les personnes qui y ont accès';
  return `${reach.names.length === 1 ? 'chez cette personne' : 'chez ces personnes'}${reach.mine ? ' et sur vos autres ordinateurs' : ''}`;
}

/** Ce qui arrive aux autres : la première phrase dit avec qui le projet est partagé, la suite ce qu'ils perdent. */
export function sharedWarning(reach: SharedReach, gesture: 'delete' | 'erase'): { who: string; what: string } {
  const mine = onlyMine(reach);
  return {
    who: sharedWith(reach),
    what:
      gesture === 'delete'
        ? `${mine ? 'Il y sera supprimé aussi' : `Il disparaîtra aussi ${alsoAt(reach)}`}. Restauré, il reviendra partout.`
        : `${mine ? 'Il y sera effacé aussi' : `Il sera effacé aussi ${alsoAt(reach)}`}, avec tout le travail qui s’y trouve. Personne ne pourra le retrouver, sauf dans une sauvegarde faite avant.`,
  };
}
/** Les échanges chiffrés d'un projet partagé restent là où l'équipe échange (D-534, limites). */
export const ERASE_KEEPS_LOTS =
  'Ses fichiers quittent aussi l’endroit où l’équipe échange, à mesure que chaque ordinateur se connecte. Ses textes y restent, chiffrés : Project OS ne les montre plus à personne.';
export const STOP_SHARING_BUTTON = 'Arrêter le partage';
/** `null` : on ne sait pas encore si la personne peut arrêter le partage. */
export function stopSharingAdvice(reach: SharedReach): string | null {
  if (!reach.names) return null;
  const keep = onlyMine(reach) ? 'Pour garder vos autres copies' : 'Pour que chacun garde sa copie';
  return reach.canStop ? `${keep}, arrêtez d’abord le partage. Il s’arrête aussitôt, même si vous annulez ensuite.` : `${keep}, demandez d’abord à un administrateur de l’équipe d’arrêter le partage.`;
}
export const sharingStopped = (gesture: 'delete' | 'erase'): string =>
  gesture === 'delete' ? 'Le partage est arrêté. Chacun garde sa copie : le projet ne sera supprimé qu’ici.' : 'Le partage est arrêté. Chacun garde sa copie et peut la restaurer : le projet ne sera effacé qu’ici.';
export const deleteEverywhere = (reach: SharedReach): string => (onlyMine(reach) ? 'Supprimer partout' : 'Supprimer pour tout le monde');
export const eraseEverywhere = (reach: SharedReach): string => (onlyMine(reach) ? 'Effacer partout' : 'Effacer pour tout le monde');

export function deleteDialogTitle(name: string): string {
  return `Supprimer le projet « ${name} » ?`;
}

/** Corps de la fenêtre de confirmation : ce qui disparaît, ce qui reste, la capture audio, comment restaurer. */
export function deleteDialogLines(project: Pick<Project, 'name' | 'status'>, itemCount: number): string[] {
  const lines = [
    'Le projet disparaît de vos listes, de « Mon travail », des rappels, du portefeuille, des réunions et des enregistrements listés. Il ne peut plus être modifié tant qu’il est supprimé.',
    `Rien n’est effacé : ${plural(itemCount, 'élément', 'éléments', 'aucun élément')}, l’historique, les documents du dossier partagé, les enregistrements et les transcriptions, et les sauvegardes restent tels quels. Une fois supprimé, le projet peut aussi être effacé définitivement depuis « Projets », rubrique « Supprimés ».`,
    'Une capture audio en cours doit être arrêtée avant, ou après la restauration du projet.',
  ];
  if (project.status !== 'active') lines.push(`Le projet ${project.status === 'closed' ? 'clôturé' : 'archivé'} garde son statut : restauré, il le retrouve.`);
  lines.push('Pour le restaurer : « Projets », puis « Supprimés », puis « Restaurer ».');
  return lines;
}

export function trashedNoticeTitle(name: string): string {
  return `« ${name} » est supprimé`;
}

/** Date et personne de la suppression ; `updatedBy`/`deletedAt` sont ceux de la suppression (le projet ne bouge plus ensuite). */
export function trashedNoticeBody(project: { deletedAt?: string | undefined; updatedBy: string }): string {
  const when = project.deletedAt ? ` le ${formatDateTime(project.deletedAt)}` : '';
  return `Supprimé${when} par ${project.updatedBy}. Rien n’a été effacé : son contenu et son historique sont conservés.`;
}

/** Projets supprimés à lister : le plus récemment supprimé d'abord, puis le nom (français), puis l'identifiant ; copies ignorées. */
export function trashedProjects<T extends Pick<ProjectSummary, 'id' | 'name' | 'deletedAt' | 'copy'>>(list: readonly T[]): T[] {
  return list
    .filter((p) => p.deletedAt && !p.copy)
    .sort((a, b) => (b.deletedAt ?? '').localeCompare(a.deletedAt ?? '') || a.name.localeCompare(b.name, 'fr') || a.id.localeCompare(b.id));
}
