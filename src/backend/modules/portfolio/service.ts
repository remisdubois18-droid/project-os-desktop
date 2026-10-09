/**
 * Service du module Portefeuille (UC-21) : tout est recalculé à la lecture à partir des projets sources, via les
 * services du noyau (projets, objets, liens, phases, historique). Seule donnée propre : la capacité partagée des
 * ressources (table `portfolio_capacities`), dont chaque écriture est atomique et tracée dans l'historique.
 */
import type { WorkloadPeriodKind } from '../../../core/contracts/api/finance';
import type {
  DependencyEdge,
  DependencyOverview,
  DependencyTarget,
  PortfolioOverview,
  SharedCapacity,
  SharedWorkload,
} from '../../../core/contracts/api/portfolio';
import type { HistoryEvent, Item, Link, LinkEnd, Project, ProjectStatus, ProjectSummary } from '../../../core/contracts/entities';
import type { StateCategory } from '../../../core/contracts/method';
import type { MethodDefinition } from '../../../core/contracts/method';
import { findState, findType, findWorkflow } from '../../../core/domain/method-model';
import { formatAmount } from '../../../core/finance/format';
import { foldText } from '../../../core/domain/text';
import { buildEdges, computeProjectRow, computeSharedWorkload, computeTotals, DEPENDENCY_KIND, DEPENDENCY_RULES, portfolioRules, REPLACEMENT_END_LABEL } from '../../../core/portfolio';
import type { WorkspaceSession } from '../../workspace/session';

interface CapacityRow {
  resource: string;
  unit: string;
  period: WorkloadPeriodKind;
  capacity: number;
  updated_at: string;
  updated_by: string;
}

const toCapacity = (r: CapacityRow): SharedCapacity => ({
  resource: r.resource,
  unit: r.unit,
  period: r.period,
  capacity: r.capacity,
  updatedAt: r.updated_at,
  updatedBy: r.updated_by,
});

const ACTION_LABELS: Record<string, string> = {
  created: 'Création',
  updated: 'Modification',
  transitioned: 'Changement de statut',
  deleted: 'Suppression',
  restored: 'Restauration',
  accepted: 'Proposition acceptée',
  rejected: 'Proposition rejetée',
  migrated: 'Migration de méthode',
  migration_reverted: 'Annulation de migration',
  milestone_decided: 'Décision de jalon',
  baseline_captured: 'Nouvelle référence',
  closed: 'Clôture',
  reopened: 'Réouverture',
  archived: 'Archivage',
  unarchived: 'Sortie des archives',
};

const ACTIVE: ProjectStatus[] = ['active'];

const normalize = foldText;

/**
 * Ligne `link_ends` (lot L5, §D8 — même lecture que `links.ts`, recopiée ici : ce fichier-là appartient au lot
 * L5-3 en vol). La charge servie par le lien est renvoyée telle que stockée ; les valeurs absentes replient.
 */
interface LinkEndRow {
  item_id: string;
  project_id: string;
  ref: string | null;
  title: string | null;
  state_label: string | null;
  category: string | null;
  deleted: number | null;
  computed_at: string | null;
}

const toLinkEnd = (r: LinkEndRow): LinkEnd => ({
  itemId: r.item_id,
  projectId: r.project_id,
  ref: r.ref ?? '',
  title: r.title ?? '',
  stateLabel: r.state_label,
  category: (r.category ?? null) as StateCategory | null,
  deleted: r.deleted === 1,
  computedAt: r.computed_at ?? '',
});

/** Cache de lecture d'un appel : projets, définitions et objets chargés une seule fois. */
class ReadCache {
  private readonly defs = new Map<string, MethodDefinition>();
  private readonly itemsByProject = new Map<string, Item[]>();
  private readonly itemById = new Map<string, Item | null>();
  private readonly endByItemId = new Map<string, LinkEnd | null>();
  readonly projects: ProjectSummary[];
  private readonly projectById: Map<string, Project>;

  constructor(private readonly s: WorkspaceSession) {
    this.projects = s.projects.list();
    this.projectById = new Map(this.projects.map((p) => [p.id, p]));
  }

  project(id: string): Project | undefined {
    return this.projectById.get(id);
  }

  def(project: Project): MethodDefinition {
    const key = `${project.methodKey}@${project.methodVersion}`;
    if (!this.defs.has(key)) this.defs.set(key, this.s.projects.methodOf(project));
    return this.defs.get(key)!;
  }

  /** Objets du projet, y compris supprimés (les extrémités de dépendance supprimées restent visibles). */
  allItems(projectId: string): Item[] {
    if (!this.itemsByProject.has(projectId)) {
      const list = this.s.items.list({ projectId, includeDeleted: true });
      this.itemsByProject.set(projectId, list);
      for (const i of list) this.itemById.set(i.id, i);
    }
    return this.itemsByProject.get(projectId)!;
  }

  liveItems(projectId: string): Item[] {
    return this.allItems(projectId).filter((i) => !i.deletedAt);
  }

  item(id: string): { item: Item; def: MethodDefinition; project: Project } | null {
    if (!this.itemById.has(id)) {
      const row = this.s.db.get<{ project_id: string }>('SELECT project_id FROM items WHERE id = ?', id);
      if (row) this.allItems(row.project_id);
      if (!this.itemById.has(id)) this.itemById.set(id, null);
    }
    const item = this.itemById.get(id);
    if (!item) return null;
    const project = this.project(item.projectId);
    return project ? { item, def: this.def(project), project } : null;
  }

  /**
   * Extrémité de remplacement désignant cet objet cible (lot L5-4, §1 du REP) : une ligne `link_ends` existe et
   * `items` ne détient pas l'objet — même condition structurelle que `isReplacementEnd` (MC108 ; le vrai objet
   * primerait, D4). La charge D8 (référence, titre, état, catégorie, « supprimé ») est la seule donnée rendue.
   */
  replacementEnd(itemId: string): LinkEnd | null {
    if (!this.endByItemId.has(itemId)) {
      const r = this.s.db.get<LinkEndRow>(
        `SELECT e.item_id, e.project_id, e.ref, e.title, e.state_label, e.category, e.deleted, e.computed_at
         FROM link_ends e
         WHERE e.item_id = ? AND NOT EXISTS (SELECT 1 FROM items i WHERE i.id = e.item_id)
         LIMIT 1`,
        itemId,
      );
      this.endByItemId.set(itemId, r ? toLinkEnd(r) : null);
    }
    return this.endByItemId.get(itemId)!;
  }
}

export class PortfolioService {
  /** Dernière synthèse calculée et l'état de la base qui l'a produite (EC-19, lot R4). */
  private overviewCache: { key: string; value: PortfolioOverview } | null = null;

  constructor(private readonly s: WorkspaceSession) {}

  /**
   * Marque de l'état de la base : `total_changes()` compte toute ligne écrite par cette connexion (même dans une
   * transaction annulée : l'invalidation est alors seulement superflue) ; `PRAGMA data_version` change dès qu'une autre
   * connexion a validé une écriture. Marque identique = aucune donnée changée depuis le calcul précédent.
   */
  private dbStamp(): string {
    const changes = this.s.db.get<{ n: number }>('SELECT total_changes() AS n')?.n ?? -1;
    const version = this.s.db.get<{ data_version: number }>('PRAGMA data_version')?.data_version ?? -1;
    return `${changes}:${version}`;
  }

  private selected(cache: ReadCache, includeClosed: boolean): ProjectSummary[] {
    return cache.projects.filter((p) => includeClosed || ACTIVE.includes(p.status)).sort((a, b) => a.name.localeCompare(b.name, 'fr'));
  }

  /** Liens de dépendance possédés par les projets donnés (chaque lien appartient au projet de son objet aval). */
  private ownedLinks(projectIds: string[]): Link[] {
    return projectIds.flatMap((id) => this.s.links.list({ projectId: id, kind: DEPENDENCY_KIND }));
  }

  private describeEvent(ev: HistoryEvent, cache: ReadCache): string {
    const summary = (ev.data as { summary?: unknown } | null)?.summary;
    if (typeof summary === 'string' && summary.trim()) return summary;
    const action = ACTION_LABELS[ev.action] ?? ev.action;
    if (ev.entityKind === 'item') {
      const found = cache.item(ev.entityId);
      if (found) return `${action} : ${found.item.ref} « ${found.item.title} »`;
    }
    if (ev.entityKind === 'project') return `${action} du projet`;
    if (ev.entityKind === 'link') {
      // Extrémités résolues à la lecture (lot L5-4) : objet réel d'abord (D4), sinon la charge D8 servie par le
      // lien — référence et titre seuls, marqués ; jamais de nom ni de statut de projet cible (rien au-delà de la charge).
      const d = (ev.data ?? {}) as { fromId?: unknown; toId?: unknown; kind?: unknown };
      const text = (id: unknown): { label: string; charge: boolean } | null => {
        if (typeof id !== 'string') return null;
        const found = cache.item(id);
        if (found) return { label: `${found.item.ref} « ${found.item.title} »`, charge: false };
        const end = cache.replacementEnd(id);
        return end ? { label: `${end.ref} « ${end.title} »`, charge: true } : null;
      };
      const from = text(d.fromId);
      const to = text(d.toId);
      if (from && to) {
        const mark = (t: { label: string; charge: boolean }) => (t.charge ? `${t.label} (${REPLACEMENT_END_LABEL})` : t.label);
        return `${action} d’un lien : ${mark(from)} ${d.kind === 'depends_on' ? 'dépend de' : 'lié à'} ${mark(to)}`;
      }
      return `${action} d’un lien`;
    }
    return action;
  }

  /**
   * Synthèse du portefeuille. Optimisation EC-19 (lot R4) : tant que la base n'a pas changé (même marque, même date du
   * jour, même filtre), la synthèse précédente est rendue (copie) sans être recalculée ; toute écriture, locale ou d'une
   * autre connexion, la fait recalculer. Le résultat est identique au calcul complet (banc `portfolio-bench.test.ts`).
   */
  overview(today: string, includeClosed: boolean): PortfolioOverview {
    const key = `${this.dbStamp()}|${today}|${includeClosed}`;
    if (this.overviewCache?.key === key) return structuredClone(this.overviewCache.value);
    const value = this.computeOverview(today, includeClosed);
    // Marque relue après le calcul : une écriture pendant le calcul (impossible dans le même fil, mais sans coût) invalide.
    if (`${this.dbStamp()}|${today}|${includeClosed}` === key) this.overviewCache = { key, value: structuredClone(value) };
    return value;
  }

  private computeOverview(today: string, includeClosed: boolean): PortfolioOverview {
    const cache = new ReadCache(this.s);
    const selected = this.selected(cache, includeClosed);
    const edges = buildEdges(this.ownedLinks(selected.map((p) => p.id)), cache, today);
    const conflictsByProject = new Map<string, number>();
    for (const e of edges) if (e.conflicts.length) conflictsByProject.set(e.downstream.projectId, (conflictsByProject.get(e.downstream.projectId) ?? 0) + 1);

    const rows = selected.map((p) => {
      const def = cache.def(p);
      const lastEvent = this.s.history.list({ projectId: p.id, limit: 1 })[0] ?? null;
      return computeProjectRow(
        {
          project: p,
          methodName: p.methodName,
          def,
          items: cache.liveItems(p.id),
          phases: def.phases.length ? this.s.phases.overview(p.id) : null,
          lastEvent,
          lastEventSummary: lastEvent ? this.describeEvent(lastEvent, cache) : undefined,
          dependencyConflicts: conflictsByProject.get(p.id) ?? 0,
        },
        today,
      );
    });
    const excluded = cache.projects.filter((p) => !selected.includes(p));
    return {
      today,
      includeClosed,
      rows,
      totals: computeTotals(rows),
      excluded: { count: excluded.length, statuses: [...new Set(excluded.map((p) => p.status))] },
      rules: portfolioRules(includeClosed),
    };
  }

  dependencies(today: string, projectId: string | undefined, includeClosed: boolean): DependencyOverview {
    const cache = new ReadCache(this.s);
    let edges: DependencyEdge[];
    if (projectId) {
      this.s.projects.get(projectId);
      edges = buildEdges(this.s.links.list({ projectId, kind: DEPENDENCY_KIND, includeIncoming: true }), cache, today);
    } else {
      const ids = this.selected(cache, includeClosed).map((p) => p.id);
      edges = buildEdges(this.ownedLinks(ids), cache, today);
    }
    return {
      today,
      projectId: projectId ?? null,
      edges,
      conflictCount: edges.filter((e) => e.conflicts.length > 0).length,
      rules: [...DEPENDENCY_RULES, ...(projectId ? [] : [includeClosed ? 'Tous les projets sont retenus.' : 'Dépendances dont l’élément aval appartient à un projet actif.'])],
    };
  }

  targets(projectId: string, fromId: string | undefined, query: string | undefined, limit: number | undefined): DependencyTarget[] {
    const cache = new ReadCache(this.s);
    if (!cache.project(projectId)) this.s.projects.get(projectId); // NOT_FOUND
    const q = normalize(query?.trim() ?? '');
    const out: DependencyTarget[] = [];
    const projects = this.selected(cache, false).sort((a, b) => Number(b.id === projectId) - Number(a.id === projectId));
    for (const p of projects) {
      const def = cache.def(p);
      for (const it of cache.liveItems(p.id)) {
        if (it.id === fromId) continue;
        const type = findType(def, it.typeKey);
        const state = findState(findWorkflow(def, it.typeKey), it.state);
        const t: DependencyTarget = {
          itemId: it.id,
          ref: it.ref,
          title: it.title,
          typeLabel: type?.label ?? it.typeKey,
          stateLabel: state?.label ?? null,
          projectId: p.id,
          projectName: p.name,
        };
        if (q && !normalize(`${t.ref} ${t.title} ${t.projectName} ${t.typeLabel}`).includes(q)) continue;
        out.push(t);
      }
    }
    return out.slice(0, limit ?? 50);
  }

  workload(period: WorkloadPeriodKind, includeClosed: boolean): SharedWorkload {
    const cache = new ReadCache(this.s);
    const projects = this.selected(cache, includeClosed).map((p) => ({ project: p as Project, def: cache.def(p), items: cache.liveItems(p.id) }));
    return computeSharedWorkload(projects, period, this.capacities(), includeClosed);
  }

  capacities(): SharedCapacity[] {
    return this.s.db.all<CapacityRow>('SELECT * FROM portfolio_capacities ORDER BY resource, unit, period').map(toCapacity);
  }

  setCapacity(resource: string, unit: string, period: WorkloadPeriodKind, capacity: number | null): SharedCapacity[] {
    const name = resource.trim();
    const u = unit.trim();
    const periodWord = period === 'week' ? 'semaine' : 'mois';
    this.s.tx(() => {
      const before = this.s.db.get<CapacityRow>('SELECT * FROM portfolio_capacities WHERE resource = ? AND unit = ? AND period = ?', name, u, period);
      if (capacity === null) {
        if (!before) return;
        this.s.db.run('DELETE FROM portfolio_capacities WHERE resource = ? AND unit = ? AND period = ?', name, u, period);
      } else {
        if (before?.capacity === capacity) return;
        this.s.db.run(
          `INSERT INTO portfolio_capacities (resource, unit, period, capacity, updated_at, updated_by) VALUES (?, ?, ?, ?, ?, ?)
           ON CONFLICT (resource, unit, period) DO UPDATE SET capacity = excluded.capacity, updated_at = excluded.updated_at, updated_by = excluded.updated_by`,
          name,
          u,
          period,
          capacity,
          this.s.now(),
          this.s.actor.name,
        );
      }
      const summary =
        capacity === null
          ? `Capacité partagée de ${name} retirée (${u} par ${periodWord})`
          : `Capacité partagée de ${name} : ${formatAmount(capacity)} ${u} par ${periodWord}${before ? ` (au lieu de ${formatAmount(before.capacity)})` : ''}`;
      this.s.record({
        projectId: null,
        entityKind: 'portfolio_capacity',
        entityId: `${name}:${u}:${period}`,
        action: 'portfolio.capacity_set',
        changes: [{ field: 'capacity', before: before?.capacity ?? null, after: capacity }],
        data: { summary, resource: name, unit: u, period },
      });
    });
    return this.capacities();
  }
}
