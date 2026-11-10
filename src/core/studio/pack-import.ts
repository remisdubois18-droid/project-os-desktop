/**
 * Import d'un fichier de méthode (SM-18, §27) : collisions, dépendances et modules exigés. Logique pure : les faits de l'espace
 * sont lus par le serveur (`backend/modules/studio/packs.ts`) et passés ici. SIGNATURES SEULEMENT à ce commit (essais rouges).
 */
import type { MethodStatus } from '../contracts/method';
import type { PackDependency } from './pack';

export type PackCollision = 'none' | 'new_version' | 'other_method' | 'other_key' | 'unknown';

export interface CollisionFacts {
  /** Versions de la même clé déjà dans l'espace. */
  sameKey: { version: string; status: MethodStatus; checksum: string }[];
  /** Identité portée par cette clé dans l'espace ; `null` si aucune. */
  uidOfKey: string | null;
  /** Autre clé de l'espace qui porte l'identité du fichier ; `null` sinon. */
  otherKeyOfUid: string | null;
}
export interface CollisionResult {
  install: 'absent' | 'identical' | 'conflict';
  collision: PackCollision;
  message: string;
}

export function classifyCollision(_file: { key: string; name: string; version: string; checksum: string; uid: string | null }, _facts: CollisionFacts): CollisionResult {
  throw new Error('SM-18 : non implémenté');
}

export interface DependencyReport {
  blocking: string[];
  toCheck: string[];
}
/** `lookup` rend les empreintes publiées du modèle de ce type pour la méthode, ou `null` s'il n'y en a aucun. */
export function checkDependencies(
  _deps: readonly PackDependency[],
  _lookup: (typeKey: string) => { published: string[] } | null,
  _labelOf: (typeKey: string) => string,
): DependencyReport {
  throw new Error('SM-18 : non implémenté');
}

/** Modules exigés que ce poste ne connaît pas. */
export function unknownModules(_required: readonly string[], _isKnown: (id: string) => boolean): string[] {
  throw new Error('SM-18 : non implémenté');
}

export interface ImportRoute {
  call: 'methods.importDefinition' | 'studio.importPack';
  /** Vrai : la méthode reste sur ce poste, non partagée avec l'équipe (dit à l'écran). */
  localOnly: boolean;
}
export function importRoute(_input: { canShare: boolean; envelope: 1 | 2; hasIdentity: boolean; hasDefinition: boolean }): ImportRoute {
  throw new Error('SM-18 : non implémenté');
}
