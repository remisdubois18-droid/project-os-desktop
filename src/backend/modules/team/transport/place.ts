/**
 * Dossier d'équipe de ce poste (D-534) : contrôlé quand la personne le montre, gardé dans les réglages du poste. Un chemin lu dans une base ou
 * reçu d'un autre ordinateur n'est jamais contacté : le poste y présenterait le compte de la personne à un serveur qu'elle n'a pas choisi.
 */
import { isAbsolute, resolve } from 'node:path';
import { PosError } from '../../../../core/contracts/errors';
import type { AppSettings, AppSettingsStore } from '../../../app/settings';
import { awayFromQueue } from '../../../shared/call-place';
import type { FolderRefusal } from '../../../shared/deposit';
import { sharedFolders } from '../../../shared/folders';
import type { GestureArgs, GestureName, GestureResult } from '../../../shared/gestures';
import { locationOf } from '../../../shared/location';
import { SHARED_FOLDER_RULES } from '../../../shared/rules';
import { relationOf } from '../../../util/folder-relation';
import { realPathOf } from '../../../util/paths';
import { refuseBroadFolder } from '../../../util/system-folders';
import { TEAM_DIR } from './folder/layout';
import { teamFolderCause, teamFolderRefusal, type TeamFolderCause } from './folder/causes';

export type TeamPlaceSetting = AppSettings['teamPlaces'][string];
export type TeamFolderPlace = Extract<TeamPlaceSetting, { folder: string }>;

/** Place réglée sur ce poste pour cette équipe ; `null` : aucune. */
export function teamPlaceOf(settings: AppSettingsStore, workspaceId: string, teamId: string): TeamPlaceSetting | null {
  const place = settings.get().teamPlaces[workspaceId];
  return place?.teamId === teamId ? place : null;
}

/** `null` : ce poste oublie la place (équipe quittée). Ce qui s'y trouve n'est pas touché. */
export function storeTeamPlace(settings: AppSettingsStore, workspaceId: string, place: TeamPlaceSetting | null): void {
  settings.update((draft) => {
    if (place === null) delete draft.teamPlaces[workspaceId];
    else draft.teamPlaces[workspaceId] = place;
  });
}

export interface LookedPlace {
  folder: string;
  real: string;
  /** Équipe qui s'en sert déjà ; `null` : aucune. */
  teamId: string | null;
  /** Aucune équipe, et rien d'autre n'y est rangé. */
  isBare: boolean;
}

/**
 * Contrôle un dossier que la personne vient de montrer : complet, ni trop large ni dans un Espace de travail, joignable, inscriptible. Lève la
 * raison du refus. `forTeam` : en fait le dossier de cette équipe s'il n'est à aucune, et refuse celui d'une autre.
 */
export function lookAtTeamPlace(chosen: string, workspaceDir: string, forTeam: string | null = null): Promise<LookedPlace> {
  if (!isAbsolute(chosen)) throw new PosError('VALIDATION', 'Indiquez le chemin complet du dossier de l’équipe.');
  const folder = resolve(chosen);
  if (folder.split(/[\\/]/).includes(TEAM_DIR)) throw teamFolderRefusal('inside');
  refuseBroadFolder(folder, 'le dossier de l’équipe', 'Rien n’a changé.', { allowRoot: true, real: folder });
  if (relationOf(folder, workspaceDir) !== 'apart') throw teamFolderRefusal('inWorkspace');
  return awayFromQueue(async () => {
    const seen = await ask(folder, 'lookAtPlace', { path: folder, workspace: workspaceDir });
    if (seen.kind !== 'dir') throw teamFolderRefusal('gone');
    refuseBroadFolder(folder, 'le dossier de l’équipe', 'Rien n’a changé.', { allowRoot: true, real: seen.real });
    if (seen.inAnyWorkspace || relationOf(seen.real, realPathOf(workspaceDir)) !== 'apart') throw teamFolderRefusal('inWorkspace');
    const refusal = await ask(folder, 'writable', { folder });
    if (refusal !== null) throw teamFolderRefusal(WHY[refusal]);
    return { folder, real: seen.real, ...(await ask(folder, 'openTeamFolder', { folder, create: forTeam })) };
  });
}
const WHY: Record<FolderRefusal, TeamFolderCause> = { notAFolder: 'gone', absent: 'gone', silent: 'noAnswer', full: 'full', noRight: 'noWrite' };

async function ask<N extends GestureName>(folder: string, name: N, args: GestureArgs<N>): Promise<GestureResult<N>> {
  try {
    return await sharedFolders.ask(locationOf(folder), folder, name, args, { silenceMs: SHARED_FOLDER_RULES.gestureMs });
  } catch (e) {
    const cause = teamFolderCause(e, name !== 'lookAtPlace');
    if (cause === 'busy') throw teamFolderRefusal('busyNow');
    throw cause === null || PosError.is(e) ? e : teamFolderRefusal(cause);
  }
}
