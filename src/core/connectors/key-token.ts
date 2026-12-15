/**
 * Genre d'authentification **« clé et jeton »** (`key-token`, fiche CONN-JT2, UC-39) : deux secrets pour une connexion —
 * une clé d'API et le jeton de la personne — comme les attend Trello. Aide **pure** (noyau : n'importe que `src/core/**`).
 *
 * - **Une seule entrée au coffre** par connexion : la valeur rangée porte les deux parties (`packKeyToken`), puis elle est
 *   liée à l'adresse et au compte comme tout secret (`bindSecret`). Aucun chemin d'effacement n'est à doubler : effacer
 *   l'entrée efface la clé et le jeton.
 * - La valeur traverse la lecture d'une source sans changement ; seul l'échange la décode pour composer l'en-tête
 *   `Authorization: OAuth oauth_consumer_key="<clé>", oauth_token="<jeton>"` (`keyTokenAuthorization`). La clé et le jeton
 *   ne vont **jamais** dans l'adresse, ni dans un descripteur.
 * - Une partie absente, de moins de 4 caractères (plancher du masquage, SEC-C-3) ou qui ne peut pas être écrite dans un
 *   en-tête entre guillemets (retour à la ligne, espace, guillemet, barre oblique inverse, caractère hors ASCII) est
 *   refusée avec un motif qui **ne cite aucune des deux parties**.
 * - Masquage : `secretsToMask` rend **chaque partie** ; masquer la valeur rangée entière laisserait passer la clé seule
 *   ou le jeton seul dans un message.
 */
import { PosError } from '../contracts/errors';
import { unpackSessionKey } from './session-key';

/** Les deux parties d'un secret « clé et jeton ». */
export interface KeyTokenParts {
  apiKey: string;
  token: string;
}

const FORM = 'project-os/key-token';
const NOTHING = 'Rien n’est lu ni écrit.';
/** Plancher du masquage (`scrubSecrets` ne masque jamais un secret plus court) : le même que celui du contrat. */
const MIN_LENGTH = 4;
/** Caractères écrits tels quels entre guillemets dans un en-tête : ASCII visible, sans guillemet ni barre oblique inverse. */
const SENDABLE = /^[\x21\x23-\x5B\x5D-\x7E]+$/;

/** Valeur unique à ranger au coffre (avant la liaison à l'adresse) : elle porte la clé d'API et le jeton. */
export function packKeyToken(apiKey: string, token: string): string {
  return JSON.stringify({ form: FORM, v: 1, apiKey, token });
}

/** Les deux parties d'une valeur rangée ; `null` pour toute autre valeur (absente, secret simple, forme inconnue). */
export function unpackKeyToken(value: string | null): KeyTokenParts | null {
  if (value === null) return null;
  let v: unknown;
  try {
    v = JSON.parse(value);
  } catch {
    return null;
  }
  if (v === null || typeof v !== 'object' || Array.isArray(v)) return null;
  const o = v as Record<string, unknown>;
  if (o.form !== FORM || o.v !== 1 || typeof o.apiKey !== 'string' || typeof o.token !== 'string') return null;
  return { apiKey: o.apiKey, token: o.token };
}

/** Motif du refus d'une clé ou d'un jeton (jamais leur valeur), ou `null` si les deux parties peuvent être envoyées. */
export function keyTokenPartsProblem(apiKey: string, token: string): string | null {
  for (const [name, value] of [['La clé d’API', apiKey], ['Le jeton', token]] as const) {
    if (value === '') return `${name} manque : cette connexion attend la clé d’API et le jeton.`;
    if (value.length < MIN_LENGTH) return `${name} fait moins de 4 caractères : cette valeur ne pourrait pas être masquée dans les messages du serveur.`;
    if (!SENDABLE.test(value)) return `${name} contient un caractère qui ne peut pas être envoyé (retour à la ligne, espace, guillemet, barre oblique inverse ou caractère accentué) : vérifiez la valeur copiée.`;
  }
  return null;
}

/**
 * Valeur de l'en-tête `Authorization` d'une connexion « clé et jeton », à partir de la valeur du coffre (déjà déliée de
 * son adresse). Refus lisible (`VALIDATION`), avant tout envoi, si le secret est absent, n'a pas la forme attendue ou
 * porte une partie qui ne peut pas être envoyée ; le motif ne cite jamais une partie.
 */
export function keyTokenAuthorization(secret: string | null): string {
  if (!secret) throw new PosError('VALIDATION', 'Aucune clé d’API ni aucun jeton enregistrés dans le coffre du poste pour cette connexion.');
  const parts = unpackKeyToken(secret);
  if (!parts) throw new PosError('VALIDATION', `Le secret enregistré dans le coffre du poste n’a pas la forme « clé d’API et jeton » : il n’est pas envoyé. Ressaisissez la clé d’API et le jeton. ${NOTHING}`);
  const problem = keyTokenPartsProblem(parts.apiKey, parts.token);
  if (problem) throw new PosError('VALIDATION', `${problem} Rien n’est envoyé : ressaisissez la clé d’API et le jeton. ${NOTHING}`);
  return `OAuth oauth_consumer_key="${parts.apiKey}", oauth_token="${parts.token}"`;
}

/**
 * Secrets à masquer dans un message conservé, à partir du secret en clair d'une connexion (`rawSecret`) : **chacune des
 * deux parties** d'une valeur « clé et jeton » (jamais la valeur rangée entière, dont les mots de forme masqueraient à
 * tort le texte) ; le secret lui-même pour tout autre genre ; rien s'il est absent.
 */
export function secretsToMask(secret: string | null): string[] {
  if (secret === null) return [];
  const parts = unpackKeyToken(secret);
  if (parts) return [parts.apiKey, parts.token];
  // « Clé d'accès personnelle » (D-347) : la clé et le jeton d'application, chacun.
  const session = unpackSessionKey(secret);
  if (session) return session.appToken !== null ? [session.key, session.appToken] : [session.key];
  return [secret];
}
