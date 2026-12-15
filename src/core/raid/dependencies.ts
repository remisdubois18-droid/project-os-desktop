/**
 * Section « Dépendances » du RAID (audit US-035, FUN-06) : les liens `depends_on` qui touchent le projet, tels que les rend
 * `portfolio.dependencies` (règle unique des conflits, `core/portfolio/dependencies.ts`), relus pour le chef de projet :
 * - « bloquante » : l'élément qui attend est encore ouvert et l'élément attendu n'est pas terminé (ouvert, annulé ou supprimé) ;
 * - sens : « ce projet attend » (l'aval est du projet) ou « un autre projet attend celui-ci » (seul l'amont est du projet).
 * Sélection « ouverts » : les dépendances bloquantes seulement ; « tous » : toutes. Fonction pure, sans date courante.
 */
import type { DependencyEdge, DependencyEnd } from '../contracts/api/portfolio';
import type { RaidScope } from './overview';

export interface RaidDependencyRow {
  linkId: string;
  /** Élément qui attend (aval). */
  waiting: DependencyEnd;
  /** Élément attendu (amont). */
  awaited: DependencyEnd;
  /** Vrai : l'élément qui attend est de ce projet ; faux : un élément d'un autre projet attend un élément de celui-ci. */
  inbound: boolean;
  crossProject: boolean;
  blocking: boolean;
  /** Phrases des conflits, telles que les rend la règle des dépendances. */
  conflicts: string[];
}

export interface RaidDependencies {
  rows: RaidDependencyRow[];
  /** Toutes les dépendances du projet (la sélection peut en montrer moins). */
  total: number;
  blocking: number;
}

const OPEN = new Set(['todo', 'active']);
const isOpenEnd = (e: DependencyEnd) => !e.deleted && (e.category === null || OPEN.has(e.category));

/** Bloquante : l'aval attend encore (ouvert, non supprimé) et l'amont n'est pas terminé. */
export function isBlockingDependency(edge: Pick<DependencyEdge, 'downstream' | 'upstream'>): boolean {
  return isOpenEnd(edge.downstream) && (edge.upstream.deleted || edge.upstream.category !== 'done');
}

const REF_ORDER = new Intl.Collator('fr', { numeric: true });

export function computeRaidDependencies(edges: readonly DependencyEdge[], projectId: string, scope: RaidScope): RaidDependencies {
  const all = edges
    .filter((e) => e.downstream.projectId === projectId || e.upstream.projectId === projectId)
    .map(
      (e): RaidDependencyRow => ({
        linkId: e.linkId,
        waiting: e.downstream,
        awaited: e.upstream,
        inbound: e.downstream.projectId === projectId,
        crossProject: e.crossProject,
        blocking: isBlockingDependency(e),
        conflicts: e.conflicts.map((c) => c.message),
      }),
    );
  // Bloquantes d'abord, puis par échéance de l'élément attendu (sans date à la fin), puis par référence de l'élément qui attend.
  all.sort((a, b) => {
    if (a.blocking !== b.blocking) return a.blocking ? -1 : 1;
    const [da, db] = [a.awaited.due, b.awaited.due];
    if (da !== db) {
      if (da === null) return 1;
      if (db === null) return -1;
      return da < db ? -1 : 1;
    }
    return REF_ORDER.compare(a.waiting.ref, b.waiting.ref) || REF_ORDER.compare(a.awaited.ref, b.awaited.ref);
  });
  const blocking = all.filter((r) => r.blocking).length;
  return { rows: scope === 'all' ? all : all.filter((r) => r.blocking), total: all.length, blocking };
}
