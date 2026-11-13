/**
 * Import d'un fichier de méthode (SM-18, §27) : collisions, dépendances, modules exigés et chemin d'écriture. Logique pure : les
 * faits de l'espace sont lus par le serveur (`backend/modules/studio/packs.ts`) et passés ici ; aucun module serveur, aucun écran.
 */
import type { MethodStatus } from '../contracts/method';
import type { PackDependency } from './pack';

/**
 * Relation entre le fichier et ce que l'espace contient déjà :
 * - `none` : méthode nouvelle ;
 * - `new_version` : même identité, même clé : le fichier est une nouvelle version de la méthode existante ;
 * - `other_method` : même clé, autre identité : une autre méthode (une autre clé est à choisir) ;
 * - `other_key` : cette identité est déjà portée par une autre clé de l'espace ;
 * - `unknown` : une identité manque d'un côté, règle d'avant (par clé et version).
 */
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

/** Une collision, une réponse : le fichier ne remplace jamais une version ; une identité commune fait une nouvelle version. */
export function classifyCollision(file: { key: string; name: string; version: string; checksum: string; uid: string | null }, facts: CollisionFacts): CollisionResult {
  const { key, name, version } = file;
  const added = `La version ${version} de « ${key} » sera ajoutée à l’espace, publiée et non modifiable.`;
  const same = facts.sameKey.find((v) => v.version === version);
  if (same) {
    if (same.status === 'draft') {
      return {
        install: 'conflict',
        collision: 'none',
        message: `Un brouillon ${key} ${version} existe dans cet espace : il n’est pas remplacé. Importez sous un autre nom court, ou archivez ou renumérotez le brouillon.`,
      };
    }
    if (same.checksum === file.checksum) {
      return { install: 'identical', collision: 'none', message: `La version ${version} de « ${key} » est déjà présente à l’identique : l’import ne changera rien.` };
    }
    if (file.uid !== null && facts.uidOfKey === file.uid) {
      // Même origine : l'identité appartient à cette clé, le fichier ne peut pas non plus être importé sous une autre clé.
      return {
        install: 'conflict',
        collision: 'other_key',
        message: `La version ${version} de « ${key} » existe déjà dans cet espace avec un contenu différent et la même origine : elle ne sera jamais remplacée, et ce fichier ne peut pas être importé sous un autre nom court.`,
      };
    }
    return {
      install: 'conflict',
      collision: 'none',
      message: `La version ${version} de « ${key} » existe déjà dans cet espace avec un contenu différent : elle ne sera jamais remplacée. Importez sous un autre nom court.`,
    };
  }
  if (facts.sameKey.length === 0) {
    if (file.uid !== null && facts.otherKeyOfUid !== null) {
      return {
        install: 'conflict',
        collision: 'other_key',
        message: `Cette méthode est déjà dans cet espace, sous le nom court « ${facts.otherKeyOfUid} » : elle ne peut pas être importée sous un autre nom court.`,
      };
    }
    return { install: 'absent', collision: 'none', message: added };
  }
  if (file.uid !== null && facts.uidOfKey !== null) {
    if (file.uid === facts.uidOfKey) {
      return {
        install: 'absent',
        collision: 'new_version',
        message: `La version ${version} s’ajoute à la méthode « ${name} », déjà dans cet espace avec la même origine : les versions existantes ne changent pas. Elle sera publiée et non modifiable.`,
      };
    }
    return {
      install: 'conflict',
      collision: 'other_method',
      message: 'Une autre méthode utilise déjà ce nom court dans cet espace : elle n’a pas la même origine que ce fichier. Importez le fichier sous un autre nom court : la méthode existante ne change pas.',
    };
  }
  return { install: 'absent', collision: 'unknown', message: added };
}

export interface DependencyReport {
  /** Modèle présent avec une autre empreinte : corruption de modèle (§22), l'import est refusé. */
  blocking: string[];
  /** Modèle absent : la méthode s'importe sans lui, « à vérifier ». */
  toCheck: string[];
}

/**
 * `lookup` rend les empreintes publiées des modèles de ce type pour la méthode, ou `null` s'il n'y en a aucune ; `latest` : la dernière
 * version publiée de chacun de ces modèles (SM-19, constat 2 de D-196 : l'empreinte qui fait foi est celle de la dernière version
 * publiée ; absent = toute empreinte publiée est acceptée, comme avant). `deliverableType` rend la sorte d'un document attendu du
 * fichier, ou `undefined` s'il n'y est pas : une dépendance qui en cite un autre rend le fichier incohérent.
 */
export function checkDependencies(
  deps: readonly PackDependency[],
  lookup: (typeKey: string) => { published: string[]; latest?: string[] } | null,
  labelOf: (typeKey: string) => string,
  deliverableType?: (id: string) => string | undefined,
): DependencyReport {
  const report: DependencyReport = { blocking: [], toCheck: [] };
  for (const dep of deps) {
    const label = labelOf(dep.typeKey);
    if (dep.deliverable !== undefined && deliverableType && deliverableType(dep.deliverable) !== dep.typeKey) {
      report.blocking.push(`Le fichier est incohérent : le modèle de document « ${label} » est rattaché à un document attendu que la méthode ne contient pas ou qui n’est pas de ce type.`);
      continue;
    }
    const found = lookup(dep.typeKey);
    if (!found) report.toCheck.push(`Le modèle de document « ${label} » n’est pas dans cet espace : la méthode est importée sans lui, à vérifier après l’import.`);
    else if (!found.published.includes(dep.sha256)) {
      report.blocking.push(`Le modèle de document « ${label} » de cet espace n’a pas le contenu attendu par cette méthode : le fichier n’est pas importé.`);
    } else if (found.latest && !found.latest.includes(dep.sha256)) {
      report.toCheck.push(`Une version plus récente du modèle de document « ${label} » existe dans cet espace : la méthode est importée, à vérifier après l’import.`);
    }
  }
  return report;
}

/** Modules exigés que ce poste ne connaît pas, dans l'ordre du fichier. */
export function unknownModules(required: readonly string[], isKnown: (id: string) => boolean): string[] {
  return required.filter((id) => !isKnown(id));
}

/** Mention « à vérifier » des modules inconnus : leur configuration est gardée telle quelle (règle d'une méthode venue d'une installation plus riche). */
export function unknownModulesNote(count: number): string {
  const what = count === 1 ? 'un module que ce poste ne connaît pas' : `${count} modules que ce poste ne connaît pas`;
  return `Cette méthode configure ${what} : sa configuration est gardée telle quelle, à vérifier après une mise à jour du logiciel.`;
}

export interface ImportRoute {
  call: 'methods.importDefinition' | 'studio.importPack';
  /** Vrai : la méthode reste sur ce poste, non partagée avec l'équipe (dit à l'écran). */
  localOnly: boolean;
}

/**
 * Chemin d'import de l'écran (droits de SM-12 (3)) : la définition lue est importée au premier niveau, donc partagée en équipe,
 * pour qui a le droit d'importer une définition ; sinon, ou si le fichier porte ce que la définition seule perdrait (identité,
 * filiation, note de version, « À quels projets »), le fichier lui-même est importé sur ce poste, et l'écran le dit.
 * `hasIdentity` : le fichier porte au moins l'un de ces éléments d'origine.
 */
export function importRoute(input: { canShare: boolean; envelope: 1 | 2; hasIdentity: boolean; hasDefinition: boolean }): ImportRoute {
  if (!input.hasDefinition || !input.canShare) return { call: 'studio.importPack', localOnly: true };
  if (input.envelope === 2 && input.hasIdentity) return { call: 'studio.importPack', localOnly: true };
  return { call: 'methods.importDefinition', localOnly: false };
}
