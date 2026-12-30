/**
 * Connexions choisies sur ce poste (SEC-N11 étendu aux connecteurs, D-1200). Sur le modèle des dossiers de projet (D-485) et
 * des pages de suivi (D-1082) : le fichier d'échange ou le serveur d'une connexion n'est touché — par la surveillance, une
 * lecture, un essai ou une écriture — qu'après avoir été choisi sur ce poste (création, modification, saisie du secret). Une
 * base reçue d'une autre personne ne fait donc contacter aucun chemin ni aucun serveur réglé par l'expéditeur.
 *
 * L'origine retenue est le serveur (adresse, sans le chemin) pour une connexion réseau, le chemin du fichier pour une
 * connexion locale ; elle est comparée à ce qui est rangé, pour qu'une connexion dont le chemin ou le serveur a changé dans
 * la base, mais pas ici, ne soit pas prise pour celle qui a été choisie.
 */
import { PosError } from '../../../core/contracts/errors';
import { originOf } from '../../../core/providers/endpoint';
import type { AppSettingsStore } from '../../app/settings';
import { parseJson } from '../../util/json';
import type { WorkspaceSession } from '../../workspace/session';

/** Motif du refus d'une connexion pas encore choisie sur ce poste (reconnu par la surveillance pour passer sans bruit). */
export const CONNECTOR_OTHER_STATION = 'connectorOtherStation';

const OTHER_STATION_MESSAGE =
  'Cette connexion n’a pas encore été choisie sur cet ordinateur : son fichier ou son serveur n’est pas contacté. Ouvrez-la dans « Connecteurs » et enregistrez-la sur ce poste pour l’utiliser ici.';

/** Refus d'une connexion pas encore choisie sur ce poste. */
export const otherStationRefusal = (): PosError => new PosError('FORBIDDEN', OTHER_STATION_MESSAGE, { reason: CONNECTOR_OTHER_STATION });

/** Vrai si une erreur est ce refus (la surveillance la passe sans la noter comme une panne). */
export const isOtherStationRefusal = (e: unknown): boolean => PosError.is(e) && (e.details as { reason?: unknown } | undefined)?.reason === CONNECTOR_OTHER_STATION;

/** Ce qu'il faut d'une connexion pour en relever l'origine contactée. */
export interface ConnectorContact {
  transport: 'file' | 'webdav';
  file_path: string;
  remote: string | null;
}

/** L'origine contactée : l'adresse du serveur pour une connexion réseau, le chemin du fichier pour une connexion locale. `null` : illisible. */
export function connectorOrigin(r: ConnectorContact): string | null {
  if (r.transport === 'webdav') {
    const url = parseJson<{ url?: unknown } | null>(r.remote ?? 'null', null)?.url;
    return typeof url === 'string' ? originOf(url) || null : null;
  }
  return r.file_path || null;
}

/** Vrai si cette connexion a été choisie sur ce poste, pour l'origine qu'elle a maintenant. */
export function connectorChosenHere(settings: AppSettingsStore, workspaceId: string, id: string, r: ConnectorContact): boolean {
  const known = settings.get().connectorPlaces[workspaceId]?.[id];
  if (!known) return false;
  const origin = connectorOrigin(r);
  return origin !== null && known.origin === origin;
}

/**
 * Note par son identifiant une connexion vivante comme choisie sur ce poste, en relisant son adresse actuelle. Pour les gestes
 * qui créent une connexion sans passer par `connectors.create` (relevé d'agenda Outlook ou Google, qui écrit un fichier .ics
 * local choisi par la personne).
 */
export function recordConnectorById(settings: AppSettingsStore, s: WorkspaceSession, id: string): void {
  const r = s.db.get<ConnectorContact>('SELECT transport, file_path, remote FROM connector_connections WHERE id = ? AND archived_at IS NULL', id);
  if (r) recordConnectorPlace(settings, s.info.id, id, r, s.now());
}

/** Note qu'une connexion a été choisie sur ce poste (geste local : création, modification, secret). Origine illisible : rien n'est noté. */
export function recordConnectorPlace(settings: AppSettingsStore, workspaceId: string, id: string, r: ConnectorContact, at: string): void {
  const origin = connectorOrigin(r);
  if (origin === null) return;
  settings.update((draft) => {
    const places = { ...draft.connectorPlaces[workspaceId] };
    places[id] = { origin, at };
    draft.connectorPlaces[workspaceId] = places;
  });
}

/** Oublie une connexion de ce poste (retrait). */
export function forgetConnectorPlace(settings: AppSettingsStore, workspaceId: string, id: string): void {
  settings.update((draft) => {
    const places = draft.connectorPlaces[workspaceId];
    if (!places || !(id in places)) return;
    const kept = { ...places };
    delete kept[id];
    if (Object.keys(kept).length === 0) delete draft.connectorPlaces[workspaceId];
    else draft.connectorPlaces[workspaceId] = kept;
  });
}

/** À l'ouverture : ne garde que les connexions encore vivantes (une connexion effacée ou retirée ne laisse rien). */
export function pruneConnectorPlaces(settings: AppSettingsStore, workspaceId: string, liveIds: ReadonlySet<string>): void {
  const places = settings.get().connectorPlaces[workspaceId];
  if (!places) return;
  const kept = Object.entries(places).filter(([id]) => liveIds.has(id));
  if (kept.length === Object.keys(places).length) return;
  settings.update((draft) => {
    if (kept.length === 0) delete draft.connectorPlaces[workspaceId];
    else draft.connectorPlaces[workspaceId] = Object.fromEntries(kept);
  });
}
