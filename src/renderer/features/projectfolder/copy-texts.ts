/**
 * Textes de la copie du projet, dans la carte « Dossier du projet » : une idée par phrase, 25 mots au plus. Ni « clé », ni « chiffrement » :
 * dire ce que la personne peut retrouver, et avec quoi.
 */
import type { ProjectCopyState, ProjectKeyRefusal } from '../../../core/contracts/project-copy';
import { PROJECT_FOLDER_CAUSES } from '../../../core/contracts/project-folder';
import { plural } from '../../../core/domain/text';

export const COPY_TITLE = 'Copie du projet';
export const COPY_LEAD = 'Project OS garde aussi dans ce dossier une copie du projet : tâches, réunions, décisions. Elle se fait toute seule et ne se lit pas sans Project OS.';
export const COPY_HELP = [
  'Pour la rouvrir, il faut cet Espace de travail, ou la feuille imprimée de sa clé de secours. Un projet partagé s’ouvre aussi avec son mot de passe.',
  'Une personne qui a seulement accès au dossier ne peut pas la lire. Pour la partager, choisissez « Partager ce projet… ».',
  'Le son, les transcriptions, les notes privées, les temps passés, les affectations et les taux n’y sont jamais.',
  'Les anciennes versions des documents y sont aussi, chacune dans un fichier à part. Elles ne se lisent pas non plus sans Project OS.',
  'Elle se met à jour deux minutes après votre dernier changement, quand vous quittez le projet et quand vous fermez Project OS. Les trois dernières sont gardées.',
  'Sur un autre ordinateur, choisissez « Ouvrir le projet d’un dossier… », à l’accueil ou dans « Projets ». Continuez aussi à faire des sauvegardes.',
];
export const UPDATE_NOW = 'Mettre à jour la copie maintenant';

/** Raison de l'attente. Dossier absent ou à confirmer : le haut de la carte l'explique déjà, avec le geste à faire. */
function waitLine({ cause, message }: NonNullable<ProjectCopyState['waiting']>): string {
  if (cause === 'otherFolder') return 'Ce dossier sert maintenant à un autre Espace de travail.';
  const folder = cause in PROJECT_FOLDER_CAUSES ? PROJECT_FOLDER_CAUSES[cause as keyof typeof PROJECT_FOLDER_CAUSES].status : null;
  return folder === null || folder === 'readOnly' ? message : 'La copie se fera quand le dossier sera de nouveau joignable.';
}

/** Où en est la copie, en une phrase. `date` met un moment en forme. */
export function copyLine(c: ProjectCopyState, date: (iso: string) => string): string {
  if (c.running) return 'Copie du projet en cours…';
  const last = c.copyAt === null ? 'Aucune copie n’a encore été faite.' : `Dernière copie : ${date(c.copyAt)}.`;
  if (c.status === 'upToDate') return `Copie du projet à jour, faite le ${date(c.copyAt!)}.`;
  if (c.status === 'behind') return `${last} Vos changements depuis seront copiés bientôt.`;
  // L'avis sur le fichier de clé est montré juste dessous : ne pas le dire deux fois.
  if (c.status === 'waiting') return `En attente. ${c.keyRefusal === null || c.waiting!.cause !== 'key' ? `${waitLine(c.waiting!)} ` : ''}${last}`;
  return 'Aucune copie du projet n’est encore dans ce dossier. La première se fera bientôt.';
}

/** Versions enregistrées des documents, la dernière comprise : `null` tant qu'il n'y en a pas. */
export function versionsLine({ versions: { total, left, unfit, absent } }: ProjectCopyState): string | null {
  if (total === 0) return null;
  const bad = unfit === 0 ? '' : ` ${unfit === 1 ? 'Une n’a' : `${unfit} n’ont`} pas pu être relue${unfit > 1 ? 's' : ''} : Project OS réessaiera.`;
  const nowhere = absent === 0 ? '' : ` ${absent === 1 ? 'Une n’est' : `${absent} ne sont`} pas sur cet ordinateur : ${absent === 1 ? 'elle est peut-être restée' : 'elles sont peut-être restées'} dans le dossier des documents ou sur un autre.`;
  const there = total - left - unfit - absent;
  if (there === total) return total === 1 ? 'La version enregistrée du document est aussi dans ce dossier.' : `Les ${total} versions enregistrées des documents sont aussi dans ce dossier.`;
  return `Versions enregistrées des documents : ${there} sur ${total} contrôlée${there > 1 ? 's' : ''} dans ce dossier.${left > 0 ? ' Les autres suivent peu à peu.' : ''}${bad}${nowhere}`;
}

export const LATE = 'Vos changements ne sont plus copiés dans ce dossier depuis plusieurs jours. Ils sont bien enregistrés dans l’Espace de travail.';

export function othersLines(c: ProjectCopyState, date: (iso: string) => string): string[] {
  return [
    'Deux copies différentes.',
    ...c.others.slice(0, 3).map((o) => `Ce dossier contient une copie faite le ${date(o.at)} par ${o.by}, avec des changements que cet Espace de travail n’a pas.`),
    'Rien n’a été mélangé ni retiré. Comparez les deux, puis choisissez ce qui continue.',
  ];
}
export const COMPARE = 'Ouvrir ce dossier pour comparer…';

/** Le dossier a été repris ailleurs : ce poste cesse d'y déposer ses copies, le dit, et ne perd rien. */
export function takenAwayLines(h: ProjectCopyState['holder'], date: (iso: string) => string): string[] {
  const who = h === null ? 'Un autre Espace de travail' : h.sameAccount ? 'Un autre ordinateur, avec le même nom de session,' : `« ${h.account} »`;
  return [`${who} a repris ce projet dans ce dossier.${h === null ? '' : ` Dernier passage : le ${date(h.at)}.`}`, 'Vos changements restent enregistrés ici, mais ne sont plus copiés dans le dossier. Rien n’est perdu.'];
}

export const lostLine = (at: string, replaced: boolean): string => `Le ${at}, la dernière copie n’était plus dans le dossier, ou avait été modifiée.${replaced ? ' Une nouvelle la remplace.' : ''}`;

/** Fichier du dossier qui sert à rouvrir les copies, quand ce n'est pas le bon : ce qui se passe, et le geste proposé. */
export const OPENER_PROBLEMS: Record<ProjectKeyRefusal, { line: string; action: 'adoptKey' | 'restoreKey' | null; label: string }> = {
  ahead: {
    line: 'Le fichier qui sert à rouvrir les copies est plus récent que cet Espace de travail. Cela arrive après le retour à une ancienne sauvegarde.',
    action: 'adoptKey',
    label: 'Utiliser celui du dossier',
  },
  unknown: {
    line: 'Le fichier qui sert à rouvrir les copies a changé, et cet Espace de travail ne le connaît pas. Cela arrive après le retour à un état d’avant. Aucune copie ne se fait d’ici votre choix.',
    action: 'restoreKey',
    label: 'Remettre le bon fichier…',
  },
  foreign: { line: 'Le fichier qui sert à rouvrir les copies a été remplacé hors de Project OS.', action: 'restoreKey', label: 'Remettre le bon fichier' },
  damaged: { line: 'Le fichier qui sert à rouvrir les copies est abîmé.', action: 'restoreKey', label: 'Remettre le bon fichier' },
  tooNew: { line: 'Le fichier qui sert à rouvrir les copies vient d’une version plus récente. Mettez Project OS à jour.', action: null, label: '' },
};
export const ADOPT_LINES = [
  'À faire si vous êtes revenu à une ancienne sauvegarde, ou si vous avez remis ce poste dans un état plus ancien.',
  'Sinon, choisissez « Annuler » : une autre personne a pu changer ce fichier.',
];
/** Fichier inconnu : l'ouvrir d'abord, avec une preuve. */
export const OPEN_FIRST = 'Avec la feuille de secours ou le mot de passe du projet, ouvrez plutôt ce dossier : vous retrouverez ce qu’il contient de plus récent.';
export const OPEN_THIS = 'Ouvrir ce dossier…';
export const RESTORE_UNKNOWN_LINES = [
  'À faire seulement si personne n’a de quoi ouvrir ce dossier : ni feuille de secours, ni mot de passe du projet.',
  'Le projet continue tel qu’il est ici, avec une clé neuve. Les copies plus récentes de ce dossier ne s’ouvriront plus d’ici.',
];
export const RESTORE_DROPS_PASSWORD = 'Son mot de passe disparaît : choisissez-en un autre si vous partagez encore ce projet.';
export const SET_ASIDE = 'L’autre fichier sera gardé à côté, dans « .project-os ».';

export const holderLine = (h: NonNullable<ProjectCopyState['holder']>, at: string): string =>
  h.sameAccount ? `Un autre ordinateur, avec le même nom de session, a aussi écrit dans ce dossier le ${at}.` : `« ${h.account} » a aussi écrit dans ce dossier depuis Project OS, le ${at}.`;

export const formerLine = (count: number): string => `${plural(count, 'fichier d’une ancienne copie est resté', 'fichiers d’anciennes copies sont restés')} dans ce dossier.`;
export const CLEAR_FORMER_LINES = [
  'Ces copies datent d’avant la dernière reprise de ce dossier.',
  'Si vous êtes revenu à une ancienne sauvegarde, elles peuvent contenir un travail plus récent que cet Espace de travail.',
  'Une fois retirées, elles sont perdues. Vos documents ne sont pas touchés.',
];
