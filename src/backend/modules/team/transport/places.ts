/**
 * Place de l'équipe, quelle qu'en soit la sorte (D-534, D-541) : un dossier partagé ou un petit serveur, contrôlé quand la personne le donne. Dans le
 * reste du code, une place est un texte : le chemin du dossier, ou l'adresse du serveur, qui commence par « https: ».
 */
import { randomUUID } from 'node:crypto';
import { PosError } from '../../../../core/contracts/errors';
import type { TeamTransport } from '../../../../core/contracts/team';
import { parseServerAddress, serverAddressText, type ServerAddress } from '../../../../core/contracts/team-server';
import { awayFromQueue } from '../../../shared/call-place';
import type { WorkspaceSession } from '../../../workspace/session';
import type { ModuleContext } from '../../types';
import { TeamFolderAway, teamFolderRefusal } from './folder/causes';
import { FolderTransport } from './folder/transport';
import { lookAtTeamPlace, type TeamFolderPlace, type TeamPlaceSetting } from './place';
import { TeamServerAway, teamServerRefusal } from './server/causes';
import { ServerClient } from './server/client';
import { teamDoor } from './server/door';
import { ServerTransport, type ServerDoor } from './server/transport';

export type PlaceAt = Pick<TeamFolderPlace, 'folder' | 'real'> | { server: string };
export interface PlaceUser {
  teamId: string;
  deviceId: string;
}

/** Ce que l'écran a donné : l'un ou l'autre. */
export function placeText({ folderPath, serverAddress }: { folderPath?: string | undefined; serverAddress?: string | undefined }): string {
  if (serverAddress === undefined) return folderPath!;
  return addressOf(serverAddress), serverAddress.trim();
}
export const isServerPlace = (place: string): boolean => /^https:/i.test(place);
export function addressOf(place: string): ServerAddress {
  const address = parseServerAddress(place);
  if (address === null) throw teamServerRefusal('address');
  return address;
}
const setting = (address: ServerAddress, teamId: string): TeamPlaceSetting => ({ teamId, server: serverAddressText({ ...address, code: null }), lastOkAt: null });

/** Transport vers une place déjà contrôlée, sans rien en retenir. */
export function transportTo(session: WorkspaceSession, place: PlaceAt, who: PlaceUser | null, door: ServerDoor | undefined): TeamTransport {
  const requireOwned = (): void => {
    if (session.isClosed) throw new PosError('WORKSPACE_NOT_OPEN', 'L’Espace de travail est fermé.');
    session.requireLockOwned();
  };
  if ('server' in place) {
    if (door === undefined) throw new Error('Le petit serveur demande de quoi se présenter.');
    return new ServerTransport({ address: addressOf(place.server), who, door, requireOwned });
  }
  if (who === null) throw new Error('Un dossier d’équipe s’ouvre au nom d’un ordinateur.');
  return new FolderTransport({ folder: place.folder, real: place.real, ...who, workspace: session.info.directory, requireOwned });
}

/** Quelle équipe se sert de ce serveur ? Lève la raison lisible s'il ne répond pas comme il faut. */
export async function lookAtServer(address: ServerAddress, signal: AbortSignal): Promise<{ teamId: string | null }> {
  const client = new ServerClient(address);
  try {
    return await readable(() => awayFromQueue(() => client.state(signal)));
  } finally {
    client.close();
  }
}
/** Une panne de la place, dite à la personne qui attend. */
export async function readable<T>(work: () => Promise<T>): Promise<T> {
  try {
    return await work();
  } catch (e) {
    if (e instanceof TeamServerAway) throw teamServerRefusal(e.why);
    if (e instanceof TeamFolderAway) throw teamFolderRefusal(e.why);
    throw e instanceof DOMException && e.name === 'TimeoutError' ? new PosError('NOT_FOUND', 'L’endroit où l’équipe échange ne répond pas. Réessayez dans un moment.', { reason: 'teamSilent' }) : e;
  }
}

export interface OpenedPlace {
  transport: TeamTransport;
  /** À garder dans les réglages du poste si le geste aboutit (`storeTeamPlace`). */
  setting: (teamId: string) => TeamPlaceSetting;
}
/**
 * Ouvre la place donnée pour créer une équipe ou y entrer (`TeamPlaces.open`). `empty` : elle ne sert à aucune équipe, et devient celle de `teamId` ;
 * `team` : une équipe y échange, celle de `teamId` s'il est donné.
 */
export async function openTeamPlace(
  ctx: ModuleContext, session: WorkspaceSession, place: string, expect: 'empty' | 'team', at: { teamId: string | null; deviceId: string | null }, signal: AbortSignal = AbortSignal.timeout(60_000),
): Promise<OpenedPlace> {
  const { teamId, deviceId } = at;
  if (!isServerPlace(place)) {
    const look = await lookAtTeamPlace(place, session.info.directory);
    if (expect === 'team' && look.teamId === null) throw teamFolderRefusal('noTeam');
    if (look.teamId !== null && (expect === 'empty' || teamId !== null) && look.teamId !== teamId) throw teamFolderRefusal('otherTeam');
    const { folder, real } = look.teamId === null && teamId !== null ? await lookAtTeamPlace(place, session.info.directory, teamId) : look;
    const known = teamId ?? look.teamId;
    return {
      // Lire une invitation ne demande pas d'identité.
      transport: transportTo(session, { folder, real }, { teamId: known ?? randomUUID(), deviceId: deviceId ?? randomUUID() }, undefined),
      setting: (id) => ({ teamId: id, folder, real, lastOkAt: null }),
    };
  }
  const address = addressOf(place);
  const there = await lookAtServer(address, signal);
  if (expect === 'team' && there.teamId === null) throw teamServerRefusal('noTeam');
  if (there.teamId !== null && (expect === 'empty' || teamId !== null) && there.teamId !== teamId) throw teamServerRefusal('otherTeam');
  const who = teamId === null || deviceId === null ? null : { teamId, deviceId };
  const transport = transportTo(session, { server: place }, who, teamDoor(session, ctx, who)) as ServerTransport;
  if (expect === 'empty' && there.teamId === null) {
    const { code } = address;
    if (code === null) throw teamServerRefusal('codeNeeded');
    await readable(() => transport.enter(signal, code));
  }
  return { transport, setting: (id) => setting(address, id) };
}
export const serverSetting = setting;
