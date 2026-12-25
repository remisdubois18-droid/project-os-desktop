/** Textes de la carte « Dossier du projet » : une idée par phrase, 25 mots au plus. */
import type { ProjectFolderCheck, ProjectFolderFileIssue, ProjectFolderFormer, ProjectFolderMove, ProjectFolderState, ProjectFolderStatus } from '../../../core/contracts/project-folder';
import { plural } from '../../../core/domain/text';

export const CARD_TITLE = 'Dossier du projet';
/** Le dossier est bien celui du projet, mais un autre Espace de travail le tient. */
export const TAKEN_ELSEWHERE = 'Dossier repris ailleurs';
export const IN_WORKSPACE = 'Ce projet est rangé dans l’Espace de travail.';
export const CHOOSE_HINT = 'Vous pouvez lui donner son propre dossier, où vous voulez. Ses documents, comptes rendus et pièces jointes s’y ouvriront même sans Project OS.';
export const OLD_VERSIONS = 'Les anciennes versions des documents restent dans l’Espace de travail. Le dossier en reçoit une copie, qui ne se lit pas sans Project OS.';
export const READABLE_BY_ALL = 'Toute personne qui a accès à ce dossier pourra lire les documents, les comptes rendus validés et les pièces jointes du projet.';
export const BRING_BACK_LINES = [
  'Les documents et les pièces jointes seront copiés dans l’Espace de travail, contrôlés, puis retirés du dossier.',
  'Les comptes rendus y seront retirés aussi : ils restent dans Project OS.',
  'Vos autres fichiers resteront dans le dossier.',
];
/** Dossier tenu à plusieurs (D-538). */
export const TEAM_HINT = 'Ce projet est partagé. Si un collègue lui a déjà donné un dossier commun, choisissez « Retrouver le dossier… » et montrez-le.';
export const TEAM_FOLDER = 'Vos collègues peuvent se servir du même dossier. Chacun y retrouve les mêmes fichiers.';
export const TEAM_COPY_ELSEWHERE = 'L’ordinateur d’un collègue y garde la copie chiffrée du projet. Prenez le relais seulement s’il ne sert plus.';
export const TAKE_COPY_LINES = [
  'Cet ordinateur gardera à jour la copie chiffrée du projet, à la place de celui de votre collègue.',
  'Votre collègue continue de se servir du dossier. Ses fichiers ne changent pas.',
];
export const TEAM_BRING_BACK_LINES = [
  'Les documents et les pièces jointes seront copiés dans votre Espace de travail, puis contrôlés.',
  'Rien n’est retiré du dossier : vos collègues continuent de s’en servir.',
  'Vos prochaines modifications n’iront plus dans le dossier. Elles arriveront à vos collègues par l’équipe.',
];
export const TEAM_BRING_BACK_KEEPER = 'Cet ordinateur gardait la copie chiffrée du projet dans ce dossier. Prévenez vos collègues : l’un d’eux doit prendre le relais.';
/** Le partage s'est arrêté, mais d'autres se sont servis de ce dossier. */
export const FORMER_TEAM_BRING_BACK_LINES = [
  'Les documents et les pièces jointes seront copiés dans l’Espace de travail, puis contrôlés.',
  'Rien n’est retiré du dossier : d’anciens collègues s’en servent peut-être encore.',
  'Les fichiers y restent lisibles par toute personne qui a accès au dossier.',
  'Si plus personne ne s’en sert, vous pourrez les effacer vous-même.',
];
/** Ce que « Ramener » fera du dossier : décidé sur la même valeur que le déplacement (`FolderMoves.tidy`). */
export function bringBackLines(s: Pick<ProjectFolderState, 'shared' | 'teamFolder' | 'keeper'>): string[] {
  if (!s.teamFolder) return BRING_BACK_LINES;
  if (!s.shared) return FORMER_TEAM_BRING_BACK_LINES;
  return s.keeper ? [...TEAM_BRING_BACK_LINES, TEAM_BRING_BACK_KEEPER] : TEAM_BRING_BACK_LINES;
}
export const REMOVALS_PENDING = 'Des fichiers effacés restent dans ce dossier. Project OS les retirera à la prochaine ouverture de l’Espace de travail.';

export const ACCEPT_LINES = ['Project OS va contacter cet emplacement avec votre compte. S’il est sur un serveur que vous ne connaissez pas, choisissez « Annuler ».'];

export const OWN_FOLDER = 'Ce dossier est déjà celui de ce projet. Ses fichiers seront repris sans être recopiés. Aucun ne sera remplacé.';
/** Les deux boutons qui gardent le projet quand son dossier d'avant ne peut pas être repris. */
export const CHOOSE_OTHER = 'Choisir un autre dossier…';
export const RECOVER_WITHOUT = 'Reprendre sans le dossier…';
export const RECOVER_LINES = [
  'À faire seulement si le dossier est perdu. Chaque document repartira de sa dernière version enregistrée dans Project OS.',
  'Les pièces jointes et les comptes rendus sont gardés dans Project OS.',
  'Les modifications faites depuis dans le dossier ne seront pas reprises.',
  'Rien n’est effacé dans le dossier. S’il revient, choisissez-le de nouveau : ses fichiers seront repris.',
];

/** Ce que la personne doit savoir avant d'accepter un dossier. */
export function chooseLines(check: ProjectFolderCheck): string[] {
  const lines = [check.folder, READABLE_BY_ALL, OLD_VERSIONS];
  if (check.notEmpty) lines.push('Ce dossier contient déjà des fichiers. Aucun ne sera remplacé ni effacé.');
  if (check.network) lines.push('Ce dossier est sur un serveur. S’il est coupé, les documents du projet ne s’ouvriront pas.');
  if (check.syncedBy !== null) lines.push(`Ce dossier est synchronisé par ${check.syncedBy}. Attendez la fin de la synchronisation avant de changer de poste.`);
  return lines;
}

/** Comptes rendus validés qui attendent le dossier. */
export function minutesLine(waiting: number, status: ProjectFolderStatus): string {
  const what = plural(waiting, 'compte rendu validé reste à écrire', 'comptes rendus validés restent à écrire');
  return status === 'reachable' ? `${what} dans le dossier.` : `${what} dans le dossier. Project OS le fera dès que le dossier acceptera l’écriture.`;
}

export function moveLine(m: ProjectFolderMove): string {
  if (m.step === 'switched') {
    return m.direction === 'out'
      ? `Les documents sont dans le dossier. ${plural(m.total, 'ancien fichier reste à ranger', 'anciens fichiers restent à ranger')} dans l’Espace de travail.`
      : `Les documents sont dans l’Espace de travail. ${plural(m.total, 'ancien fichier reste', 'anciens fichiers restent')} dans le dossier.`;
  }
  const where = m.direction === 'out' ? 'vers le dossier' : 'vers l’Espace de travail';
  const progress = `${m.done} sur ${m.total}`;
  return m.running ? `Copie des documents ${where} : ${progress}.` : `Le déplacement ${where} s’est arrêté : ${progress} copiés. Vos documents n’ont pas bougé.`;
}

export function formerLines(f: ProjectFolderFormer, date: string): string[] {
  const lines = [`Avant la restauration, ce projet avait son dossier, « ${f.folderName} ».`];
  if (!f.taken) lines.push(`La sauvegarde du ${date} n’a pas pu prendre les fichiers de ce dossier.`);
  if (f.absent.length > 0) lines.push(`${plural(f.absent.length, 'fichier manque', 'fichiers manquent')} ici : ${f.absent.slice(0, 5).join(', ')}${f.absent.length > 5 ? '…' : '.'}`);
  lines.push('Si le dossier existe encore, choisissez « Retrouver le dossier… ». Ses fichiers seront repris sans être recopiés.');
  return lines;
}

/** Où est l'autre contenu d'un document qui en a deux. */
export function otherContentLine(issue: ProjectFolderFileIssue): string {
  const [kind, where] = [issue.other?.split(':')[0], issue.other?.slice((issue.other.indexOf(':') ?? 0) + 1) ?? ''];
  if (kind === 'version') return `L’autre contenu est la version ${where} du document.`;
  if (kind === 'file') return `L’autre contenu est à côté : « ${where} ».`;
  return `L’autre contenu est gardé dans l’Espace de travail : « ${where} ».`;
}
