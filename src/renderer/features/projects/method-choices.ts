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
  deprecated: 'Dépréciée',
};

export function latestPublishedMethods(methods: MethodVersionSummary[]): MethodVersionSummary[] {
  const byKey = new Map<string, MethodVersionSummary>();
  for (const m of methods.filter((x) => x.status === 'published')) {
    const cur = byKey.get(m.key);
    if (!cur || compareSemver(m.version, cur.version) > 0) byKey.set(m.key, m);
  }
  return [...byKey.values()].sort((a, b) => (a.origin === b.origin ? a.name.localeCompare(b.name, 'fr') : a.origin === 'builtin' ? -1 : 1));
}
