/** Raisons pour lesquelles le dossier d'équipe ne sert pas, avec la phrase à montrer. Aucune n'empêche de travailler : les envois attendent. */
import { PosError } from '../../../../../core/contracts/errors';
import { PROJECT_FOLDER_CAUSES } from '../../../../../core/contracts/project-folder';
import type { TeamProblemKind } from '../../../../../core/contracts/api/team';
import { TeamTransportError } from '../../../../../core/contracts/team';
import { TEAM_DIR } from './layout';

export const TEAM_FOLDER_CAUSES = {
  noWrite: 'Windows ne vous laisse pas écrire dans ce dossier, ou pas y renommer et retirer un fichier. Demandez le droit « Modification » à la personne qui gère ce dossier.',
  full: PROJECT_FOLDER_CAUSES.full.message,
  location: PROJECT_FOLDER_CAUSES.location.message,
  noAnswer: PROJECT_FOLDER_CAUSES.noAnswer.message,
  notChecked: PROJECT_FOLDER_CAUSES.notChecked.message,
  noAccess: PROJECT_FOLDER_CAUSES.noAccess.message,
  busy: 'Dans le dossier de l’équipe, un fichier est tenu par un autre logiciel, ou protégé. Project OS réessaiera. Si cela dure, prévenez la personne qui gère ce dossier.',
  /** Même refus pendant un geste de la personne : rien ne le refera à sa place. */
  busyNow: 'Dans ce dossier, un fichier est tenu par un autre logiciel, ou protégé. Attendez un instant, puis recommencez avec le même dossier. Si cela dure, prévenez la personne qui gère ce dossier.',
  gone: 'Le dossier de l’équipe n’est plus à sa place. S’il a été déplacé ou renommé, montrez où il est.',
  noTeam: `Ce dossier ne contient pas les échanges de l’équipe (« ${TEAM_DIR} »). Vérifiez que le bon lecteur est branché et que c’est le bon dossier. S’il a été vidé, un administrateur peut y faire repartir l’équipe.`,
  otherTeam: 'Ce dossier sert déjà à une autre équipe. Choisissez-en un autre.',
  markerNewer: 'Ce dossier d’équipe vient d’une version plus récente de Project OS. Mettez Project OS à jour pour l’utiliser.',
  markerDamaged: 'La fiche du dossier d’équipe est illisible. Demandez à la personne qui gère le dossier de la remettre depuis une sauvegarde.',
  notAFolder: `Dans le dossier de l’équipe, un fichier, un dossier ou un lien n’est pas à sa place dans « ${TEAM_DIR} ». Demandez à la personne qui gère le dossier de le retirer.`,
  crowded: 'Le dossier de l’équipe contient trop de dossiers d’ordinateurs : certains ne sont plus lus. Demandez à la personne qui gère le dossier de retirer ceux qui sont de trop.',
  inside: 'Vous êtes à l’intérieur du dossier de l’équipe. Choisissez le dossier juste au-dessus.',
  inWorkspace: 'Ce dossier est dans un Espace de travail. Choisissez un dossier que toute l’équipe peut ouvrir.',
} as const;
export type TeamFolderCause = keyof typeof TEAM_FOLDER_CAUSES;

export const teamFolderRefusal = (cause: TeamFolderCause, path?: string): PosError =>
  new PosError(cause === 'noWrite' || cause === 'noAccess' ? 'FORBIDDEN' : 'NOT_FOUND', TEAM_FOLDER_CAUSES[cause], { reason: 'teamFolder', cause, ...(path === undefined ? {} : { path }) });

/** La phrase, et ce qui n'est pas à sa place quand on le sait : son chemin depuis le dossier de l'équipe. */
function messageOf(why: TeamFolderCause, path?: string): string {
  const at = why === 'notAFolder' && path !== undefined ? path.lastIndexOf(TEAM_DIR) : -1;
  if (at < 0) return TEAM_FOLDER_CAUSES[why];
  return `Dans le dossier de l’équipe, « ${path!.slice(at)} » n’est pas à sa place. Demandez à la personne qui gère le dossier de le retirer.`;
}

/** Le dossier ne sert pas pour l'instant : le contrat dit `away`, `why` dit pourquoi. */
export class TeamFolderAway extends TeamTransportError {
  constructor(readonly why: TeamFolderCause, path?: string) {
    super('away', messageOf(why, path));
  }
}

/** Raison d'attendre que dit cette erreur ; `null` : le dossier n'est pas en cause. `writing` : c'est une écriture qui est refusée. */
export function teamFolderCause(e: unknown, writing = true): TeamFolderCause | null {
  if (PosError.is(e)) {
    const { reason, cause } = (e.details ?? {}) as { reason?: unknown; cause?: unknown };
    if (reason === 'programStopped') return 'notChecked';
    return (reason === 'teamFolder' || reason === 'notReachable') && typeof cause === 'string' && cause in TEAM_FOLDER_CAUSES ? (cause as TeamFolderCause) : null;
  }
  const code = String((e as NodeJS.ErrnoException | undefined)?.code ?? '');
  if (code === '') return null;
  if (['ENOSPC', 'EDQUOT'].includes(code)) return 'full';
  if (code === 'EBUSY') return 'busy';
  if (code === 'EROFS') return 'noWrite';
  return ['EACCES', 'EPERM'].includes(code) ? (writing ? 'noWrite' : 'noAccess') : 'location';
}

/** Ces raisons, dites en lisant le dossier d'un seul ordinateur, ne disent rien des autres. */
export const isOneDevice = (e: unknown): boolean => e instanceof TeamFolderAway && ['notAFolder', 'noAccess', 'busy'].includes(e.why);

/** Ces travaux l'un après l'autre. Un refus limité à un ordinateur n'arrête pas les suivants : le premier est relancé à la fin. Une panne du dossier entier arrête tout. */
export async function eachApart(works: Iterable<() => Promise<void>>): Promise<void> {
  let held: { error: unknown } | null = null;
  for (const work of works) {
    try {
      await work();
    } catch (e) {
      if (!isOneDevice(e)) throw e;
      held ??= { error: e };
    }
  }
  if (held) throw held.error;
}

const KINDS: Record<TeamFolderCause, TeamProblemKind> = {
  noWrite: 'readOnly', full: 'full', location: 'unreachable', noAnswer: 'unreachable', notChecked: 'unreachable', noAccess: 'unreachable', busy: 'other', busyNow: 'other',
  gone: 'unreachable', noTeam: 'unreachable', otherTeam: 'otherTeam', markerNewer: 'needsUpdate', markerDamaged: 'damaged', notAFolder: 'damaged', crowded: 'damaged', inside: 'other', inWorkspace: 'other',
};
export const folderProblem = ({ why, message }: TeamFolderAway): { kind: TeamProblemKind; message: string } => ({ kind: KINDS[why], message });
