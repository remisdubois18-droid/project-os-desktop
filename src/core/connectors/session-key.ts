/**
 * Genre d'authentification **« clé d'accès personnelle »** (`session-key`, E7-0 ; D-347, US-042) : la clé personnelle de la
 * personne (pour GLPI, son « jeton d'API », onglet « Clés d'accès distant » de ses préférences) est échangée contre un
 * jeton de session à chaque lecture ; l'outil peut exiger en plus un **jeton d'application** fixé par son administrateur.
 * Aide **pure** (noyau : n'importe que `src/core/**`).
 *
 * - **Une seule entrée au coffre** par connexion (`packSessionKey`), liée ensuite à l'adresse comme tout secret
 *   (`bindSecret`) : effacer l'entrée efface la clé et le jeton d'application.
 * - La clé ne part **qu'à l'ouverture de la session** (`Authorization: <schéma> <clé>`, `sessionOpenHeaders`) ; le jeton
 *   d'application part à chaque requête quand il existe (exigence de l'outil). Jamais dans une adresse, jamais dans un
 *   descripteur. Le jeton de session rendu par l'outil n'est **jamais rangé** (mémoire d'une lecture).
 * - Une partie de moins de 4 caractères (plancher du masquage) ou qui ne peut pas être écrite dans un en-tête (retour à
 *   la ligne, espace, caractère hors ASCII visible) est refusée par un motif qui ne cite aucune valeur.
 * - Masquage : `sessionKeyParts` rend chaque partie (voir `secretsToMask` de `key-token.ts`).
 */
import { PosError } from '../contracts/errors';

/** Parties d'un secret « clé d'accès personnelle ». */
export interface SessionKeyParts {
  key: string;
  /** Jeton d'application exigé par certaines installations ; `null` : aucun. */
  appToken: string | null;
}

const FORM = 'project-os/session-key';
const NOTHING = 'Rien n’est lu ni écrit.';
const MIN_LENGTH = 4;
/** Caractères envoyables tels quels dans un en-tête : ASCII visible. */
const SENDABLE = /^[\x21-\x7E]+$/;

/** Valeur unique à ranger au coffre (avant la liaison à l'adresse). */
export function packSessionKey(key: string, appToken: string | null): string {
  return JSON.stringify({ form: FORM, v: 1, key, ...(appToken !== null ? { appToken } : {}) });
}

/** Parties d'une valeur rangée ; `null` pour toute autre valeur (absente, secret simple, autre forme). */
export function unpackSessionKey(value: string | null): SessionKeyParts | null {
  if (value === null) return null;
  let v: unknown;
  try {
    v = JSON.parse(value);
  } catch {
    return null;
  }
  if (v === null || typeof v !== 'object' || Array.isArray(v)) return null;
  const o = v as Record<string, unknown>;
  if (o.form !== FORM || o.v !== 1 || typeof o.key !== 'string') return null;
  if (o.appToken !== undefined && typeof o.appToken !== 'string') return null;
  return { key: o.key, appToken: typeof o.appToken === 'string' ? o.appToken : null };
}

/** Motif du refus d'une partie (jamais sa valeur), ou `null` si la clé et le jeton d'application éventuel peuvent partir. */
export function sessionKeyPartsProblem(key: string, appToken: string | null): string | null {
  const parts: [string, string][] = [['La clé d’accès', key], ...(appToken !== null ? ([['Le jeton d’application', appToken]] as [string, string][]) : [])];
  for (const [name, value] of parts) {
    if (value === '') return `${name} manque.`;
    if (value.length < MIN_LENGTH) return `${name} fait moins de 4 caractères : cette valeur ne pourrait pas être masquée dans les messages du serveur.`;
    if (!SENDABLE.test(value)) return `${name} contient un caractère qui ne peut pas être envoyé (retour à la ligne, espace ou caractère accentué) : vérifiez la valeur copiée.`;
  }
  return null;
}

/**
 * Parties lues du coffre, prêtes à partir. Refus lisible (`VALIDATION`) avant tout envoi si le secret manque, n'a pas la
 * forme attendue ou porte une partie qui ne peut pas être envoyée ; le motif ne cite jamais une valeur.
 */
export function sessionKeyOf(secret: string | null): SessionKeyParts {
  if (!secret) throw new PosError('VALIDATION', `Aucune clé d’accès enregistrée dans le coffre du poste pour cette connexion. ${NOTHING}`);
  const parts = unpackSessionKey(secret);
  if (!parts) throw new PosError('VALIDATION', `Le secret enregistré dans le coffre du poste n’a pas la forme « clé d’accès personnelle » : il n’est pas envoyé. Ressaisissez la clé. ${NOTHING}`);
  const problem = sessionKeyPartsProblem(parts.key, parts.appToken);
  if (problem) throw new PosError('VALIDATION', `${problem} Rien n’est envoyé : ressaisissez la clé. ${NOTHING}`);
  return parts;
}

/**
 * Jeton de session lu dans la réponse d'ouverture : chaîne de 8 à 1 024 caractères ASCII visibles (GLPI 11 et 12 le chiffrent
 * puis l'encodent : sa longueur suit celle de l'identifiant de session PHP, réglable), sinon `null` (refus par
 * l'appelant ; la valeur lue n'est jamais citée).
 */
export function sessionTokenOf(value: unknown): string | null {
  return typeof value === 'string' && value.length >= 8 && value.length <= 1024 && SENDABLE.test(value) ? value : null;
}
