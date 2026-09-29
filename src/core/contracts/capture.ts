/**
 * CONTRAT PARTAGÉ — capture des opérations pour la synchronisation entre postes (pré-câblage P3-1, D3-2 du moment A des
 * missions 3 ; demandes de K, ADR-K6 point 5 ; réponse K-11). Responsable : coordination.
 *
 * Une **opération** est un appel d'API **de premier niveau** validé (méthode et paramètres validés), jamais une liste de
 * changements de lignes : elle est rejouée par le même dispatcher, sous le compte auteur, avec les mêmes contrôles
 * (accès, workflow, validation). Les appels imbriqués (`ctx.app.call`) ne sont pas des opérations : leurs effets et
 * leurs identifiants créés appartiennent à l'appel de premier niveau.
 */

/**
 * Opération échangée entre les postes et le point (type unique ; `SyncOperation` de K s'aligne sur lui ou en dérive).
 * `baseRevs` : révision lue de chaque entité modifiée, quand elle est connue (les méthodes de modification portent
 * `rev` dans leurs paramètres validés ; K la tire de là ; la détection des conflits est C4, ADR-0013).
 */
export interface CapturedCall {
  /** Identifiant de l'opération (UUID v7 de l'appel de premier niveau) : idempotence. */
  id: string;
  method: string;
  /** Paramètres validés, forme JSON (jamais d'octets : une méthode à octets n'est pas captée). */
  params: unknown;
  /** Identifiants des entités créées, dans l'ordre de création, appels imbriqués compris. */
  createdIds: string[];
  baseRevs: Record<string, number>;
  accountId: string | null;
  accountName: string;
  /** Horodatage logique hybride, posé par le module `sync` (nœud du coffre du poste) ; `null` avant. */
  hlc: string | null;
  /** Heure du poste à la capture. */
  at: string;
}

/**
 * Méthodes du poste, **jamais captées ni rejouées** (D3-2, A3L-8) : réglages et fenêtres du poste, espace ouvert,
 * profil, archives et restauration, synchronisation elle-même. Un module ajoute les siennes par sa déclaration
 * `replication.uncapturedMethods` (ex. choix du compte sur le poste, clés de coffre). Motif : nom exact ou `<espace>.*`.
 */
export const STATION_METHOD_PATTERNS: readonly string[] = ['app.*', 'profile.*', 'workspace.*', 'shell.*', 'backup.*', 'sync.*'];

/**
 * Noms de paramètres qui désignent un **chemin local** du poste (fichier ou dossier) : une méthode dont les paramètres
 * validés de premier niveau en contiennent un n'est **jamais captée** (le chemin n'existe pas sur les autres postes ; le
 * fichier suivra la synchronisation des fichiers, C5). Règle de nommage pour tout contrat : un chemin local s'appelle
 * `path`, `paths`, `directory`, `destination` ou se termine par `Path`.
 */
export const LOCAL_PATH_PARAM = /^(path|paths|directory|destination)$|Path$/;

/** Raison pour laquelle un appel n'est pas capturable (le crochet reçoit quand même ses transactions). */
export type UncapturedReason = 'station' | 'declared' | 'local-path' | 'binary' | 'outside-call';

/** Vrai si `method` correspond à l'un des motifs (`nom.exact` ou `espace.*`). */
export function matchesMethodPattern(method: string, patterns: readonly string[]): boolean {
  return patterns.some((p) => (p.endsWith('.*') ? method.startsWith(p.slice(0, -1)) : method === p));
}

/** Vrai si une valeur contient des octets (`Uint8Array`, `ArrayBuffer`, vues typées), en profondeur bornée. */
export function containsBinary(value: unknown, depth = 0): boolean {
  if (value === null || typeof value !== 'object') return false;
  if (ArrayBuffer.isView(value) || value instanceof ArrayBuffer) return true;
  if (depth >= 8) return false;
  if (Array.isArray(value)) return value.some((v) => containsBinary(v, depth + 1));
  return Object.values(value as Record<string, unknown>).some((v) => containsBinary(v, depth + 1));
}

/** Clés de premier niveau d'un paramètre qui désignent un chemin local (voir `LOCAL_PATH_PARAM`). */
export function localPathKeys(params: unknown): string[] {
  if (params === null || typeof params !== 'object' || Array.isArray(params)) return [];
  return Object.keys(params as Record<string, unknown>).filter((k) => LOCAL_PATH_PARAM.test(k));
}
