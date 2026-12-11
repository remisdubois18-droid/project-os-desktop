/**
 * Cible d'un appel `connectors.*` pour le contrôle d'accès (crochet `resolveAccessTarget`, K-3 ; tranche CF-E1b de la
 * fiche `connecteurs-familles` v12, §3.2) : le projet de la ligne de connexion **de ce poste**.
 *
 * Les connexions de tableur ou d'agenda, leurs liens et leurs synchronisations sont propres au poste (`index.ts`,
 * `stationTables`) ; leur historique ne l'est pas (choix de M pour MC88-M-3) et un réalignement le retire. Sans ce
 * crochet, la cible d'un appel sur une connexion réalignée restait l'espace (refus prudent : seule une permission sur
 * tout l'espace s'appliquait), et un compte limité au projet perdait l'accès à sa propre connexion.
 *
 * Le contrôle d'accès ne consulte ce crochet que si l'historique ne donne pas le projet (`resolveCallTarget`, règle
 * `entity` : l'historique d'abord) ; un projet rendu qui n'existe pas sur ce poste reste refusé (`fromModule` contrôle
 * `isProject`). Lecture seule, deux requêtes au plus.
 * - `connectors.syncs` (`connectionId`) → projet de cette connexion ;
 * - `connectors.getSync` (`id` d'une synchronisation) → projet de la connexion de cette trace ;
 * - méthode dont la règle d'accès porte sur l'`id` d'une connexion (`CONNECTION_BY_ID`) → projet de cette connexion ;
 * - toute autre méthode → `undefined` (règle ordinaire du contrôle d'accès) : messagerie (`connectors.mail*`, tables du
 *   projet, historique répliqué), méthode dont la règle porte sur `projectId` (`connectors.list`, `inspect`, `create`)
 *   ou sur l'espace (`catalog`), méthode nouvelle non listée, autre module ; de même pour un identifiant absent ou
 *   inconnu.
 * Seul le paramètre de la règle de la méthode est lu (défense en profondeur, principe de K, `targets.ts` : « un autre
 * identifiant ajouté à l'appel ne choisit pas la cible ») : un `id` ou un `connectionId` ajouté à un appel dont la règle
 * porte sur `projectId` n'est jamais lu, même si un schéma de paramètres venait à l'accepter. L'essai
 * `connectors-acces-realignement.test.ts` confronte ces listes aux règles du catalogue d'accès.
 * L'objet rendu est la connexion (jamais un objet du noyau).
 */
import type { WorkspaceSession } from '../../workspace/session';
import type { AccessTarget } from '../types';

/** Méthodes dont la règle d'accès porte sur l'`id` d'une connexion de tableur ou d'agenda (`access/catalog.ts`). */
export const CONNECTION_BY_ID: ReadonlySet<string> = new Set([
  'connectors.get',
  'connectors.update',
  'connectors.archive',
  'connectors.analyse',
  'connectors.apply',
  'connectors.setSecret',
  'connectors.clearSecret',
  'connectors.setPolicy',
  'connectors.rekeyLinks',
  'connectors.testRemote',
  'connectors.run',
]);
/** Méthode dont la règle porte sur le `connectionId` d'une connexion. */
export const CONNECTION_BY_CONNECTION_ID = 'connectors.syncs';
/** Méthode dont la règle porte sur l'`id` d'une synchronisation (trace `connector_syncs`). */
export const SYNC_BY_ID = 'connectors.getSync';

export function resolveConnectorsAccessTarget(call: { method: string; params: unknown }, session: WorkspaceSession): AccessTarget | undefined {
  const { method } = call;
  if (method !== CONNECTION_BY_CONNECTION_ID && method !== SYNC_BY_ID && !CONNECTION_BY_ID.has(method)) return undefined;
  if (typeof call.params !== 'object' || call.params === null) return undefined;
  const p = call.params as Record<string, unknown>;
  const text = (k: string): string | undefined => (typeof p[k] === 'string' && p[k] !== '' ? (p[k] as string) : undefined);
  const db = session.db;
  let connectionId: string | undefined;
  if (method === CONNECTION_BY_CONNECTION_ID) connectionId = text('connectionId');
  else if (method === SYNC_BY_ID) {
    const syncId = text('id');
    connectionId = syncId ? db.get<{ connection_id: string }>('SELECT connection_id FROM connector_syncs WHERE id = ?', syncId)?.connection_id : undefined;
  } else connectionId = text('id');
  if (!connectionId) return undefined;
  const row = db.get<{ project_id: string }>('SELECT project_id FROM connector_connections WHERE id = ?', connectionId);
  return row ? { projectId: row.project_id, objectId: connectionId } : undefined;
}
