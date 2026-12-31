/**
 * Service du module Portefeuille (UC-21) : tout est recalculé à la lecture à partir des projets sources, via les
 * services du noyau (projets, objets, liens, phases, historique). La capacité de chaque personne est celle de sa fiche
 * (D-328, module `resources`), la même que dans l'onglet « Charge » des projets.
 */
import { classificationMap } from './demand';
import { codedRef, withProjectCode } from '../../../core/domain/qualified-ref';
import type { WorkloadPeriodKind } from '../../../core/contracts/api/finance';
import type {
  DependencyEdge,
  DependencyOverview,
  DependencyTarget,
  PortfolioOverview,
  ProjectShiftTrial,
  SharedCapacity,
  SharedWorkload,
  WorkloadScenarioRequest,
} from '../../../core/contracts/api/portfolio';
import type { FieldValues, HistoryEvent, Item, Link, LinkEnd, Project, ProjectStatus, ProjectSummary, Provenance, UnreadableCount } from '../../../core/contracts/entities';
import type { ObjectTypeDef, WorkflowStateDef } from '../../../core/contracts/method';
import type { MethodDefinition } from '../../../core/contracts/method';
import type { PhaseStatus } from '../../../core/contracts/entities';
import { PosError } from '../../../core/contracts/errors';
import { toIsoDate } from '../../../core/domain/dates';
import { assigneeOf } from '../../../core/reminders/work';
import type { ConstraintType } from '../../../core/domain/task-constraint';
import { withPauses } from '../../../core/domain/task-pauses';
import { calendarFor, type WorkcalCalendars } from '../../../core/domain/workcal-resolve';
import type { WorkCalendar } from '../../../core/domain/workdays';
import { planPhaseRows } from '../../../core/domain/phase-rows';
import { phaseMilestoneLabel } from '../../../core/domain/phases';
import { foldText } from '../../../core/domain/text';
import { toEvent } from '../core/history';
import { fieldIssues, isFieldValue, ORIGIN_KINDS, pausesRead } from '../core/items';
// GANTT-LIENS (relance 1) : même lecture des liens que `links.list`, type et décalage compris (CH-12 : plus de copie locale).
import { toLink, type LinkRow } from '../core/links';
import { toLinkEnd, type LinkEndRow } from '../core/link-end';
import { parseJson } from '../../util/json';
import { buildEdges, type EdgeContext, computeProjectRow, computeSharedWorkload, computeTotals, DEPENDENCY_KIND, DEPENDENCY_RULES, portfolioRules, REPLACEMENT_END_LABEL, type PortfolioPhasesView } from '../../../core/portfolio';
import { reportEditionsOf } from '../../../core/reports/edition-port';
import { editionsOutOfProgress } from '../../../core/reports/edition-progress';
import { NO_PEOPLE_SOURCE, PEOPLE_DIRECTORY_SERVICE, type PeopleDirectorySource } from '../../../core/people';
import { NO_ASSIGNMENTS_SOURCE, RESOURCE_ASSIGNMENTS_SERVICE, type ResourceAssignmentsSource } from '../../../core/resources';
import { NO_REMAINING_SOURCE, TIMESHEETS_REMAINING_SERVICE, type WorkloadRemainingSource } from '../../../core/timesheets';
import { brokenEdges, limitChange, loadChange, shiftProjectItems } from '../../../core/portfolio/project-shift';
import { computeRoadmapRow } from '../../../core/portfolio/roadmap';
import { levelShared } from '../../../core/portfolio/shared-leveling';
import { simulateWorkloadScenario, type WorkloadScenarioBase } from '../../../core/portfolio/workload-scenario';
import { NO_CAPACITIES_SOURCE, RESOURCE_CAPACITIES_SERVICE, type ResourceCapacitiesSource } from '../../../core/resources';
import { dbStamp } from '../../db/sqlite';
import { liveEvent } from '../../workspace/aside-events';
import type { WorkspaceSession } from '../../workspace/session';
import { carriedStateOf, hasOwnDays, readCalendars } from '../workcal/read';

const ACTION_LABELS: Record<string, string> = {
  created: 'Création',
  updated: 'Modification',
  transitioned: 'Changement de statut',
  reordered: 'Changement de place',
  deleted: 'Suppression',
  restored: 'Restauration',
  accepted: 'Proposition acceptée',
  rejected: 'Proposition rejetée',
  migrated: 'Changement de version de la méthode',
  migration_reverted: 'Annulation du changement de version',
  milestone_decided: 'Décision de jalon',
  baseline_captured: 'Nouvelle référence',
  closed: 'Clôture',
  reopened: 'Réouverture',
  archived: 'Archivage',
  unarchived: 'Sortie des archives',
  // Dépôt du fichier du projet dans le dossier partagé (F2) : trace propre au poste, qui devient la dernière activité du projet.
  deposited: 'Projet enregistré dans le dossier partagé',
  // Relais d'un projet (F3) : traces propres au poste, qui deviennent la dernière activité du projet.
  relay_given: 'Projet donné',
  relay_handed_back: 'Projet rendu',
  relay_reclaimed: 'Projet repris en main',
  relay_write_confirmed: 'Modification confirmée sur un projet donné',
  relay_extended: 'Date de fin du prêt changée',
  relay_taken_over: 'Projet repris sans l’accord de la personne qui le tenait',
  refreshed: 'Projet mis à jour depuis un fichier',
};

const ACTIVE: ProjectStatus[] = ['active'];


const normalize = (text: string): string => foldText(text).replace(/\s+/g, ' ');

/** Candidat de la recherche de cibles (PERF-N03). */
interface TargetCandidate {
  target: DependencyTarget;
  text: string;
  item: Item;
}
/** Candidats déjà parcourus et suite du parcours, gardés tant que la base n'a pas changé. */
interface LazyTargets {
  seen: TargetCandidate[];
  rest: Generator<TargetCandidate>;
  /** Erreur qui a interrompu le parcours : rendue à chaque appel suivant. */
  failed?: { error: unknown };
}
/** Même ordre que `localeCompare(…, 'fr')`, collateur créé une fois (PERF-N03). */
const NAME_ORDER = new Intl.Collator('fr');

/** Ligne `items` (mêmes colonnes que `ItemService`, recopiées pour la lecture groupée EC-19). */
interface ItemRow {
  id: string;
  project_id: string;
  type_key: string;
  ref: string;
  seq: number;
  title: string;
  state: string | null;
  fields: string;
  origin: string;
  created_at: string;
  created_by: string;
  updated_at: string;
  updated_by: string;
  rev: number;
  deleted_at: string | null;
  phase: string | null;
  method_element?: string | null;
  constraint_type?: string | null;
  constraint_date?: string | null;
  deadline?: string | null;
  start_half?: number | null;
  end_half?: number | null;
  pauses?: string | null;
}

/** Même construction que `toItem` du noyau (`items.list`) : lecture groupée seulement, aucune règle nouvelle. */
const toCachedItem = (r: ItemRow): Item => ({
  id: r.id,
  projectId: r.project_id,
  typeKey: r.type_key,
  ref: r.ref,
  title: r.title,
  state: r.state,
  fields: parseJson<FieldValues>(r.fields, {}),
  phase: r.phase ?? null,
  origin: parseJson<Provenance>(r.origin, { kind: 'manual' }),
  createdAt: r.created_at,
  createdBy: r.created_by,
  updatedAt: r.updated_at,
  updatedBy: r.updated_by,
  rev: Number(r.rev),
  deletedAt: r.deleted_at,
  // Tranche l3-5c : document attendu porté (`isCarrier`), lu par `editionsOutOfProgress` — comme `toItem`, une édition porteuse compte.
  ...(r.method_element ? { methodElement: r.method_element } : {}),
  // D-555 : contrainte et date limite, lues par les retards entre projets et les scénarios de charge.
  ...(r.constraint_type ? { constraintType: r.constraint_type as ConstraintType } : {}),
  ...(r.constraint_type && r.constraint_date ? { constraintDate: r.constraint_date } : {}),
  ...(r.deadline ? { deadline: r.deadline } : {}),
  ...(r.start_half ? { startHalf: true as const } : {}),
  ...(r.end_half ? { endHalf: true as const } : {}),
  ...pausesRead(r.pauses),
});

/** Méthode d'un projet : sa version (`clé@version`) et sa définition, `null` si elle manque (les calculs du projet le disent). */
interface ProjectMethod {
  key: string;
  def: MethodDefinition | null;
}
/** Fiche qui ne se lit pas (D-532) : hors de tous les calculs, gardée pour dire combien n'y sont pas. */
interface DamagedItem {
  id: string;
  projectId: string;
  deleted: boolean;
}

/** Élément lu, ou `null` s'il ne se lit pas : mêmes règles que `items.get`, jugées une seule fois, à la lecture de la ligne. */
function soundItem(r: ItemRow, def: MethodDefinition | null): Item | null {
  try {
    const item = toCachedItem(r);
    const shaped = Object.values(item.fields).every(isFieldValue) && ORIGIN_KINDS.includes(item.origin.kind);
    return shaped && (!def || fieldIssues(def, item.typeKey, item.fields)?.length === 0) ? item : null;
  } catch (e) {
    if (!PosError.is(e) || e.code !== 'WORKSPACE_INVALID') throw e;
    return null;
  }
}

const damagedItem = (r: ItemRow): DamagedItem => ({ id: r.id, projectId: r.project_id, deleted: r.deleted_at !== null });

/** Ligne `project_phases` (même lecture que `PhaseService.rows`, recopiée). */
interface ProjectPhaseRow {
  project_id: string;
  phase_key: string;
  position: number;
  status: PhaseStatus;
  entered_at: string | null;
  exited_at: string | null;
  planned_end: string | null;
}

/** Morceaux de requêtes `IN (…)` : sous la borne des variables SQLite, une seule passe par lot. */
const chunksOf = <T>(list: readonly T[], size = 400): T[][] => {
  const out: T[][] = [];
  for (let i = 0; i < list.length; i += size) out.push(list.slice(i, i + size));
  return out;
};
const marks = (n: number): string => new Array<number>(n).fill(0).map(() => '?').join(', ');

/**
 * Éléments déjà lus, projet par projet, gardés d'un appel du portefeuille à l'autre (PERF-N03, audit du 2026-12-16). Après une
 * écriture de ce poste, seuls les projets dont les éléments ont changé sont relus : une empreinte par projet (nombre de lignes,
 * plus grand numéro de ligne, somme des révisions, dernière mise à jour, dernière création, somme de contrôle des
 * identifiants, longueur totale des colonnes lues), calculée par une
 * seule requête sans rien décoder, dit lesquels. Une écriture d'une autre connexion (`PRAGMA data_version`) fait tout relire.
 * Les éléments gardés ne sont jamais modifiés par leurs lecteurs (calculs purs) ; un essai le vérifie en les gelant.
 */
export class ItemSnapshot {
  private readonly byProject = new Map<string, { sig: string; method: string; items: Item[]; damaged: DamagedItem[] }>();
  private stamp = '';
  private dataVersion = -1;
  private signatures = new Map<string, string>();

  constructor(private readonly db: WorkspaceSession['db']) {}

  /** Empreintes à jour pour la marque `stamp` de la base ; projets dont l'empreinte a changé oubliés. */
  private refresh(stamp: string): void {
    if (stamp === this.stamp) return;
    const version = this.db.get<{ data_version: number }>('PRAGMA data_version')?.data_version ?? -1;
    if (version !== this.dataVersion) this.byProject.clear();
    this.dataVersion = version;
    this.stamp = stamp;
    this.signatures = new Map(
      this.db
        .all<{ project_id: string; sig: string }>(
          `SELECT project_id, COUNT(*) || ':' || MAX(rowid) || ':' || SUM(rev) || ':' || MAX(updated_at) || ':' || MAX(created_at) || ':' ||
                  SUM(unicode(substr(id, -1)) + 7 * unicode(substr(id, -2, 1)) + 49 * unicode(substr(id, -3, 1))) || ':' ||
                  SUM(length(id) + length(type_key) + length(ref) + length(title) + IFNULL(length(state), 0) + length(fields) + length(origin)
                      + IFNULL(length(phase), 0) + IFNULL(length(deleted_at), 0) + IFNULL(length(method_element), 0) + length(updated_by)
                      + length(created_by) + length(created_at)) || ':' ||
                  IFNULL(GROUP_CONCAT(id || constraint_type || IFNULL(constraint_date, ''), ','), '') || ':' || IFNULL(GROUP_CONCAT(id || deadline, ','), '') || ':' ||
                  IFNULL(GROUP_CONCAT(CASE WHEN start_half + 0 > 0 OR end_half + 0 > 0 THEN id || IFNULL(start_half, 0) || IFNULL(end_half, 0) END, ','), '') || ':' || IFNULL(GROUP_CONCAT(id || pauses, ','), '') AS sig
           FROM items GROUP BY project_id`,
        )
        .map((r) => [r.project_id, r.sig]),
    );
    for (const [id, entry] of this.byProject) if (this.signatures.get(id) !== entry.sig) this.byProject.delete(id);
  }

  /**
   * Éléments des projets donnés (supprimés compris, ordre `type_key, seq`) et fiches qui ne se lisent pas, relus seulement pour les projets
   * changés ; un projet passé à une autre méthode l'est aussi : elle dit ce qui se lit.
   */
  itemsOf(stamp: string, projectIds: readonly string[], methodOf: (projectId: string) => ProjectMethod): Map<string, { items: Item[]; damaged: DamagedItem[] }> {
    this.refresh(stamp);
    const out = new Map<string, { items: Item[]; damaged: DamagedItem[] }>();
    const missing: string[] = [];
    for (const id of projectIds) {
      const kept = this.byProject.get(id);
      if (kept && kept.method === methodOf(id).key) out.set(id, kept);
      else missing.push(id);
    }
    for (const ids of chunksOf(missing)) {
      const read = new Map(ids.map((id) => [id, { sig: this.signatures.get(id) ?? '', method: methodOf(id), items: [] as Item[], damaged: [] as DamagedItem[] }]));
      for (const r of this.db.all<ItemRow>(`SELECT * FROM items WHERE project_id IN (${marks(ids.length)}) ORDER BY project_id, type_key, seq`, ...ids)) {
        const entry = read.get(r.project_id)!;
        const item = soundItem(r, entry.method.def);
        if (item) entry.items.push(item);
        else entry.damaged.push(damagedItem(r));
      }
      for (const [id, entry] of read) {
        this.byProject.set(id, { ...entry, method: entry.method.key });
        out.set(id, entry);
      }
    }
    return out;
  }
}

/** Cache de lecture d'un appel : projets, définitions et objets chargés une seule fois. */
class ReadCache {
  private readonly defs = new Map<string, MethodDefinition>();
  private readonly itemsByProject = new Map<string, Item[]>();
  private readonly itemById = new Map<string, Item | null>();
  /** Fiches lues qui ne se lisent pas (D-532) : `null` dans `itemById`, absentes de `itemsByProject`. */
  private readonly damagedById = new Map<string, DamagedItem>();
  private readonly endByLink = new Map<string, LinkEnd | null>();
  /** Type et états par clé, par définition (EC-19 : accès direct en place des `find` répétés). */
  private readonly typeLookups = new Map<MethodDefinition, Map<string, { type: ObjectTypeDef; states: Map<string, WorkflowStateDef> }>>();
  readonly projects: ProjectSummary[];
  private readonly projectById: Map<string, Project>;

  constructor(
    private readonly s: WorkspaceSession,
    private readonly snapshot?: { items: ItemSnapshot; stamp: string },
  ) {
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

  private readonly methods = new Map<string, ProjectMethod>();
  private readonly methodOf = (projectId: string): ProjectMethod => {
    let m = this.methods.get(projectId);
    if (!m) {
      const project = this.project(projectId);
      let def: MethodDefinition | null = null;
      try {
        if (project) def = this.def(project);
      } catch {
        // Méthode absente : refusée par le calcul qui la demande, comme avant.
      }
      m = { key: project ? `${project.methodKey}@${project.methodVersion}` : '', def };
      this.methods.set(projectId, m);
    }
    return m;
  };

  /** Garde une ligne lue : l'élément, ou la fiche qui ne se lit pas. */
  private keepRow(r: ItemRow): Item | null {
    const item = soundItem(r, this.methodOf(r.project_id).def);
    if (!item) this.damagedById.set(r.id, damagedItem(r));
    this.itemById.set(r.id, item);
    return item;
  }

  /** Accès par clé aux types et états d'une méthode (même résolution que `findType`/`findState`). */
  typeInfo(def: MethodDefinition): Map<string, { type: ObjectTypeDef; states: Map<string, WorkflowStateDef> }> {
    let m = this.typeLookups.get(def);
    if (!m) {
      m = new Map();
      const workflows = new Map<string, (typeof def.workflows)[number]>();
      for (const w of def.workflows) if (!workflows.has(w.key)) workflows.set(w.key, w);
      for (const t of def.objectTypes) {
        if (m.has(t.key)) continue; // premier gagnant, comme `findType` en cas de clé dupliquée
        const wf = t.workflow ? workflows.get(t.workflow) : undefined;
        const states = new Map<string, WorkflowStateDef>();
        for (const s of wf?.states ?? []) if (!states.has(s.key)) states.set(s.key, s);
        m.set(t.key, { type: t, states });
      }
      this.typeLookups.set(def, m);
    }
    return m;
  }

  /**
   * Objets de plusieurs projets en une requête par lot (EC-19) : même lecture que `items.list`
   * (`includeDeleted`, ordre `type_key, seq` par projet) — les projets sont déjà connus, la sonde
   * d'existence de `items.list` n'a pas lieu d'être rejouée pour chacun.
   */
  preloadItems(projectIds: readonly string[]): void {
    const missing = projectIds.filter((id) => !this.itemsByProject.has(id));
    if (this.snapshot) {
      // PERF-N03 : éléments gardés d'un appel à l'autre, seuls les projets changés sont relus.
      for (const [id, { items, damaged }] of this.snapshot.items.itemsOf(this.snapshot.stamp, missing, this.methodOf)) {
        this.itemsByProject.set(id, items);
        for (const item of items) this.itemById.set(item.id, item);
        for (const d of damaged) {
          this.itemById.set(d.id, null);
          this.damagedById.set(d.id, d);
        }
      }
      return;
    }
    for (const ids of chunksOf(missing)) {
      for (const id of ids) this.itemsByProject.set(id, []);
      const rows = this.s.db.all<ItemRow>(`SELECT * FROM items WHERE project_id IN (${marks(ids.length)}) ORDER BY project_id, type_key, seq`, ...ids);
      for (const r of rows) {
        const item = this.keepRow(r);
        if (item) this.itemsByProject.get(r.project_id)!.push(item);
      }
    }
  }

  /**
   * Objets désignés par identifiant (extrémités de liens) en une requête par lot (EC-19) : mêmes lignes
   * qu'`items.get`, sans recharger le projet entier. Les absents sont notés `null` (résolution figée pour l'appel).
   */
  ensureItems(ids: Iterable<string>): void {
    const missing = [...new Set(ids)].filter((id) => !this.itemById.has(id));
    for (const chunk of chunksOf(missing)) {
      const rows = this.s.db.all<ItemRow>(`SELECT * FROM items WHERE id IN (${marks(chunk.length)})`, ...chunk);
      for (const r of rows) this.keepRow(r);
      for (const id of chunk) if (!this.itemById.has(id)) this.itemById.set(id, null);
    }
  }

  /** Objets du projet, y compris supprimés (les extrémités de dépendance supprimées restent visibles). */
  allItems(projectId: string): Item[] {
    if (!this.itemsByProject.has(projectId)) this.preloadItems([projectId]);
    return this.itemsByProject.get(projectId)!;
  }

  liveItems(projectId: string): Item[] {
    return this.allItems(projectId).filter((i) => !i.deletedAt);
  }

  /**
   * Fiches qui ne se lisent pas, comptées par projet : celles de ces projets hors corbeille, et celles, corbeille comprise, que désignent ces
   * extrémités de liens (leur dépendance n'est pas montrée). Absent s'il n'y en a pas. Rien n'est relu.
   */
  uncounted(projectIds: readonly string[], endIds: readonly string[]): { unreadable?: UnreadableCount[] } {
    if (this.damagedById.size === 0) return {};
    const projects = new Set(projectIds);
    const ends = new Set(endIds);
    const counts = new Map<string, number>();
    for (const d of this.damagedById.values()) if ((!d.deleted && projects.has(d.projectId)) || ends.has(d.id)) counts.set(d.projectId, (counts.get(d.projectId) ?? 0) + 1);
    const unreadable = [...counts].flatMap(([projectId, count]) => {
      const project = this.project(projectId);
      return project ? [{ projectId, projectName: project.name, count }] : [];
    });
    return unreadable.length ? { unreadable: unreadable.sort((a, b) => NAME_ORDER.compare(a.projectName, b.projectName)) } : {};
  }

  item(id: string): { item: Item; def: MethodDefinition; project: Project } | null {
    if (!this.itemById.has(id)) this.ensureItems([id]);
    const item = this.itemById.get(id);
    if (!item) return null;
    const project = this.project(item.projectId);
    return project ? { item, def: this.def(project), project } : null;
  }

  /**
   * Dernier événement de chaque projet en une requête par lot (EC-19) : `seq` est la clé primaire auto-incrémentée
   * des événements, `MAX(seq)` désigne exactement la ligne que `history.list(limit: 1)` rendait. La charge jointe
   * `toEnd` des événements de lien n'est pas lue ici : `describeEvent` résout les extrémités lui-même.
   */
  lastEvents(projectIds: readonly string[]): Map<string, HistoryEvent> {
    const out = new Map<string, HistoryEvent>();
    for (const ids of chunksOf(projectIds)) {
      // Projet partagé : la page s'imprime et s'exporte, les demandes et les arbitrages n'y paraissent pas (D-543).
      const shared = JSON.stringify(ids.filter((id) => this.s.teamRightsOf?.(this.s, id)));
      const rows = this.s.db.all<Parameters<typeof toEvent>[0]>(
        `SELECT e.* FROM events e
         JOIN (SELECT project_id, MAX(seq) AS mx FROM events WHERE project_id IN (${marks(ids.length)}) AND ${liveEvent(this.s.db, 'events')}
                 AND NOT (action LIKE 'portfolio.%' AND project_id IN (SELECT value FROM json_each(?))) GROUP BY project_id) t
           ON e.project_id = t.project_id AND e.seq = t.mx`,
        ...ids,
        shared,
      );
      for (const r of rows) if (r.project_id) out.set(r.project_id, toEvent(r));
    }
    return out;
  }

  /**
   * Extrémité de remplacement de **ce lien** désignant cet objet (lot L5-4, §1 du REP) : la ligne `link_ends` du lien
   * existe et `items` ne détient pas l'objet — même condition structurelle que `isReplacementEnd` (MC108 ; le vrai objet
   * primerait, D4), même lecture que la charge `toEnd` jointe par l'historique (`link_id` et objet). Jamais la ligne d'un
   * autre lien vers le même objet ; lien retiré (extrémité partie en CASCADE) : rien. La charge D8 (référence, titre,
   * état, catégorie, « supprimé ») est la seule donnée rendue.
   */
  linkEnd(linkId: string, itemId: string): LinkEnd | null {
    const key = `${linkId}|${itemId}`;
    if (!this.endByLink.has(key)) {
      const r = this.s.db.get<LinkEndRow>(
        `SELECT e.item_id, e.project_id, e.ref, e.title, e.state_label, e.category, e.deleted, e.computed_at
         FROM link_ends e
         WHERE e.link_id = ? AND e.item_id = ? AND NOT EXISTS (SELECT 1 FROM items i WHERE i.id = e.item_id)
         LIMIT 1`,
        linkId,
        itemId,
      );
      this.endByLink.set(key, r ? toLinkEnd(r) : null);
    }
    return this.endByLink.get(key)!;
  }
}

export class PortfolioService {
  /** Dernière synthèse calculée et l'état de la base qui l'a produite (EC-19, lot R4). */
  private overviewCache: { key: string; value: PortfolioOverview } | null = null;
  /**
   * Résultats gardés des autres lectures du portefeuille (PERF-N03, audit du 2026-12-16) : charge partagée (résultat par
   * période, et ses entrées communes aux périodes), dépendances, candidats de la recherche de cibles. Même règle que la
   * synthèse : valables tant que la marque de la base (`dbStamp`) et le reste de la clé (jour, filtre) n'ont pas
   * changé ; toute écriture les oublie tous. Rendus en copie (`structuredClone`) : un appelant qui modifie sa réponse ne
   * touche jamais ce qui est gardé.
   */
  private readonly kept = new Map<string, unknown>();
  private keptStamp = '';
  /**
   * Lectures de la base (projets, définitions, éléments, extrémités) partagées par les appels du portefeuille tant que la base
   * n'a pas changé (PERF-N03) : la synthèse, la charge, les dépendances et la recherche de cibles ne
   * relisent plus chacune tout l'espace. Toute écriture repart d'une lecture neuve.
   */
  private shared: { key: string; cache: ReadCache } | null = null;
  /** Éléments gardés d'un état de la base à l'autre, relus projet par projet (PERF-N03). */
  private readonly items: ItemSnapshot;

  constructor(private readonly s: WorkspaceSession) {
    this.items = new ItemSnapshot(s.db);
  }

  private dbStamp(): string {
    return dbStamp(this.s.db);
  }

  /** Cache de lecture des appels (PERF-N03) : celui de l'appel précédent si la base n'a pas changé. */
  private readCache(): ReadCache {
    const stamp = this.dbStamp();
    const key = `${stamp}|${this.s.actor.id}`;
    if (this.shared?.key !== key) this.shared = { key, cache: new ReadCache(this.s, { items: this.items, stamp }) };
    return this.shared.cache;
  }

  /**
   * Valeur gardée sous `key` tant que la base n'a pas changé, sinon calculée par `compute` puis gardée (PERF-N03). Une
   * écriture pendant le calcul (impossible dans le même fil, mais sans coût) empêche de garder. `copy` faux : la valeur
   * gardée est rendue telle quelle (entrées internes jamais modifiées par leurs lecteurs).
   */
  private keep<T>(key: string, compute: () => T, copy = true): T {
    const stamp = this.dbStamp();
    if (stamp !== this.keptStamp) {
      this.kept.clear();
      this.keptStamp = stamp;
    }
    const full = `${key}|${this.s.actor.id}`;
    if (this.kept.has(full)) {
      const v = this.kept.get(full) as T;
      return copy ? structuredClone(v) : v;
    }
    const value = compute();
    if (this.dbStamp() === stamp) {
      // Borne : quelques clés par état de la base suffisent (périodes, filtres, projets cherchés) ; au-delà, on repart de zéro.
      if (this.kept.size >= 32) this.kept.clear();
      this.kept.set(full, copy ? structuredClone(value) : value);
    }
    return value;
  }

  /** Éditions diffusées des points, retirées de l'avancement d'un projet ; la même règle pour la synthèse et les rapports. */
  progressExcluded(projectId: string, def: MethodDefinition, items: Item[]): ReadonlySet<string> | undefined {
    const ids = reportEditionsOf(this.s)?.editionIdsOf(projectId) ?? [];
    return ids.length > 0 ? editionsOutOfProgress(def, items, ids) : undefined;
  }

  /** Lecture dérivée d'un autre fichier du module (rapports, D-577), gardée comme les autres et jamais modifiée par ses lecteurs. */
  remember<T>(key: string, compute: () => T): T {
    return this.keep(key, compute, false);
  }

  private selected(cache: ReadCache, includeClosed: boolean): ProjectSummary[] {
    return cache.projects.filter((p) => includeClosed || ACTIVE.includes(p.status)).sort((a, b) => NAME_ORDER.compare(a.name, b.name));
  }

  /**
   * Projets donnés avec leurs objets vivants.
   */
  private seenProjects(cache: ReadCache, projects: readonly ProjectSummary[]): { project: ProjectSummary; items: Item[] }[] {
    cache.preloadItems(projects.map((p) => p.id));
    return projects.map((project) => ({ project, items: cache.liveItems(project.id) }));
  }

  /**
   * Liens de dépendance possédés par les projets donnés (chaque lien appartient au projet de son objet aval) :
   * même lecture que `links.list` projet par projet, regroupée en une requête par lot et ordre conservé (EC-19).
   * Les extrémités de remplacement (`link_ends`, objet cible absent — même condition que `ReadCache.linkEnd`) sont
   * jointes dans la même passe.
   */
  private ownedLinks(projectIds: readonly string[]): Link[] {
    const byProject = new Map<string, LinkRow[]>();
    const rows: LinkRow[] = [];
    for (const ids of chunksOf(projectIds)) {
      for (const r of this.s.db.all<LinkRow>(`SELECT * FROM links WHERE project_id IN (${marks(ids.length)}) AND kind = ? ORDER BY created_at, id`, ...ids, DEPENDENCY_KIND)) {
        const list = byProject.get(r.project_id) ?? [];
        list.push(r);
        byProject.set(r.project_id, list);
        rows.push(r);
      }
    }
    const ends = new Map<string, LinkEnd>();
    for (const chunk of chunksOf(rows)) {
      for (const e of this.s.db.all<LinkEndRow & { link_id: string }>(
        `SELECT e.link_id, e.item_id, e.project_id, e.ref, e.title, e.state_label, e.category, e.deleted, e.computed_at
         FROM link_ends e
         JOIN links l ON l.id = e.link_id
         LEFT JOIN items i ON i.id = l.to_id
         WHERE i.id IS NULL AND e.link_id IN (${marks(chunk.length)})`,
        ...chunk.map((r) => r.id),
      )) {
        ends.set(e.link_id, toLinkEnd(e));
      }
    }
    return projectIds.flatMap((id) =>
      (byProject.get(id) ?? []).map((r) => {
        const link = toLink(r);
        const end = ends.get(link.id);
        return end ? { ...link, toEnd: end } : link;
      }),
    );
  }

  /**
   * Vue des phases suffisante aux indicateurs de ligne (EC-19) : lignes `project_phases` lues en une requête par
   * lot, complétées en mémoire par `planPhaseRows` (SM-07) si elles dérivent de la méthode ; rien n'est écrit.
   */
  private phaseViews(projects: readonly ProjectSummary[], cache: ReadCache): Map<string, PortfolioPhasesView | null> {
    const out = new Map<string, PortfolioPhasesView | null>();
    const phased = projects.filter((p) => cache.def(p).phases.length > 0);
    const rowsByProject = new Map<string, ProjectPhaseRow[]>();
    for (const ids of chunksOf(phased.map((p) => p.id))) {
      for (const r of this.s.db.all<ProjectPhaseRow>(`SELECT * FROM project_phases WHERE project_id IN (${marks(ids.length)})`, ...ids)) {
        const list = rowsByProject.get(r.project_id) ?? [];
        list.push(r);
        rowsByProject.set(r.project_id, list);
      }
    }
    for (const p of projects) {
      const def = cache.def(p);
      if (def.phases.length === 0) {
        out.set(p.id, null);
        continue;
      }
      // Mêmes lignes que celles du noyau (fonction pure partagée, ARB-R-22) : une lecture n'écrit rien, même si les lignes
      // dérivent de la méthode (manquantes ou positions décalées).
      const plan = planPhaseRows(p.id, def.phases.map((ph) => ph.key), rowsByProject.get(p.id) ?? [], p.createdAt);
      const byKey = new Map(plan.rows.map((r) => [r.phase_key, r]));
      const currentKey = plan.currentPhase ?? p.currentPhase;
      const current = def.phases.find((ph) => ph.key === currentKey) ?? null;
      out.set(p.id, {
        phases: def.phases.map((ph) => ({ key: ph.key, label: ph.label, plannedEnd: byKey.get(ph.key)?.planned_end ?? null })),
        current: current?.key ?? null,
        milestoneLabel: current ? phaseMilestoneLabel(current.label, current.exit?.label) : null,
      });
    }
    return out;
  }

  /**
   * Résumé de la dernière activité d'un projet : le texte stocké de l'événement (`data.summary`) s'il en a un, sinon le libellé de l'action et
   * l'objet cité (référence, titre). V1 sans équipe (D-313) : la seule personne du poste lit tout, aucun objet n'est tu (chantier SEC retiré,
   * D-428). Lien : extrémités résolues à la lecture (lot L5-4), objet réel d'abord (D4), sinon la charge D8 servie par le lien (référence et
   * titre seuls, marqués) ; extrémité introuvable : repli « <action> d'un lien ».
   */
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
      const d = (ev.data ?? {}) as { fromId?: unknown; toId?: unknown; kind?: unknown };
      const text = (id: unknown): { label: string; charge: boolean } | null => {
        if (typeof id !== 'string') return null;
        const found = cache.item(id);
        if (found) return { label: `${found.item.ref} « ${found.item.title} »`, charge: false };
        const end = cache.linkEnd(ev.entityId, id);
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
    const keyOf = () => `${this.dbStamp()}|${today}|${includeClosed}|${this.s.actor.id}`;
    const key = keyOf();
    if (this.overviewCache?.key === key) return structuredClone(this.overviewCache.value);
    const value = this.computeOverview(today, includeClosed);
    // Marque relue après le calcul : une écriture pendant le calcul (impossible dans le même fil, mais sans coût) invalide.
    if (keyOf() === key) this.overviewCache = { key, value: structuredClone(value) };
    return value;
  }

  /** Synthèse d'un seul projet, clôturé ou non (graphiques de son tableau de bord, D-699) : les autres projets ne sont pas lus. */
  projectOverview(projectId: string, today: string): PortfolioOverview {
    return this.keep(`project-overview|${projectId}|${today}`, () => this.computeOverview(today, true, projectId), false);
  }

  /**
   * Synthèse calculée sur les projets retenus par le filtre et tous leurs objets vivants — compteurs, avancement, risques, budget,
   * prochain jalon porté par un objet, conflits de dépendance ; totaux = règle du module appliquée aux lignes rendues. V1 sans équipe
   * (D-313) : la seule personne du poste lit tout (la règle « projet vu » du chantier SEC est retirée, D-428).
   */
  private computeOverview(today: string, includeClosed: boolean, only?: string): PortfolioOverview {
    const cache = this.readCache();
    const candidates = this.selected(cache, includeClosed).filter((p) => only === undefined || p.id === only);
    // Chargement groupé avant tout calcul : mêmes lignes que les lectures projet par projet (EC-19).
    const seen = this.seenProjects(cache, candidates);
    const ids = seen.map((x) => x.project.id);
    const links = this.ownedLinks(ids);
    const ends = links.flatMap((l) => [l.fromId, l.toId]);
    cache.ensureItems(ends);
    const edges = buildEdges(links, this.edgeContext(cache, today), today);
    const conflictsByProject = new Map<string, number>();
    for (const e of edges) {
      if (!e.conflicts.length) continue;
      conflictsByProject.set(e.downstream.projectId, (conflictsByProject.get(e.downstream.projectId) ?? 0) + 1);
    }

    const projects = seen.map((x) => x.project);
    const phases = this.phaseViews(projects, cache);
    const lastEvents = cache.lastEvents(ids);
    // MANDAT-AUTONOMIE, tranche l3-5c (D-291 Q26) : éditions diffusées des points hors de la méthode retirées de l'avancement, règle unique
    // du tableau de bord. Port des points absent : rien n'est retiré, et une phrase de `rules` le dit (tranche suites-libelles, relance 1,
    // R5 ; aucun champ de contrat) ; l'écran la montre sous les synthèses.
    const editions = reportEditionsOf(this.s);
    const editionNotes = (): string[] => {
      if (seen.length === 0 || editions) return [];
      return ['Les éditions diffusées des points ne sont pas lues sur ce poste (module des points absent) : si un point a été diffusé, son édition est comptée dans l’« Avancement global » et dans l’avancement du projet.'];
    };
    const classes = classificationMap(this.s);
    const rows = seen.map(({ project: p, items }) => {
      const def = cache.def(p);
      const lastEvent = lastEvents.get(p.id) ?? null;
      return computeProjectRow(
        {
          project: p,
          methodName: p.methodName,
          def,
          items,
          phases: phases.get(p.id) ?? null,
          lastEvent,
          lastEventSummary: lastEvent ? this.describeEvent(lastEvent, cache) : undefined,
          dependencyConflicts: conflictsByProject.get(p.id) ?? 0,
          classification: classes.get(p.id),
          progressExcluded: this.progressExcluded(p.id, def, items),
        },
        today,
      );
    });
    const excluded = cache.projects.filter((p) => !candidates.includes(p));
    return {
      today,
      includeClosed,
      rows,
      totals: computeTotals(rows),
      excluded: { count: excluded.length, statuses: [...new Set(excluded.map((p) => p.status))] },
      rules: [...portfolioRules(includeClosed), ...editionNotes()],
      ...cache.uncounted(ids, ends),
    };
  }

  /**
   * Contexte des arêtes de dépendance (L1-A, MANDAT-AUTONOMIE) : objets du cache, et jours de travail de l'amont pour la règle du Gantt — ceux de la
   * personne en charge (rôle « responsable »), sinon de l'équipe, ou du projet porté pour un projet tenu par un prêt ; lus par le serveur
   * (`readCalendars`), jamais envoyés par l'écran, au jour `today`. Jours portés illisibles : `null` (dates non comparées, jamais un repli sur d'autres jours). Lus une fois par appel.
   */
  private edgeContext(cache: ReadCache, today: string): EdgeContext {
    let common: WorkcalCalendars | null | undefined;
    const byProject = new Map<string, WorkcalCalendars | null>();
    const resolved = new Map<string, WorkCalendar | null>();
    const calendarsOf = (projectId: string): WorkcalCalendars | null => {
      if (!byProject.has(projectId)) {
        let v: WorkcalCalendars | null;
        try {
          if (hasOwnDays(this.s.db, projectId)) v = readCalendars(this.s.db, { projectId });
          else v = common === undefined ? (common = readCalendars(this.s.db)) : common;
        } catch {
          v = null;
        }
        byProject.set(projectId, v);
      }
      return byProject.get(projectId)!;
    };
    return {
      item: (id) => cache.item(id),
      calendarOf: ({ item, def, project }) => {
        const name = assigneeOf(def, item);
        const key = `${project.id}\u0000${name ?? ''}`;
        if (!resolved.has(key)) {
          const calendars = calendarsOf(project.id);
          let cal: WorkCalendar | null = null;
          try {
            cal = calendars ? calendarFor(name, calendars, { asOf: today }).calendar : null;
          } catch {
            cal = null;
          }
          resolved.set(key, cal);
        }
        const days = resolved.get(key)!;
        // Arrêts de la tâche (D-1555) ; ceux d'un parent n'agissent plus.
        const parent = days !== null && item.pauses !== undefined && this.s.db.get('SELECT 1 FROM items WHERE parent_id = ? AND deleted_at IS NULL LIMIT 1', item.id) !== undefined;
        return days === null || parent ? days : withPauses(days, item.pauses);
      },
    };
  }

  dependencies(today: string, projectId: string | undefined, includeClosed: boolean): DependencyOverview {
    // PERF-N03 : NOT_FOUND d'un projet inconnu toujours levé, jamais gardé (le calcul lève avant de garder).
    return this.keep(`dependencies|${today}|${projectId ?? ''}|${includeClosed}`, () => this.computeDependencies(today, projectId, includeClosed));
  }

  private computeDependencies(today: string, projectId: string | undefined, includeClosed: boolean): DependencyOverview {
    const cache = this.readCache();
    let edges: DependencyEdge[];
    let ends: string[];
    if (projectId) {
      this.s.projects.get(projectId);
      const links = this.s.links.list({ projectId, kind: DEPENDENCY_KIND, includeIncoming: true });
      ends = links.flatMap((l) => [l.fromId, l.toId]);
      cache.ensureItems(ends);
      edges = buildEdges(links, this.edgeContext(cache, today), today);
    } else {
      const ids = this.selected(cache, includeClosed).map((p) => p.id);
      const links = this.ownedLinks(ids);
      ends = links.flatMap((l) => [l.fromId, l.toId]);
      cache.ensureItems(ends);
      edges = buildEdges(links, this.edgeContext(cache, today), today);
    }
    return {
      today,
      projectId: projectId ?? null,
      edges,
      conflictCount: edges.filter((e) => e.conflicts.length > 0).length,
      rules: [...DEPENDENCY_RULES, ...(projectId ? [] : [includeClosed ? 'Tous les projets sont retenus. Les conflits d’un projet clôturé ou archivé sont comptés ici, mais ne sont plus signalés ailleurs.' : 'Dépendances dont l’élément qui attend appartient à un projet actif.'])],
      ...cache.uncounted([], ends),
    };
  }

  targets(projectId: string, fromId: string | undefined, query: string | undefined, limit: number | undefined): DependencyTarget[] {
    const q = normalize(query?.trim() ?? '');
    const lim = limit ?? 50;
    const out: DependencyTarget[] = [];
    for (const c of this.targetCandidates(projectId)) {
      if (c.target.itemId === fromId) continue;
      if (q && !c.text.includes(q)) continue;
      out.push({ ...c.target });
      // Même troncature que `slice(0, lim)` : les `lim` premiers retenus, dans l'ordre de parcours (EC-19).
      if (out.length >= lim) return out;
    }
    return out;
  }

  /**
   * Candidats de la recherche de cibles, dans l'ordre de parcours (projet demandé d'abord, puis projets actifs lus par nom) :
   * cible rendue, texte cherché déjà replié, élément. Liste gardée tant
   * que la base n'a pas changé (PERF-N03) et construite au fil de la lecture : une recherche qui trouve vite ses cibles ne
   * prépare pas tout l'espace ; la suivante reprend où la précédente s'est arrêtée.
   */
  private *targetCandidates(projectId: string): Generator<TargetCandidate> {
    const list = this.keep(
      `targets|${projectId}`,
      (): LazyTargets => {
        const cache = this.readCache();
        if (!cache.project(projectId)) this.s.projects.get(projectId); // NOT_FOUND
        const projects = this.selected(cache, false).sort((a, b) => Number(b.id === projectId) - Number(a.id === projectId));
        cache.preloadItems(projects.map((p) => p.id));
        function* walk(): Generator<TargetCandidate> {
          for (const p of projects) {
            const lookup = cache.typeInfo(cache.def(p));
            for (const it of cache.liveItems(p.id)) {
              const slot = lookup.get(it.typeKey);
              const state = slot && it.state !== null ? slot.states.get(it.state) : undefined;
              const target: DependencyTarget = {
                itemId: it.id,
                ref: it.ref,
                title: it.title,
                typeLabel: slot?.type.label ?? it.typeKey,
                stateLabel: state?.label ?? null,
                projectId: p.id,
                projectName: p.name,
                ...withProjectCode(p),
              };
              yield { target, text: normalize(`${codedRef(target, target.ref)} ${target.title} ${target.projectName} ${target.typeLabel}`), item: it };
            }
          }
        }
        return { seen: [], rest: walk() };
      },
      false,
    );
    yield* list.seen;
    // Parcours interrompu par une erreur (méthode introuvable…) : le générateur est fini, la liste partielle ne sert plus.
    // Les appels suivants lèvent la même erreur, comme avant que la liste soit gardée (relecture PERF-N03).
    if (list.failed) throw list.failed.error;
    for (;;) {
      let next: IteratorResult<TargetCandidate>;
      try {
        next = list.rest.next();
      } catch (error) {
        list.failed = { error };
        throw error;
      }
      if (next.done) return;
      list.seen.push(next.value);
      yield next.value;
    }
  }

  /** Charge partagée : projets retenus par le filtre et tous leurs objets vivants (`seenProjects`). */
  workload(period: WorkloadPeriodKind, includeClosed: boolean, scenario?: WorkloadScenarioRequest, level?: { resource: string; unit: string }): SharedWorkload {
    // PERF-N03 : sans simulation, résultat gardé par période tant que la base et le jour du poste n'ont pas changé ; les
    // entrées (projets vus, éléments lus, affectations, restes, jours, personnes) sont communes aux périodes.
    if (!scenario && !level) {
      const day = toIsoDate(new Date(this.s.now()));
      return this.keep(`workload|${period}|${includeClosed}|${day}|${this.s.today()}`, () => {
        // Entrées communes aux périodes : `period` n'y est pas lu (il est passé à part au calcul).
        const base = this.keep(`workload-base|${includeClosed}|${day}|${this.s.today()}`, () => ({ ...this.workloadBase(period, includeClosed, false), period: undefined }), false);
        return computeSharedWorkload(base.projects, period, base.capacities, includeClosed, base.days, base.people, base.asOf);
      });
    }
    const base = this.workloadBase(period, includeClosed, true);
    const shared = computeSharedWorkload(base.projects, period, base.capacities, includeClosed, base.days, base.people, base.asOf);
    // Mandat D-288, tranche l4-2 (L4.9-b, c, d, f, EXT-C-b) : simulation en mémoire, sur les mêmes entrées (seuls projets vus, seuls éléments lus) ;
    // aucune écriture, aucun événement : la charge partagée actuelle est la réponse, la simulation s'y ajoute.
    return { ...shared, ...(scenario ? { scenario: simulateWorkloadScenario(base, scenario, shared) } : {}), ...(level ? { leveling: levelShared(base, level, shared) } : {}) };
  }

  /**
   * Entrées de la charge partagée (et de sa simulation, mandat D-288, tranche l4-2) : projets vus, éléments lus, affectations, restes, jours,
   * personnes, capacités et jour du poste. `withLinks` : liens de dépendance entre éléments lus (pour le report simulé), lus seulement pour une simulation.
   */
  private workloadBase(period: WorkloadPeriodKind, includeClosed: boolean, withLinks: boolean): WorkloadScenarioBase {
    const cache = this.readCache();
    const seen = this.seenProjects(cache, this.selected(cache, includeClosed));
    // CAL-l (D-183 (3), D-184 QL-5) : un projet que ce poste tient par un prêt compte sa charge avec les jours portés, comme son onglet « Charge » ; la capacité reste celle de l'espace.
    // BAO-5 étape 2 : affectations (clé du module `resources`) et restes à faire (clé du module `timesheets`, D15 de BAO-4) de chaque projet vu, comme
    // `finance.workload`.
    const assignmentsOf = this.s.service<ResourceAssignmentsSource>(RESOURCE_ASSIGNMENTS_SERVICE, () => NO_ASSIGNMENTS_SOURCE);
    const remainingOf = this.s.service<WorkloadRemainingSource>(TIMESHEETS_REMAINING_SERVICE, () => NO_REMAINING_SOURCE);
    const projects = seen.map(({ project, items }) => ({
      project: project as Project,
      def: cache.def(project),
      items,
      carried: this.carriedDays(project.id),
      ownDays: carriedStateOf(this.s.db, project.id) === null,
      assignments: assignmentsOf.forProject(project.id),
      remaining: remainingOf.forProject(project.id)?.byItem ?? null,
    }));
    // RES-PERS : la liste des personnes (lue par le serveur) regroupe les alias sous leur personne ; sans liste, rien ne change.
    const people = this.s.service<PeopleDirectorySource>(PEOPLE_DIRECTORY_SERVICE, () => NO_PEOPLE_SOURCE).directory();
    // Mandat D-288, tranche l4-2 : liens de dépendance dont les deux extrémités sont des éléments vivants des projets retenus.
    let links: WorkloadScenarioBase['links'] = [];
    if (withLinks) {
      const read = new Set(seen.flatMap((x) => x.items.map((i) => i.id)));
      links = this.ownedLinks(seen.map((x) => x.project.id))
        .filter((l) => read.has(l.fromId) && read.has(l.toId))
        .map((l) => ({ pred: l.toId, succ: l.fromId, ...(l.dependencyType ? { type: l.dependencyType } : {}), ...(l.lagDays ? { lag: l.lagDays } : {}) }));
    }
    // BAO-4 (relance 6, R5-D1 b) : jour **local** du poste, comme le départ du reste à faire de l'onglet « Charge » (règle du retard, D-264 q. 4).
    return { projects, period, capacities: this.capacities(), includeClosed, days: this.workDays(), people, asOf: toIsoDate(new Date(this.s.now())), links };
  }

  /** D-1052 : un projet `days` jours plus tard, comparé à l'état actuel sur les mêmes entrées. Lecture seule. */
  tryShift(today: string, projectId: string, days: number, includeClosed: boolean): ProjectShiftTrial {
    const cache = this.readCache();
    const base = this.workloadBase('week', includeClosed, false);
    const input = base.projects.find((p) => p.project.id === projectId);
    if (!input) throw new PosError('NOT_FOUND', 'Ce projet n’est pas dans la feuille de route.');
    const ctx = this.edgeContext(cache, today);
    const calendarOf = (item: Item) => ctx.calendarOf!({ item, def: input.def, project: input.project });
    const shifted = shiftProjectItems(input.def, input.items, days, today, calendarOf);
    const moved = new Map(shifted.items.map((i) => [i.id, i]));
    const links = this.ownedLinks(this.selected(cache, includeClosed).map((p) => p.id));
    cache.ensureItems(links.flatMap((l) => [l.fromId, l.toId]));
    const tried: EdgeContext = {
      ...ctx,
      item: (id) => {
        const found = ctx.item(id);
        const copy = moved.get(id);
        return found && copy ? { ...found, item: copy } : found;
      },
    };
    const load = (projects: WorkloadScenarioBase['projects']) => computeSharedWorkload(projects, 'week', base.capacities, includeClosed, base.days, base.people, base.asOf);
    const spanOf = (items: readonly Item[]) => computeRoadmapRow({ project: input.project, def: input.def, items, phases: null, dependencyConflicts: 0 }, today).span;
    return {
      projectId,
      days,
      before: spanOf(input.items),
      after: spanOf(shifted.items),
      moved: shifted.moved,
      held: shifted.held,
      past: shifted.past,
      unread: shifted.unread,
      ...brokenEdges(buildEdges(links, ctx, today), buildEdges(links, tried, today)),
      ...limitChange(input.def, input.items, shifted.items, calendarOf),
      ...loadChange(load(base.projects), load(base.projects.map((p) => (p === input ? { ...p, items: shifted.items } : p)))),
    };
  }

  /** Jours d'un projet tenu par un prêt (CAL-l) ou qui a les siens (D-1367) : `undefined` si les jours communs lui valent ; `null` s'ils sont illisibles (jours du calendrier, jamais ceux de l'espace). */
  private carriedDays(projectId: string) {
    try {
      if (!hasOwnDays(this.s.db, projectId)) return undefined;
      return { calendars: readCalendars(this.s.db, { projectId }), asOf: this.s.today() };
    } catch {
      return null;
    }
  }

  /** Jours de travail de la charge (CAL-g) : lus par le serveur (`workcal/read.ts`), jamais envoyés par l'écran ; illisibles : jours du calendrier (`null`). Lire n'écrit rien. */
  private workDays() {
    try {
      return { calendars: readCalendars(this.s.db), asOf: this.s.today() };
    } catch {
      return null;
    }
  }

  /** D-328 : la capacité de chaque personne, celle de sa fiche (module `resources`, par sa clé) ; la même que l'onglet « Charge » des projets. */
  capacities(): SharedCapacity[] {
    return this.s
      .service<ResourceCapacitiesSource>(RESOURCE_CAPACITIES_SERVICE, () => NO_CAPACITIES_SOURCE)
      .list()
      .map((c) => ({ resource: c.name, unit: c.unit, period: c.period, capacity: c.capacity, updatedAt: c.updatedAt, updatedBy: c.updatedBy }));
  }

  /**
   * Chantier BAO-17 (D-259, passage borné) : ce que lisent la feuille de route et les priorités (`roadmap.ts`,
   * `priorities.ts`), avec les mêmes projets que la synthèse (`selected`, `seenProjects`) : projets, éléments vivants, définition de la méthode et vue des étapes
   * (`phaseViews`). Rien n'est écrit ni recompté (conflits de dépendance : lus dans `overview`).
   */
  seenForPlanning(includeClosed: boolean, only?: string): { project: ProjectSummary; def: MethodDefinition; items: Item[]; phases: PortfolioPhasesView | null }[] {
    const cache = this.readCache();
    const seen = this.seenProjects(cache, this.selected(cache, includeClosed).filter((p) => only === undefined || p.id === only));
    const phases = this.phaseViews(seen.map((x) => x.project), cache);
    return seen.map(({ project, items }) => ({ project, def: cache.def(project), items, phases: phases.get(project.id) ?? null }));
  }
}
