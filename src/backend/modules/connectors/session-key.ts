/**
 * Accès « session » d'une source REST (CF-FINALISATION E7-1 ; D-347, US-042 ; note de conception de T7, § 4.2) : avant
 * la lecture ou le test, une session est **ouverte** avec la clé d'accès personnelle du coffre ; chaque requête de la
 * lecture porte le jeton de session rendu ; la session est **fermée dans tous les cas** (`finally`), échec compris, avec
 * son propre délai court. Générique : le descripteur dit les chemins, le schéma et les en-têtes (GLPI : `initSession`,
 * `user_token`, `Session-Token`, `App-Token`, `killSession`).
 *
 * - La clé ne part **qu'à l'ouverture**, dans `Authorization` ; jamais dans une adresse, jamais à une autre requête.
 * - Le jeton de session n'est **jamais rangé** (ni coffre, ni espace, ni trace, ni message) : il vit le temps d'une lecture.
 * - Toutes les adresses (ouverture, lecture, fermeture) sont sous l'origine et le chemin de base saisis (`accessUrl`, puis
 *   `allowedUrl` dans l'échange) ; une redirection n'est jamais suivie.
 * - Un refus se lit par le **code** d'erreur de l'outil seulement (`errorCodes` du descripteur, liste fermée) ; le texte de
 *   l'outil n'est jamais repris.
 */
import { PosError } from '../../../core/contracts/errors';
import { accessUrl, pointerGet, type RestSourceDescriptor } from '../../../core/connectors/descriptor';
import { sessionKeyOf, sessionTokenOf } from '../../../core/connectors/session-key';
import { hostOf } from '../../../core/providers/endpoint';
import type { BoundedResponse } from '../../../core/providers/transport';
import { exchange } from './remote';
import type { SourceReadContext } from './sources/index';

const NOTHING = 'rien n’est conclu ni écrit.';
/** Taille maximale d'une réponse d'ouverture ou de fermeture (un jeton, ou un court message d'erreur). */
const ACCESS_MAX_BYTES = 64 * 1024;
/** Délai de la fermeture : court, elle ne doit pas retenir la fin d'une lecture (la session expire seule côté outil). */
export const SESSION_CLOSE_TIMEOUT_SECONDS = 5;

/** Session ouverte : en-têtes à joindre à chaque requête de lecture, et fermeture (jamais en échec). */
export interface OpenedAccess {
  headers: Record<string, string>;
  close(): Promise<void>;
}

/** Code d'erreur de l'outil lu dans une réponse en échec (`errorCodes.pointer`), s'il est dans la liste du descripteur. */
export function knownErrorMessage(d: Pick<RestSourceDescriptor, 'errorCodes'>, res: BoundedResponse): string | null {
  if (!d.errorCodes) return null;
  let body: unknown;
  try {
    body = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(res.body));
  } catch {
    return null;
  }
  const code = pointerGet(body, d.errorCodes.pointer);
  return typeof code === 'string' && Object.prototype.hasOwnProperty.call(d.errorCodes.messages, code) ? d.errorCodes.messages[code]! : null;
}

function fixedHeaders(d: RestSourceDescriptor): Record<string, string> {
  return { accept: 'application/json', ...Object.fromEntries(Object.entries(d.headers ?? {}).map(([k, v]) => [k.toLowerCase(), v])) };
}

function openProblem(d: RestSourceDescriptor, res: BoundedResponse, host: string): string {
  const known = knownErrorMessage(d, res);
  if (known) return `Ouverture de la session sur « ${host} » refusée (${res.status}) : ${known} ${capitalized(NOTHING)}`;
  if (res.status >= 300 && res.status < 400) return `Ouverture de la session sur « ${host} » : l’outil répond par une redirection (${res.status}), jamais suivie automatiquement. Vérifiez l’adresse ; ${NOTHING}`;
  if (res.status === 404) return `Ouverture de la session sur « ${host} » : adresse introuvable (404). Saisissez l’adresse de l’outil telle qu’elle s’ouvre dans le navigateur ; ${NOTHING}`;
  if (res.status >= 500) return `Ouverture de la session sur « ${host} » : erreur de l’outil (${res.status}). Réessayez plus tard ; ${NOTHING}`;
  return `Ouverture de la session sur « ${host} » refusée (${res.status}). Vérifiez la clé d’accès enregistrée et demandez à l’administrateur de l’outil si l’accès par API est activé ; ${NOTHING}`;
}

const capitalized = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/**
 * Ouvre la session d'une source dont le descripteur porte un bloc `session`. Refus lisible (`VALIDATION` ou `CONFLICT`)
 * sans aucune valeur secrète ; la clé manquante ou mal formée est refusée **avant tout envoi**.
 */
export async function openSession(ctx: Pick<SourceReadContext, 'remote' | 'secret' | 'descriptor'>): Promise<OpenedAccess> {
  const d = ctx.descriptor;
  const s = d.session;
  if (!s) return { headers: {}, close: async () => undefined };
  const parts = sessionKeyOf(ctx.secret);
  const host = hostOf(ctx.remote.url);
  const app: Record<string, string> = parts.appToken !== null && s.appTokenHeader ? { [s.appTokenHeader.toLowerCase()]: parts.appToken } : {};
  // `secret: null` : l'échange n'ajoute aucune authentification ; la clé part seulement dans l'en-tête composé ici.
  const res = await exchange(ctx.remote, null, 'GET', { ...fixedHeaders(d), ...app, authorization: `${s.open.scheme} ${parts.key}` }, undefined, accessUrl(ctx.remote.url, s.open.path), { maxBytes: ACCESS_MAX_BYTES });
  if (res.status !== 200) throw new PosError('CONFLICT', openProblem(d, res, host));
  let body: unknown;
  try {
    body = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(res.body));
  } catch {
    throw new PosError('CONFLICT', `Ouverture de la session sur « ${host} » : réponse illisible (JSON attendu) ; ${NOTHING}`);
  }
  const token = sessionTokenOf(pointerGet(body, s.token.pointer));
  if (token === null) throw new PosError('CONFLICT', `Ouverture de la session sur « ${host} » : l’outil n’a pas rendu de jeton de session lisible ; ${NOTHING}`);
  const headers = { ...app, [s.token.header.toLowerCase()]: token };
  let closed = false;
  return {
    headers,
    close: async () => {
      if (closed) return;
      closed = true;
      try {
        await exchange({ ...ctx.remote, timeoutSeconds: SESSION_CLOSE_TIMEOUT_SECONDS }, null, 'GET', { ...fixedHeaders(d), ...headers }, undefined, accessUrl(ctx.remote.url, s.close.path), { maxBytes: ACCESS_MAX_BYTES });
      } catch {
        // Fermeture impossible : tue (la session expire seule côté outil) ; la lecture garde son issue.
      }
    },
  };
}

/** Exécute `fn` dans une session ouverte (en-têtes fournis), fermée ensuite dans tous les cas. */
export async function withSession<T>(ctx: Pick<SourceReadContext, 'remote' | 'secret' | 'descriptor'>, fn: (headers: Record<string, string>) => Promise<T>): Promise<T> {
  const access = await openSession(ctx);
  try {
    return await fn(access.headers);
  } finally {
    await access.close();
  }
}
