/**
 * Place de l'équipe, quelle qu'en soit la sorte (D-534, D-541) : un dossier partagé ou un petit serveur, contrôlé quand la personne le donne. Dans le
 * reste du code, une place est un texte : le chemin du dossier, ou l'adresse du serveur, qui commence par « https: ».
 */
import { randomUUID } from 'node:crypto';
import { resolve } from 'node:path';
import { PosError } from '../../../../core/contracts/errors';
import type { TeamTransport } from '../../../../core/contracts/team';
import { parseServerAddress, serverAddressText, type ServerAddress } from '../../../../core/contracts/team-server';
import type { AppSettingsStore } from '../../../app/settings';
import { awayFromQueue } from '../../../shared/call-place';
import type { WorkspaceSession } from '../../../workspace/session';
import type { ModuleContext } from '../../types';
import { isLotOf } from '../keys/envelope';
import { TeamFolderAway, teamFolderRefusal } from './folder/causes';
import { FolderTransport, type LotCheck } from './folder/transport';
import { lookAtTeamPlace, type TeamFolderPlace, type TeamPlaceSetting } from './place';
import { TeamServerAway, teamServerRefusal } from './server/causes';
import { ServerClient } from './server/client';
import { teamDoor, type TeamDoor } from './server/door';
import { ServerTransport } from './server/transport';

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
export function transportTo(session: WorkspaceSession, place: PlaceAt, who: PlaceUser | null, door: TeamDoor | undefined): TeamTransport {
  const requireOwned = (): void => {
    if (session.isClosed) throw new PosError('WORKSPACE_NOT_OPEN', 'L’Espace de travail est fermé.');
    session.requireLockOwned();
  };
  if ('server' in place) {
    if (door === undefined) throw new Error('Le petit serveur demande de quoi se présenter.');
    return new ServerTransport({ address: addressOf(place.server), who, door, requireOwned });
  }
  if (who === null) throw new Error('Un dossier d’équipe s’ouvre au nom d’un ordinateur.');
  return new FolderTransport({ folder: place.folder, real: place.real, ...who, workspace: session.info.directory, requireOwned, ...(door === undefined ? {} : knownBy(door, who)) });
}
/** Ce que l'équipe d'ici sait des ordinateurs : de quoi écarter, dans un dossier où d'autres écrivent, un lot qui n'est pas de son auteur. */
function knownBy(door: TeamDoor, { teamId, deviceId: me }: PlaceUser): { isLot: LotCheck; devices: () => readonly string[]; isEntering: () => boolean } {
  return {
    isLot: (deviceId, scope) => {
      const signKey = deviceId === me ? (door.identity()?.signing.publicKey ?? null) : door.signKeyOf(deviceId);
      // Auteur pas encore connu : son numéro et sa portée se contrôlent déjà ; sa signature, à la réception.
      return (bytes, seq) => isLotOf(bytes, { teamId, deviceId, scope, seq, signKey });
    },
    isEntering: () => door.isEntering(),
    devices: () => door.access()?.devices.map((d) => d.id) ?? [],
  };
}

/** Quelle équipe se sert de ce serveur ? Lève la raison lisible s'il ne répond pas comme il faut. */
export async function lookAtServer(address: ServerAddress, signal: AbortSignal): Promise<{ teamId: string | null }> {
  const client = new ServerClient(address);
  try {
    return await readable(() => awayFromQueue(() => client.state(signal)));
  } catch (e) {
    // Le certificat d'un petit serveur n'est garanti que par la fin de son adresse : sans elle, c'est l'adresse qui est à recopier.
    const isCut = address.pin === null && PosError.is(e) && (e.details as { cause?: unknown } | undefined)?.cause === 'certificate';
    throw isCut ? teamServerRefusal('cut') : e;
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
    // Retenu avant de marquer le dossier, à part de la place réglée : si la suite échoue, l'essai suivant reprend la même équipe (`unfinishedTeam`).
    if (expect === 'empty' && teamId !== null) ctx.app.settings.update((draft) => void (draft.teamStarting[session.info.id] = { teamId, folder: look.folder }));
    const marked = look.teamId === null && teamId !== null ? await lookAtTeamPlace(place, session.info.directory, teamId) : look;
    const { folder, real } = marked;
    // Lire une invitation ne demande pas d'identité.
    const transport = transportTo(session, { folder, real }, { teamId: marked.teamId ?? randomUUID(), deviceId: deviceId ?? randomUUID() }, undefined);
    // Une création se reprend dans un dossier marqué, jamais dans celui où une équipe échange déjà.
    if (expect === 'empty' && look.teamId !== null && (await transport.heads(signal)).length > 0) throw teamFolderRefusal('otherTeam');
    return {
      transport,
      setting: (id) => {
        if (marked.teamId !== id) throw teamFolderRefusal('otherTeam');
        return { teamId: id, folder, real, lastOkAt: null };
      },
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
/**
 * Équipe dont ce dossier a été marqué d'ici sans que la création aboutisse. Un serveur n'en a pas besoin : tant que rien n'y est déposé, il se dit
 * libre, et le même code l'ouvre à une autre équipe.
 */
export function unfinishedTeam(settings: AppSettingsStore, workspaceId: string, place: string, teamId: string | null): string | null {
  const kept = settings.get().teamStarting[workspaceId];
  return kept && kept.teamId !== teamId && !isServerPlace(place) && kept.folder === resolve(place) ? kept.teamId : null;
}
export const serverSetting = setting;
