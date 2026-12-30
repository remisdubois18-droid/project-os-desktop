/**
 * Jetons OAuth dans le coffre du poste (chantier CONN-M365 ; coffre « v2 » de la fiche `connecteurs-familles`, §2.7) :
 * la valeur conservée porte l'application (`clientId`) et les origines (API, point de jetons) pour lesquelles les
 * jetons ont été obtenus. Lus pour une autre application ou une autre origine, ils ne sont **jamais rendus** :
 * « reconnexion nécessaire ». Jamais dans l'espace, une sauvegarde, l'historique ni un message.
 *
 * Un coffre verrouillé lève son erreur dédiée (`vaultLockedError`), jamais avalée ici : l'interface invite à
 * déverrouiller. Sans coffre utilisable, l'écriture est refusée par le coffre lui-même (jamais en clair).
 */
import type { SecretStore } from '../../app/secrets';

export interface OAuthRecord {
  v: 2;
  kind: 'oauth2';
  apiOrigin: string;
  tokenOrigin: string;
  clientId: string;
  /** Compte connecté (adresse), pour l'affichage seulement. */
  account: string;
  refreshToken: string | null;
  accessToken: string;
  expiresAt: string;
  /** Fin annoncée de la connexion entière ; absente : inconnue. */
  endsAt?: string;
  scopes: string[];
}

export type OAuthBinding = Pick<OAuthRecord, 'apiOrigin' | 'tokenOrigin' | 'clientId'>;

export type OAuthRead = { state: 'absent' } | { state: 'ok'; record: OAuthRecord } | { state: 'reconnect' };

function parse(stored: string): OAuthRecord | null {
  let r: Partial<OAuthRecord> | null = null;
  try {
    r = JSON.parse(stored) as Partial<OAuthRecord>;
  } catch {
    return null;
  }
  if (!r || typeof r !== 'object' || r.v !== 2 || r.kind !== 'oauth2') return null;
  if (typeof r.apiOrigin !== 'string' || typeof r.tokenOrigin !== 'string' || typeof r.clientId !== 'string' || typeof r.accessToken !== 'string' || typeof r.expiresAt !== 'string') return null;
  if (r.refreshToken !== null && typeof r.refreshToken !== 'string') return null;
  return {
    v: 2,
    kind: 'oauth2',
    apiOrigin: r.apiOrigin,
    tokenOrigin: r.tokenOrigin,
    clientId: r.clientId,
    account: typeof r.account === 'string' ? r.account : '',
    refreshToken: r.refreshToken ?? null,
    accessToken: r.accessToken,
    expiresAt: r.expiresAt,
    ...(typeof r.endsAt === 'string' ? { endsAt: r.endsAt } : {}),
    scopes: Array.isArray(r.scopes) ? r.scopes.filter((s): s is string => typeof s === 'string') : [],
  };
}

export function writeOAuthRecord(secrets: SecretStore, key: string, record: OAuthRecord): void {
  secrets.set(key, JSON.stringify(record));
}

/** Lecture liée : jetons rendus seulement pour la même application et les mêmes origines. */
export function readOAuthRecord(secrets: SecretStore, key: string, expected: OAuthBinding): OAuthRead {
  const stored = secrets.get(key);
  if (stored === null) return { state: 'absent' };
  const record = parse(stored);
  if (!record || record.clientId !== expected.clientId || record.apiOrigin !== expected.apiOrigin || record.tokenOrigin !== expected.tokenOrigin) return { state: 'reconnect' };
  return { state: 'ok', record };
}

/** Les jetons d'une valeur du coffre, quelle que soit sa liaison (seulement pour les masquer dans un message). */
export function oauthSecretsOf(stored: string | null): string[] {
  const r = stored === null ? null : parse(stored);
  return r ? [r.accessToken, ...(r.refreshToken ? [r.refreshToken] : [])] : [];
}
