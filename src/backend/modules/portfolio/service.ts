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
  WorkloadScenarioRequest,
} from '../../../core/contracts/api/portfolio';
import type { FieldValues, HistoryEvent, Item, Link, LinkEnd, Project, ProjectStatus, ProjectSummary, Provenance } from '../../../core/contracts/entities';
import type { ObjectTypeDef, StateCategory, WorkflowStateDef } from '../../../core/contracts/method';
import type { MethodDefinition } from '../../../core/contracts/method';
import type { PhaseStatus } from '../../../core/contracts/entities';
import { formatAmount } from '../../../core/finance/format';
import { toIsoDate } from '../../../core/domain/dates';
import { newId } from '../../../core/domain/ids';
import { assigneeOf } from '../../../core/reminders/work';
import { calendarFor, sameName, type WorkcalCalendars } from '../../../core/domain/workcal-resolve';
import type { WorkCalendar } from '../../../core/domain/workdays';
import { planPhaseRows } from '../../../core/domain/phase-rows';
import { phaseMilestoneLabel } from '../../../core/domain/phases';
import { foldText } from '../../../core/domain/text';
import { noteUnrecordedWrite } from '../../../core/sync';
import { toEvent } from '../core/history';
// GANTT-LIENS (relance 1) : même lecture des liens que `links.list`, type et décalage compris (CH-12 : plus de copie locale).
import { toLink, type LinkRow } from '../core/links';
import { parseJson } from '../../util/json';
import { buildEdges, type EdgeContext, computeProjectRow, computeSharedWorkload, computeTotals, DEPENDENCY_KIND, DEPENDENCY_RULES, portfolioRules, REPLACEMENT_END_LABEL, type PortfolioPhasesView } from '../../../core/portfolio';
import { historyLastKeptOf } from '../../../core/access/history-last-kept';
import { reportEditionsOf } from '../../../core/reports/edition-port';
import { editionsOutOfProgress } from '../../../core/reports/edition-progress';
import { NO_PEOPLE_SOURCE, PEOPLE_DIRECTORY_SERVICE, type PeopleDirectorySource } from '../../../core/people';
import { NO_ASSIGNMENTS_SOURCE, RESOURCE_ASSIGNMENTS_SERVICE, type ResourceAssignmentsSource } from '../../../core/resources';
import { NO_REMAINING_SOURCE, TIMESHEETS_REMAINING_SERVICE, type WorkloadRemainingSource } from '../../../core/timesheets';
import { simulateWorkloadScenario, type WorkloadScenarioBase } from '../../../core/portfolio/workload-scenario';
import type { WorkspaceSession } from '../../workspace/session';
import { PORTFOLIO_READ, readDecider, type GuestPort, type ReadDecider } from './reads';
import { carriedStateOf, readCalendars } from '../workcal/read';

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

/** Repli quand le résumé d'un événement n'est pas montré et que l'action n'a pas de libellé. */
const NEUTRAL_ACTIVITY = 'Activité';

const ACTION_LABELS: Record<string, string> = {
  created: 'Création',
  updated: 'Modification',
  transitioned: 'Changement de statut',
  reordered: 'Changement de place',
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

/** Phase d'un projet vu sans « Lire un projet » (tranche SEC-2a) : retirée, comme du résumé projeté de la liste des projets. */
const PHASE_NOT_READ = 'Étape réservée aux lecteurs du projet.';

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
});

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

/** Cache de lecture d'un appel : projets, définitions et objets chargés une seule fois. */
class ReadCache {
  private readonly defs = new Map<string, MethodDefinition>();
  private readonly itemsByProject = new Map<string, Item[]>();
  private readonly itemById = new Map<string, Item | null>();
  private readonly endByLink = new Map<string, LinkEnd | null>();
  /** Type et états par clé, par définition (EC-19 : accès direct en place des `find` répétés). */
  private readonly typeLookups = new Map<MethodDefinition, Map<string, { type: ObjectTypeDef; states: Map<string, WorkflowStateDef> }>>();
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
    for (const ids of chunksOf(missing)) {
      for (const id of ids) this.itemsByProject.set(id, []);
      const rows = this.s.db.all<ItemRow>(`SELECT * FROM items WHERE project_id IN (${marks(ids.length)}) ORDER BY project_id, type_key, seq`, ...ids);
      for (const r of rows) {
        const item = toCachedItem(r);
        this.itemsByProject.get(r.project_id)!.push(item);
        this.itemById.set(item.id, item);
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
      for (const r of rows) {
        const item = toCachedItem(r);
        this.itemById.set(item.id, item);
      }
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
      const rows = this.s.db.all<Parameters<typeof toEvent>[0]>(
        `SELECT e.* FROM events e
         JOIN (SELECT project_id, MAX(seq) AS mx FROM events WHERE project_id IN (${marks(ids.length)}) GROUP BY project_id) t
           ON e.project_id = t.project_id AND e.seq = t.mx`,
        ...ids,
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
   * `guests` : port des invitations du poste (`meetingGuests`, fourni par `index.ts` depuis `ctx.app.modules`) ;
   * omis, inconnu — refus prudent dans la règle « projet vu » (`reads.narrow`).
   */
  constructor(
    private readonly s: WorkspaceSession,
    private readonly guests?: GuestPort,
  ) {}

  /** Décideur de lecture à blanc de l'appel (mémoire de l'appel seulement). */
  private decider(): ReadDecider {
    return readDecider(this.s, PORTFOLIO_READ, this.guests);
  }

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

  /**
   * Objets vivants que le compte de l'appel lit dans ce projet, s'il **voit** le projet ; `null` sinon (chantier SEC,
   * tranche SEC-2a ; REV-PI-2 : « le portefeuille suit la grille, totaux cohérents avec ce que le compte voit » — avant
   * la grille, les décisions d'aujourd'hui font foi). Décisions à blanc (`reads`, sans trace au Journal), mémorisées le
   * temps de l'appel ; décision qui échoue : objet non lu.
   *
   * **Projet vu ⊆ `projects.list`** (reprise AC-1 ; la règle de `projects.list` est `filterResult` et `listsProject`
   * du module `access`, sans port de lecture — D-SEC-4 —, d'où une règle plus étroite, jamais plus large) : liste des
   * projets accordée (`reads.lists`), puis
   * - « Lire un projet » accordé (même décision que le filtre de la liste : projet listé en entier) ;
   * - ou, sans la fiche et sans lecture sans condition de tous les objets du projet (`allItems` refusé) : un type lu
   *   sans condition (`allOfType` : seule une permission sans règle de portée « type » l'accorde alors — lecture de
   *   portée type dans ce projet, et chaque objet vivant du type lu par la décision ordinaire), ou un objet lu dont la
   *   lecture ordinaire de portée « type » ou « objet », hors invitation, est prouvée (`reads.narrow`).
   * Une lecture tenue d'une invitation, `items.list` seule sur un objet, une lecture de portée espace ou projet (avec ou
   * sans règle) ne rendent donc jamais un projet visible. Écarts connus, toujours « moins vu » : lecture étroite d'une
   * autre capacité qu'`items.get` (`risks.register` sur un type, `items.list` sur un objet) qui accompagne une lecture
   * ordinaire de portée espace ou projet ; lecture étroite par `items.get` (portée « objet », ou « type » avec ou sans
   * règle) d'un objet aussi lu par une permission à règle **remplie** de portée espace ou projet (profil « @moi sur
   * l'espace » plus un objet partagé : la branche « type » de `narrow` voit le projet accordé avec les mêmes valeurs et
   * rend faux, la branche « objet » n'est pas tentée — formes X4, X5, X16 de la seconde relecture) ; objet lu à la fois
   * par invitation et par une permission « objet » ; lecture de tous les objets du projet sans « Lire un projet » ;
   * projet détenu en copie partielle. Un port de lecture d'`access` (D-SEC-4) rendrait la règle exacte. Essais :
   * `tests/integration/sec2a-portefeuille-totaux.test.ts` (« ÉQUIVALENCE », « MATRICE »).
   *
   * Coût (AC-2) : une décision par projet (fiche, tous les objets), puis par (projet, type) (`allOfType`), et par objet
   * seulement pour un type qui n'est pas lu en entier ; la preuve `narrow` n'est cherchée que sur un objet lu, et plus
   * dès que le projet est vu. Mode individuel, lecteur de tout le projet (fiche et objets sans condition) : tous les
   * objets, sans décision une à une (même tableau qu'avant). `probe` : seule l'appartenance compte (projets écartés par
   * le filtre) — rendu dès que le projet est vu, objets non chargés si la fiche suffit.
   */
  private seenItems(cache: ReadCache, p: ProjectSummary, reads: ReadDecider, probe = false): { items: Item[]; whole: boolean } | null {
    if (!reads.lists()) return null;
    const card = reads.project(p.id);
    // Tous les objets lus sans condition : vu avec sa fiche ; sans elle, aucune lecture étroite ne se prouve (moins vu).
    if (reads.allItems(p.id)) return card ? { items: probe ? [] : cache.liveItems(p.id), whole: true } : null;
    if (probe && card) return { items: [], whole: false };
    let seen = card;
    const items: Item[] = [];
    for (const i of cache.liveItems(p.id)) {
      if (reads.allOfType(p.id, i.typeKey)) seen = true;
      else if (!reads.reads(i)) continue;
      else if (!seen) seen = reads.narrow(i);
      items.push(i);
      if (probe && seen) break;
    }
    return seen ? { items, whole: false } : null;
  }

  /**
   * Projets vus parmi ceux donnés (`seenItems`) : objets lus de chacun, lecture de la fiche (`card`), lecture de tout le
   * projet (`whole` : fiche et objets sans condition).
   */
  private seenProjects(cache: ReadCache, projects: readonly ProjectSummary[], reads: ReadDecider): { project: ProjectSummary; card: boolean; whole: boolean; items: Item[] }[] {
    if (!reads.lists()) return [];
    cache.preloadItems(projects.map((p) => p.id));
    return projects.flatMap((project) => {
      const seen = this.seenItems(cache, project, reads);
      return seen ? [{ project, card: reads.project(project.id), ...seen }] : [];
    });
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
   * Résumé de la dernière activité d'un projet. Chantier SEC (correctif E) : un objet n'est cité (référence, titre) que si
   * le compte de l'appel le lit (`reads`, décision `items.get` à blanc) — un lien vers l'objet d'un autre projet illisible,
   * ou l'événement d'un objet caché lu par un lecteur de l'historique du projet, le nommaient. Objet illisible : même repli
   * qu'un objet introuvable. La charge D8 d'une extrémité de remplacement suit la même règle (ci-dessous). Le
   * texte stocké de l'événement (`data.summary`) cite des noms saisis (pièce, étiquette, colonne, titre) : il n'est rendu
   * que si le compte lit **l'objet** de l'événement — la carte (`entityId` désigne un objet : lecture de cet objet), sinon
   * le projet entier (`whole`) ; repli sur le libellé neutre de l'action (CORR-AUDIT-47, point 1 ; tous les genres à résumé).
   */
  private describeEvent(ev: HistoryEvent, cache: ReadCache, reads: ReadDecider, whole: boolean): string {
    const summary = (ev.data as { summary?: unknown } | null)?.summary;
    if (typeof summary === 'string' && summary.trim()) {
      const card = cache.item(ev.entityId);
      if (card ? reads.row(card.item) : whole) return summary;
      return ACTION_LABELS[ev.action] ?? NEUTRAL_ACTIVITY;
    }
    const action = ACTION_LABELS[ev.action] ?? ev.action;
    if (ev.entityKind === 'item') {
      const found = cache.item(ev.entityId);
      if (found && reads.row(found.item)) return `${action} : ${found.item.ref} « ${found.item.title} »`;
    }
    if (ev.entityKind === 'project') return `${action} du projet`;
    if (ev.entityKind === 'link') {
      // Extrémités résolues à la lecture (lot L5-4) : objet réel d'abord (D4), sinon la charge D8 servie par le
      // lien — référence et titre seuls, marqués ; jamais de nom ni de statut de projet cible (rien au-delà de la charge).
      // Extrémité que le compte ne lit pas : non citée, repli « <action> d'un lien » (comme une extrémité introuvable).
      // Charge D8 (objet absent du poste, extrémité de remplacement) : règle stricte de la conception du chantier SEC —
      // citée seulement à qui lit l'objet lui-même (`reads.item` : lecteur de tout l'espace, ou détenteur de la copie de
      // cet objet), qui lit déjà l'objet. À tout autre compte, lecteur du projet du lien ou de son historique
      // compris, elle n'est jamais citée : repli neutre. L'extension au résumé de la règle des dépendances vers un projet
      // non lu (Q-13, registre R-48) n'est pas une décision du propriétaire ; `portfolio.dependencies`, qui sert la charge
      // au lecteur du projet dépendant, n'est pas concerné. Charge lue sur le lien de l'événement seul
      // (`ReadCache.linkEnd`) : jamais celle d'un autre lien vers le même objet ; lien retiré : repli neutre.
      const d = (ev.data ?? {}) as { fromId?: unknown; toId?: unknown; kind?: unknown };
      const text = (id: unknown): { label: string; charge: boolean } | null => {
        if (typeof id !== 'string') return null;
        const found = cache.item(id);
        if (found) return reads.row(found.item) ? { label: `${found.item.ref} « ${found.item.title} »`, charge: false } : null;
        const end = cache.linkEnd(ev.entityId, id);
        return end && reads.item(id) ? { label: `${end.ref} « ${end.title} »`, charge: true } : null;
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
   * Chantier SEC (correctif E) : la synthèse dépend du compte de l'appel (résumés de la dernière activité) ; le compte fait
   * partie de la clé — sans lui, la synthèse d'un compte serait servie à un autre sur le même poste.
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

  /**
   * Chantier SEC, tranche SEC-2a : la synthèse est calculée sur les seuls projets que le compte voit et, dans chacun, sur
   * les seuls objets qu'il lit (`seenProjects`) — compteurs, avancement, risques, budget, prochain jalon porté par un
   * objet ; conflits de dépendance comptés si l'objet aval est lu ; projets écartés par le filtre comptés parmi les
   * projets vus ; totaux = règle du module appliquée aux lignes rendues. Le filtre d'accès, appliqué ensuite, ne trouve
   * plus de désignation d'objet illisible à retirer. Projet vu sans « Lire un projet » : ligne alignée sur le résumé
   * projeté de `projects.list` (`partialSummary` du module `access`) — ni code, ni fiche (enveloppe budgétaire), ni phase
   * (« non applicable », raison dite), ni dernière activité. Mode individuel, lecteur de tout : inchangé.
   */
  private computeOverview(today: string, includeClosed: boolean): PortfolioOverview {
    const cache = new ReadCache(this.s);
    const reads = this.decider();
    const candidates = this.selected(cache, includeClosed);
    // Chargement groupé avant tout calcul : mêmes lignes que les lectures projet par projet (EC-19).
    const seen = this.seenProjects(cache, candidates, reads);
    const ids = seen.map((x) => x.project.id);
    const whole = new Set(seen.filter((x) => x.whole).map((x) => x.project.id));
    const links = this.ownedLinks(ids);
    cache.ensureItems(links.flatMap((l) => [l.fromId, l.toId]));
    const edges = buildEdges(links, this.edgeContext(cache, today), today);
    const conflictsByProject = new Map<string, number>();
    for (const e of edges) {
      if (!e.conflicts.length) continue;
      // Objet aval (porteur du lien) lu : lecteur de tout le projet, sinon décision sur l'objet (supprimé compris).
      if (!whole.has(e.downstream.projectId) && !reads.item(e.downstream.itemId)) continue;
      conflictsByProject.set(e.downstream.projectId, (conflictsByProject.get(e.downstream.projectId) ?? 0) + 1);
    }

    const cards = seen.filter((x) => x.card).map((x) => x.project);
    const phases = this.phaseViews(cards, cache);
    // COORD-FUITES-D268, relance 3, B1 : en équipe, le dernier événement que le filtre de l'historique garde au compte de l'appel
    // (port d'`access` : même règle que `history.list`, une seule implémentation) — jamais le dernier événement brut du projet, qui
    // peut être celui d'un module non lu ou la trace d'un refus. Hors équipe (`null`) ou sans module `access` : lecture par lot.
    const cardIds = cards.map((p) => p.id);
    const lastEvents = historyLastKeptOf(this.s)?.lastOf(this.s.actor.id, cardIds) ?? cache.lastEvents(cardIds);
    // MANDAT-AUTONOMIE, tranche l3-5c (D-291 Q26) : éditions diffusées des points hors de la méthode retirées de l'avancement, parmi les
    // seuls éléments que le compte lit (`items`), règle unique du tableau de bord. Port des points absent : rien n'est retiré. Relecture
    // (constat 1) : comme le tableau de bord (`CockpitView`, export BAO-16), seulement si le compte lit les points du projet (`report.list`,
    // décision à blanc, sans trace ; une décision qui échoue : non) — sinon rien n'est retiré, et le compte n'apprend rien des points.
    // Tranche suites-libelles, relance 1 (R5) : quand les éditions ne sont pas lues (port absent, droit refusé, décision qui échoue),
    // rien n'est retiré et une phrase de `rules` le dit (aucun champ de contrat) ; l'écran la montre sous les synthèses.
    const editions = reportEditionsOf(this.s);
    const notRead: string[] = [];
    const notChecked: string[] = [];
    const readsReports = (p: { id: string; name: string }): boolean => {
      try {
        const actor = this.s.actor;
        const operation = { kind: PORTFOLIO_READ, operationId: this.s.callInfo().operationId ?? newId(), accountId: actor.id, accountName: actor.name };
        const allowed = this.s.checkServiceWrite({ operation, action: 'update', method: 'report.list', target: { projectId: p.id } }).allowed;
        if (!allowed) notRead.push(p.name);
        return allowed;
      } catch {
        notChecked.push(p.name);
        return false;
      }
    };
    const names = (list: string[]) => (list.length <= 5 ? list.join(', ') : `${list.slice(0, 5).join(', ')} et ${list.length - 5 === 1 ? '1 autre projet' : `${list.length - 5} autres projets`}`);
    const counted = (list: string[]) => `si un point y a été diffusé, son édition est comptée dans l’« Avancement global » et dans l’avancement ${list.length === 1 ? 'de ce projet' : 'de ces projets'}.`;
    const editionNotes = (): string[] => {
      if (seen.length === 0) return [];
      if (!editions) return ['Les éditions diffusées des points ne sont pas lues sur ce poste (module des points absent) : si un point a été diffusé, son édition est comptée dans l’« Avancement global » et dans l’avancement du projet.'];
      return [
        ...(notRead.length ? [`Les éditions diffusées des points ne sont pas lues pour ${names(notRead)} : ${counted(notRead)}`] : []),
        ...(notChecked.length ? [`Les éditions diffusées des points n’ont pas pu être vérifiées pour ${names(notChecked)} : ${counted(notChecked)}`] : []),
      ];
    };
    const rows = seen.map(({ project: p, card, items }) => {
      const def = cache.def(p);
      const editionIds = editions && readsReports(p) ? editions.editionIdsOf(p.id) : [];
      const lastEvent = card ? (lastEvents.get(p.id) ?? null) : null;
      const row = computeProjectRow(
        {
          // Fiche non lue : champs retirés comme dans le résumé projeté de la liste des projets.
          project: card ? p : { ...p, code: null, description: '', fields: {}, currentPhase: null },
          methodName: p.methodName,
          def,
          items,
          phases: card ? (phases.get(p.id) ?? null) : null,
          lastEvent,
          lastEventSummary: lastEvent ? this.describeEvent(lastEvent, cache, reads, whole.has(p.id)) : undefined,
          dependencyConflicts: conflictsByProject.get(p.id) ?? 0,
          progressExcluded: editionIds.length > 0 ? editionsOutOfProgress(def, items, editionIds) : undefined,
        },
        today,
      );
      return card || def.phases.length === 0 ? row : { ...row, phase: { applicable: false as const, reason: PHASE_NOT_READ } };
    });
    // Projets écartés par le filtre : seulement ceux que le compte voit (même règle ; appartenance seule, `probe`).
    const excluded = cache.projects.filter((p) => !candidates.includes(p) && this.seenItems(cache, p, reads, true) !== null);
    return {
      today,
      includeClosed,
      rows,
      totals: computeTotals(rows),
      excluded: { count: excluded.length, statuses: [...new Set(excluded.map((p) => p.status))] },
      rules: [...portfolioRules(includeClosed), ...editionNotes()],
    };
  }

  /**
   * Contexte des arêtes de dépendance (L1-A, MANDAT-AUTONOMIE) : objets du cache, et jours de travail de l'amont pour la règle du Gantt — ceux de la
   * personne en charge (rôle « responsable »), sinon de l'équipe, ou du projet porté pour un projet tenu par un prêt ; lus par le serveur
   * (`readCalendars`), jamais envoyés par l'écran, au jour `today`. Même repli que le Gantt (`gantt-row-days.ts`) : les jours d'une personne ne servent
   * qu'à qui les lit (`workcal.people`, décision à blanc sans trace, ou la personne elle-même), sinon ceux de l'équipe ; jours portés illisibles :
   * `null` (dates non comparées, jamais un repli sur d'autres jours). Lus une fois par appel.
   */
  private edgeContext(cache: ReadCache, today: string): EdgeContext {
    let common: WorkcalCalendars | null | undefined;
    const byProject = new Map<string, WorkcalCalendars | null>();
    const resolved = new Map<string, WorkCalendar | null>();
    let readsPeople: boolean | undefined;
    const calendarsOf = (projectId: string): WorkcalCalendars | null => {
      if (!byProject.has(projectId)) {
        let v: WorkcalCalendars | null;
        try {
          const carried = carriedStateOf(this.s.db, projectId);
          if (carried === 'unreadable') v = null;
          else if (carried === 'carried') v = readCalendars(this.s.db, { projectId });
          else v = common === undefined ? (common = readCalendars(this.s.db)) : common;
        } catch {
          v = null;
        }
        byProject.set(projectId, v);
      }
      return byProject.get(projectId)!;
    };
    const mayReadPeople = (): boolean => {
      if (readsPeople === undefined) {
        try {
          const actor = this.s.actor;
          const operation = { kind: PORTFOLIO_READ, operationId: this.s.callInfo().operationId ?? newId(), accountId: actor.id, accountName: actor.name };
          readsPeople = this.s.checkServiceWrite({ operation, action: 'update', method: 'workcal.people', target: { projectId: null } }).allowed;
        } catch {
          readsPeople = false;
        }
      }
      return readsPeople;
    };
    return {
      item: (id) => cache.item(id),
      calendarOf: ({ item, def, project }) => {
        const who = assigneeOf(def, item);
        const name = who !== null && (sameName(who, this.s.actor.name) || mayReadPeople()) ? who : null;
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
        return resolved.get(key)!;
      },
    };
  }

  dependencies(today: string, projectId: string | undefined, includeClosed: boolean): DependencyOverview {
    const cache = new ReadCache(this.s);
    let edges: DependencyEdge[];
    if (projectId) {
      this.s.projects.get(projectId);
      const links = this.s.links.list({ projectId, kind: DEPENDENCY_KIND, includeIncoming: true });
      cache.preloadItems([projectId]);
      cache.ensureItems(links.flatMap((l) => [l.fromId, l.toId]));
      edges = buildEdges(links, this.edgeContext(cache, today), today);
    } else {
      const ids = this.selected(cache, includeClosed).map((p) => p.id);
      const links = this.ownedLinks(ids);
      cache.ensureItems(links.flatMap((l) => [l.fromId, l.toId]));
      edges = buildEdges(links, this.edgeContext(cache, today), today);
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
    const lim = limit ?? 50;
    // Chantier SEC (correctif D) : la décision de lecture du compte précède la limite. Le filtre d'accès (gardé) ne
    // s'appliquait qu'après la coupe : un compte partiel recevait moins de cibles lisibles qu'il n'en existe et, en
    // faisant varier `limit` ou `query`, apprenait combien d'objets illisibles précèdent le premier qu'il lit, et si un
    // objet (ou un projet) illisible porte un texte donné. La réponse ne dépend plus que des objets lus : les `lim`
    // premières cibles lisibles, dans l'ordre d'avant. Mode individuel et lecteur de tout : projet et objets accordés
    // d'un bloc, aucune décision par objet, réponse identique.
    const reads = this.decider();
    const out: DependencyTarget[] = [];
    // Projets que le compte ne lit pas (« Lire un projet », règle du filtre d'accès) : écartés d'un bloc, avant tout chargement.
    const projects = this.selected(cache, false)
      .filter((p) => reads.project(p.id))
      .sort((a, b) => Number(b.id === projectId) - Number(a.id === projectId));
    cache.preloadItems(projects.map((p) => p.id));
    for (const p of projects) {
      const lookup = cache.typeInfo(cache.def(p));
      for (const it of cache.liveItems(p.id)) {
        if (it.id === fromId) continue;
        const slot = lookup.get(it.typeKey);
        const state = slot && it.state !== null ? slot.states.get(it.state) : undefined;
        const t: DependencyTarget = {
          itemId: it.id,
          ref: it.ref,
          title: it.title,
          typeLabel: slot?.type.label ?? it.typeKey,
          stateLabel: state?.label ?? null,
          projectId: p.id,
          projectName: p.name,
        };
        if (q && !normalize(`${t.ref} ${t.title} ${t.projectName} ${t.typeLabel}`).includes(q)) continue;
        // Texte d'abord (coût : une décision par candidat retenu), puis décision `items.get` avant de compter vers la limite.
        if (!reads.row(it)) continue;
        out.push(t);
        // Même troncature que `slice(0, lim)` : les `lim` premiers retenus, dans l'ordre de parcours (EC-19).
        if (out.length >= lim) return out;
      }
    }
    return out.slice(0, lim);
  }

  /**
   * Charge partagée. Chantier SEC, tranche SEC-2a : seuls les projets que le compte voit (même règle que la synthèse,
   * `seenProjects`), chacun sur les seuls objets qu'il lit ; le filtre d'accès (`sharedWorkloadOfReadItems`) recalcule
   * alors sur les mêmes entrées. Mode individuel, lecteur de tout : inchangée.
   */
  workload(period: WorkloadPeriodKind, includeClosed: boolean, scenario?: WorkloadScenarioRequest): SharedWorkload {
    const base = this.workloadBase(period, includeClosed, scenario !== undefined);
    const shared = computeSharedWorkload(base.projects, period, base.capacities, includeClosed, base.days, base.people, base.asOf);
    if (!scenario) return shared;
    // Mandat D-288, tranche l4-2 (L4.9-b, c, d, f, EXT-C-b) : simulation en mémoire, sur les mêmes entrées (seuls projets vus, seuls éléments lus) ;
    // aucune écriture, aucun événement : la charge partagée actuelle est la réponse, la simulation s'y ajoute.
    return { ...shared, scenario: simulateWorkloadScenario(base, scenario, shared) };
  }

  /**
   * Entrées de la charge partagée (et de sa simulation, mandat D-288, tranche l4-2) : projets vus, éléments lus, affectations, restes, jours,
   * personnes, capacités et jour du poste. `withLinks` : liens de dépendance entre éléments lus (pour le report simulé), lus seulement pour une simulation.
   */
  private workloadBase(period: WorkloadPeriodKind, includeClosed: boolean, withLinks: boolean): WorkloadScenarioBase {
    const cache = new ReadCache(this.s);
    const reads = this.decider();
    const seen = this.seenProjects(cache, this.selected(cache, includeClosed), reads);
    // CAL-l (D-183 (3), D-184 QL-5) : un projet que ce poste tient par un prêt compte sa charge avec les jours portés, comme son onglet « Charge » ; la capacité reste celle de l'espace.
    // BAO-5 étape 2 : affectations (clé du module `resources`) et restes à faire (clé du module `timesheets`, D15 de BAO-4) de chaque projet vu, comme
    // `finance.workload`. Projet vu en partie : les seules affectations et les seuls restes des éléments lus — rien d'un élément non lu n'entre dans le calcul.
    // Relance 1 (D-267, question 6) : les affectations d'un projet n'entrent que si le compte lit « Budget et charge » de ce projet (`resources.project`,
    // décidé à blanc par le module `resources`, comme la feuille de temps pour le prévu des autres) ; sinon la charge se répartit sans elles, et ni nom ni
    // part n'apparaît. Les restes à faire restent lus (ils le sont déjà par `timesheets.summary`).
    const assignmentsOf = this.s.service<ResourceAssignmentsSource>(RESOURCE_ASSIGNMENTS_SERVICE, () => NO_ASSIGNMENTS_SOURCE);
    const remainingOf = this.s.service<WorkloadRemainingSource>(TIMESHEETS_REMAINING_SERVICE, () => NO_REMAINING_SOURCE);
    const projects = seen.map(({ project, items, whole }) => {
      const read = whole ? null : new Set(items.map((i) => i.id));
      const all = assignmentsOf.forProjectIfReadable(project.id);
      return {
        project: project as Project,
        def: cache.def(project),
        items,
        carried: this.carriedDays(project.id),
        assignments: read ? new Map([...all].filter(([itemId]) => read.has(itemId))) : all,
        remaining: (read ? remainingOf.forProject(project.id, (itemId) => read.has(itemId)) : remainingOf.forProject(project.id))?.byItem ?? null,
      };
    });
    // RES-PERS : la liste des personnes (lue par le serveur) regroupe les alias sous leur personne ; sans liste, rien ne change.
    const people = this.s.service<PeopleDirectorySource>(PEOPLE_DIRECTORY_SERVICE, () => NO_PEOPLE_SOURCE).directory();
    // Mandat D-288, tranche l4-2 : liens de dépendance dont les deux extrémités sont des éléments lus (rien d'un élément non lu n'entre).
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

  /** Jours d'un projet tenu par un prêt (CAL-l) : `undefined` si ce poste ne le tient pas ainsi ; `null` si la copie est illisible (jours du calendrier, jamais ceux de l'espace). */
  private carriedDays(projectId: string) {
    try {
      const state = carriedStateOf(this.s.db, projectId);
      if (state === null) return undefined;
      if (state === 'unreadable') return null;
      return { calendars: readCalendars(this.s.db, { projectId }), asOf: this.s.now().slice(0, 10) };
    } catch {
      return null;
    }
  }

  /** Jours de travail de la charge (CAL-g) : lus par le serveur (`workcal/read.ts`), jamais envoyés par l'écran ; illisibles : jours du calendrier (`null`). Lire n'écrit rien. */
  private workDays() {
    try {
      return { calendars: readCalendars(this.s.db), asOf: this.s.now().slice(0, 10) };
    } catch {
      return null;
    }
  }

  capacities(): SharedCapacity[] {
    return this.s.db.all<CapacityRow>('SELECT * FROM portfolio_capacities ORDER BY resource, unit, period').map(toCapacity);
  }

  /**
   * Capacité partagée d'une ressource pour une unité et une période (clé naturelle, paramètres de l'appel) ; `null` la
   * retire. Écriture captée telle quelle en équipe (tranche T6 de la fiche `sync-documents`).
   *
   * Même capacité que la ligne existante (défaut R6 de la relecture du tour 2) : aucune valeur n'est changée et rien
   * n'est inscrit à l'historique (comme avant), mais la ligne est réécrite avec l'heure et l'auteur **de cette saisie**
   * (`session.now()`, `session.actor`, comme toute écriture ; au rejeu, ceux de l'opération), ce qui la fait capter en
   * équipe : une nouvelle saisie de la valeur affichée sur ce poste part au point, qui peut en avoir une autre.
   * L'écriture, sans événement, est déclarée à la synchronisation (`noteUnrecordedWrite` : capacité visée, valeur, résumé
   * neutre), comme en finance ; le point la refuse sans conflit quand un autre poste a écrit sur la même capacité depuis
   * la lecture de l'auteur (relecture du troisième tour, sondes Z3 et Z3b ; défaut C10) — heure et auteur de la dernière
   * saisie appliquée par le point, partout. Unité et période sont des paramètres, jamais relues dans une méthode : rien
   * dont le sens puisse changer au rejeu, rien à figer dans l'opération distribuée. Mode individuel : même limite écrite
   * qu'en finance (une saisie identique par l'API y change l'heure et l'auteur, rien à l'historique ni au journal).
   */
  setCapacity(resource: string, unit: string, period: WorkloadPeriodKind, capacity: number | null): SharedCapacity[] {
    const name = resource.trim();
    const u = unit.trim();
    const periodWord = period === 'week' ? 'semaine' : 'mois';
    this.s.tx(() => {
      const before = this.s.db.get<CapacityRow>('SELECT * FROM portfolio_capacities WHERE resource = ? AND unit = ? AND period = ?', name, u, period);
      if (capacity === null) {
        if (!before) return;
        this.s.db.run('DELETE FROM portfolio_capacities WHERE resource = ? AND unit = ? AND period = ?', name, u, period);
      } else if (before?.capacity === capacity) {
        // Même valeur : rien de changé ni d'inscrit à l'historique ; heure et auteur de cette saisie, ligne réécrite (captée).
        this.s.db.run('UPDATE portfolio_capacities SET updated_at = ?, updated_by = ? WHERE resource = ? AND unit = ? AND period = ?', this.s.now(), this.s.actor.name, name, u, period);
        // Entité écrite sans événement, déclarée à la synchronisation : dernière instruction de la transaction, jamais
        // suivie d'une erreur qui l'annulerait. Résumé neutre (lu aussi par le point : sonde Z4 de la relecture du
        // troisième tour).
        noteUnrecordedWrite(this.s, {
          entityKind: 'portfolio_capacity',
          entityId: `${name}:${u}:${period}`,
          projectId: null,
          changes: [{ key: 'capacity', before: capacity, after: capacity }],
          summary: `Capacité partagée de ${name} : ${formatAmount(capacity)} ${u} par ${periodWord}`,
          operationId: this.s.callInfo().operationId,
        });
        return;
      } else {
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

  /**
   * Chantier BAO-17 (D-259, passage borné) : ce que lisent la feuille de route et les priorités (`roadmap.ts`,
   * `priorities.ts`), par la **même** règle « projet vu » que la synthèse (`selected`, `seenProjects`, `seenItems`), sans
   * décision nouvelle ni refus inscrit : projets vus avec leur marque `card`, éléments lus, définition de la méthode, et
   * vue des étapes (`phaseViews`) **des seuls projets dont la fiche est lue** (null sinon). Rien n'est écrit ni recompté
   * (conflits de dépendance : lus dans `overview`).
   */
  seenForPlanning(includeClosed: boolean): { project: ProjectSummary; card: boolean; def: MethodDefinition; items: Item[]; phases: PortfolioPhasesView | null }[] {
    const cache = new ReadCache(this.s);
    const seen = this.seenProjects(cache, this.selected(cache, includeClosed), this.decider());
    const phases = this.phaseViews(seen.filter((x) => x.card).map((x) => x.project), cache);
    return seen.map(({ project, card, items }) => ({ project, card, def: cache.def(project), items, phases: card ? (phases.get(project.id) ?? null) : null }));
  }
}
