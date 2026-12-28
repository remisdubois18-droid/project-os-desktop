/**
 * Bibliothèque des méthodes prêtes à l'emploi vue par le Studio (stu-T3a) : origine affichée, état d'une entrée dans
 * l'espace, résumé du contenu. Logique pure ; l'ajout passe par `methods.importDefinition` (aucune API nouvelle).
 */
import type { MethodVersionSummary } from '../contracts/entities';
import type { MethodDefinition } from '../contracts/method';
import { METHOD_LIBRARY, METHOD_LIBRARY_PREFIX, type MethodLibraryEntry } from '../methods/library';
import { canonicalJson } from '../domain/canonical';
import { compareSemver } from '../domain/semver';
import { starterItems } from './starter-items';

/** La clé appartient-elle à l'espace réservé de la bibliothèque ? */
export function isLibraryKey(key: string): boolean {
  return key.startsWith(METHOD_LIBRARY_PREFIX);
}

/** Entrée de la bibliothèque de cette installation pour une clé et une version, s'il y en a une. */
export function libraryEntry(key: string, version: string): MethodLibraryEntry | undefined {
  return METHOD_LIBRARY.find((e) => e.definition.key === key && e.definition.version === version);
}

/** Dernière version d'une méthode de la bibliothèque (l'ordre du catalogue ne compte pas), s'il y en a une. */
export function latestLibraryEntry(key: string): MethodLibraryEntry | undefined {
  return METHOD_LIBRARY.filter((e) => e.definition.key === key).sort((a, b) => compareSemver(b.definition.version, a.definition.version))[0];
}

/**
 * La définition est-elle exactement celle de la bibliothèque (même clé, version et contenu) ? Comparaison du contenu
 * canonique, indépendante de l'ordre des propriétés.
 */
export function matchesLibrary(def: MethodDefinition): boolean {
  const entry = libraryEntry(def.key, def.version);
  return !!entry && canonicalJson(entry.definition) === canonicalJson(def);
}

/** Nom d'une méthode sans la mention « (inspirée de …) » de la bibliothèque. */
export function withoutInspiration(name: string): string {
  return name.replace(/\s*\(inspirée d[^)]*\)\s*$/, '');
}

/**
 * Nom proposé pour la copie d'une méthode : la mention « (inspirée de …) » d'une méthode prête à l'emploi n'est pas reprise
 * (Q-STU-1 : la marque ne passe ni dans le nom ni dans la clé d'une copie). Partagé par le noyau et l'écran.
 */
export function copyName(name: string): string {
  const suffix = ' (copie)';
  // Le nom d'une méthode compte 120 signes au plus (contrat) : la base est rognée pour que le mot « (copie) » tienne toujours.
  return `${withoutInspiration(name).slice(0, 120 - suffix.length).trimEnd()}${suffix}`;
}

/** État d'une entrée de la bibliothèque dans l'espace, pour le dialogue d'ajout. */
export type LibraryEntryState = 'absent' | 'added' | 'deprecated' | 'key_taken';

/**
 * État d'une entrée d'après le catalogue de l'espace (`methods.list({ includeDrafts: true })`) et, si la même clé et version
 * existent, l'égalité du contenu (`sameContent`, lue par `methods.get`). « key_taken » : la clé et la version existent avec
 * un autre contenu, ou seulement en brouillon (méthode créée avant la réservation, pack importé, sauvegarde ancienne).
 */
export function libraryEntryState(entry: MethodLibraryEntry, methods: MethodVersionSummary[], sameContent: boolean | null): LibraryEntryState {
  const found = methods.find((m) => m.key === entry.definition.key && m.version === entry.definition.version);
  if (!found) return 'absent';
  if (found.status === 'draft' || sameContent === false) return 'key_taken';
  return found.status === 'deprecated' ? 'deprecated' : 'added';
}

/** Résumé du contenu d'une méthode, montré avant l'ajout. */
export function librarySummary(def: MethodDefinition): { types: string[]; phases: string[]; meetings: string[]; starters: number } {
  const meetings = (def.modules?.meetings as { meetingTypes?: { label?: unknown }[] } | undefined)?.meetingTypes ?? [];
  return {
    types: def.objectTypes.map((t) => t.pluralLabel),
    phases: def.phases.map((p) => p.label),
    meetings: meetings.map((m) => String(m.label ?? '')).filter(Boolean),
    starters: starterItems(def).length,
  };
}

/**
 * Méthodes prêtes à l'emploi proposées dans « Nouveau projet » (D-356) : la **dernière version** de chaque méthode de la
 * bibliothèque dont l'espace ne connaît **aucune** version (ni publiée, ni archivée, ni en brouillon). Une méthode déjà dans
 * l'espace est déjà proposée par ses versions publiées ; une méthode archivée l'a été volontairement ; un nom court pris par une
 * méthode de l'espace ne peut pas être ajouté. Ordre : celui de la bibliothèque (première apparition de chaque clé).
 */
export function libraryChoices(methods: readonly Pick<MethodVersionSummary, 'key'>[]): MethodLibraryEntry[] {
  const known = new Set(methods.map((m) => m.key));
  const latest = new Map<string, MethodLibraryEntry>();
  for (const entry of METHOD_LIBRARY) {
    const key = entry.definition.key;
    if (known.has(key)) continue;
    const cur = latest.get(key);
    if (!cur || compareSemver(entry.definition.version, cur.definition.version) > 0) latest.set(key, entry);
  }
  return [...latest.values()];
}
