/**
 * Méthodes proposées au choix (nouveau projet, import d'un projet) : dernière version publiée de chaque méthode,
 * méthodes fournies d'abord puis ordre alphabétique. Une seule implémentation, importable par les autres modules
 * d'interface (contrôle des chevauchements, CH-24).
 */
import type { MethodVersionSummary } from '../../../core/contracts/entities';
import type { MethodStatus } from '../../../core/contracts/method';
import { compareSemver } from '../../../core/domain/semver';

/** Libellés du statut d'une version de méthode, communs au Studio et aux extensions (CH-29). */
export const METHOD_STATUS_LABELS: Record<MethodStatus, string> = {
  draft: 'Brouillon',
  published: 'Publiée',
  deprecated: 'Archivée',
};

/**
 * Copies faites pour un seul projet (UXI-12) : une rubrique ajoutée « à ce projet seulement » (D-783) copie la méthode sous une clé neuve,
 * dont la première version porte la note de l'ajout. Une copie faite au Studio, ou une rubrique ajoutée à une méthode déjà là, n'en est pas une.
 */
export function projectCopyKeys(methods: readonly MethodVersionSummary[]): ReadonlySet<string> {
  const first = new Map<string, MethodVersionSummary>();
  for (const m of methods) {
    const cur = first.get(m.key);
    if (!cur || compareSemver(m.version, cur.version) < 0) first.set(m.key, m);
  }
  return new Set([...first.values()].filter((m) => m.derivedFromKey && /^Rubriques? ajoutées? : /.test(m.releaseNote ?? '')).map((m) => m.key));
}

export function latestPublishedMethods(methods: MethodVersionSummary[]): MethodVersionSummary[] {
  const byKey = new Map<string, MethodVersionSummary>();
  for (const m of methods.filter((x) => x.status === 'published')) {
    const cur = byKey.get(m.key);
    if (!cur || compareSemver(m.version, cur.version) > 0) byKey.set(m.key, m);
  }
  return [...byKey.values()].sort((a, b) => (a.origin === b.origin ? a.name.localeCompare(b.name, 'fr') : a.origin === 'builtin' ? -1 : 1));
}
