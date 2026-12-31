/**
 * Service des ressources (BAO-5 ; UC-18) : taux des personnes, affectations des éléments à plusieurs personnes, coût prévu.
 *
 * **Lecture** : poste seul (D-313), la personne du poste lit les taux, les coûts, les éléments et les affectations
 * (champ `rateAccess` retiré du contrat, D-428).
 *
 * **Écritures** : une transaction ; un événement **propre au poste** (genres `resource_rate` et `resource_assignment`, déclarés
 * `stationEventKinds`) — celui d'un taux dit qui l'a changé et pour qui, **jamais le montant** ; celui d'une affectation dit les
 * parts, jamais un taux ni un coût. Les éléments, la liste des personnes et les jours de travail ne sont jamais écrits.
 *
 * **Capacité** (D-328, audit US-012) : une seule par personne, par unité de charge et par période (`resources_capacities`), lue par
 * l'onglet « Charge » des projets et par la charge du portefeuille (clé `RESOURCE_CAPACITIES_SERVICE`). Événement propre au poste
 * (genre `resource_capacity`) : qui, pour qui, la valeur avant et après.
 *
 * **Fusion et retrait d'une personne** (la liste est d'un autre module, sans crochet) : chaque écriture commence par `reconcile`,
 * qui fait suivre à la personne gardée les affectations et le taux d'une personne absorbée (deux taux : les deux lignes restent,
 * aucun n'est appliqué tant qu'un seul n'est pas choisi). Retirer une personne de la liste efface son taux et sa capacité (`personRemoved`,
 * appelée par ce retrait). Les lectures font la même résolution sans rien écrire (`personIdResolver`).
 */
import { PosError } from '../../../core/contracts/errors';
import type { Item, Project } from '../../../core/contracts/entities';
import type { FinanceConfigState, WorkloadPeriodKind } from '../../../core/contracts/api/finance';
import type { AssignmentPart, LeftoverWork, PersonAssignment, PersonCapacity, PersonLoad, PersonProject, PersonRate, ProjectResources, RateEffect, ResourceCard, ResourceItem } from '../../../core/contracts/api/resources';
import type { MethodDefinition } from '../../../core/contracts/method';
import { projectWriteRefusal } from '../../../core/domain/project-trash';
import { findType, stateCategory } from '../../../core/domain/method-model';
import { normalizeName } from '../../../core/domain/workcal-resolve';
import { formatAmount, resolveFinanceConfig, roundAmount } from '../../../core/finance';
import { NO_PEOPLE_SOURCE, PEOPLE_DIRECTORY_SERVICE, keeperOf, personResolver, type PeopleDirectory, type PeopleDirectorySource } from '../../../core/people';
import { NO_TEAM_PEOPLE, TEAM_PEOPLE_SERVICE, type TeamPeople } from '../../../core/people/team';
import { chooseRate, type ListedRate, NO_ASSIGNMENTS, orderSteps, stepsFit, personIdResolver, type RateStep, type RateValue, type StoredPersonCapacity, REMOVED_PERSON_LABEL, resolveParts, restOf, validateParts, type KnownPerson, type SharesChange, type StoredPart, type StoredRate, type StoredRatesView, type WorkloadAssignments, type WorkloadPart } from '../../../core/resources';
import { budgetCurrencyOf, computeResourceCost, rateContextOf, type CostParts } from '../../../core/resources/cost';
import type { WorkspaceSession } from '../../workspace/session';
import { sha256 } from '../../util/hash';
import { readJson } from '../../util/json';
import { readCalendars } from '../workcal/read';

interface RateRow {
  person_id: string;
  amount: number;
  currency: string;
  unit: string;
  /** Changements datés, dans l'ordre (`RateStep[]`). */
  later: string;
  updated_at: string;
  updated_by: string;
  /** D'un projet partagé (`resources_project_rates`). */
  of_project?: 1;
}
interface CapacityRow {
  person_id: string;
  unit: string;
  period: WorkloadPeriodKind;
  capacity: number;
  updated_at: string;
  updated_by: string;
}
interface AssignmentRow {
  project_id: string;
  item_id: string;
  person_id: string;
  percent: number;
}

const UNKNOWN_PERSON = 'Cette personne n’est plus dans la liste des personnes : rouvrez l’onglet et recommencez.';
const RATES_OF_OWNERS = 'Les taux de ce projet se voient et se changent par ses responsables seulement.';
const BAD_STEPS = 'Les dates d’un taux sont des dates du calendrier, chacune une seule fois. Rien n’est enregistré.';
const TOO_MANY_STEPS = 'Ce taux a trop de changements datés : retirez-en un ancien, puis recommencez. Rien n’est enregistré.';
const UNKNOWN_ITEM = 'Élément introuvable dans ce projet.';

/** Un taux voulu : celui du début (`amount: null` : aucun) et ses changements datés. */
export interface WantedRate {
  amount: number | null;
  currency: string;
  unit: string;
  later?: readonly RateStep[] | undefined;
}
/** Changements datés tels qu'ils s'enregistrent ; refusés en entier si une date ne va pas. */
function stepsOf(wanted: WantedRate): RateStep[] {
  if (wanted.amount === null) return [];
  const first = { amount: wanted.amount, currency: wanted.currency, unit: wanted.unit };
  const steps = orderSteps(first, wanted.later ?? []);
  if (!steps) throw new PosError('VALIDATION', BAD_STEPS);
  if (!stepsFit(first, steps)) throw new PosError('VALIDATION', TOO_MANY_STEPS);
  return steps;
}
const laterOf = (r: Pick<RateRow, 'later'>): RateStep[] => (readJson(r.later) as RateStep[] | null) ?? [];

/** Empreinte du nom d'une personne (espaces de bord retirés) : un condensat tronqué, jamais le nom. */
export const nameKeyOf = (name: string): string => sha256(normalizeName(name)).slice(0, 32);

const byFrenchName = (a: { name: string }, b: { name: string }): number => a.name.localeCompare(b.name, 'fr') || (a.name < b.name ? -1 : a.name > b.name ? 1 : 0);
const percentText = (p: { name: string | null; percent: number }): string => `${p.name ?? REMOVED_PERSON_LABEL} ${formatAmount(p.percent)} %`;

export class ResourcesService {
  constructor(private readonly s: WorkspaceSession) {}

  /** Éléments des types qui portent une charge (non supprimés). */
  private readItems(project: Project, state: FinanceConfigState): Item[] {
    const typeKeys = (state.config?.workload?.types ?? []).map((t) => t.typeKey);
    if (typeKeys.length === 0) return [];
    return this.s.items.listReadable({ projectId: project.id, typeKeys });
  }

  /* ------------------------------------------------------------------------------------------ Lectures des tables */

  private directory(): PeopleDirectory {
    return this.s.service<PeopleDirectorySource>(PEOPLE_DIRECTORY_SERVICE, () => NO_PEOPLE_SOURCE).directory();
  }

  /** `kept` : empreintes gardées ailleurs, par exemple dans un lot d'import à annuler. */
  private resolver(dir: PeopleDirectory, kept: readonly KnownPerson[] = []): (personId: string) => string | null {
    const known = this.s.db.all<{ person_id: string; name_key: string }>('SELECT person_id, name_key FROM resources_known_people').map((k): KnownPerson => ({ personId: k.person_id, nameKey: k.name_key }));
    return personIdResolver(dir, [...kept, ...known], nameKeyOf);
  }

  private rateRows(): RateRow[] {
    return this.s.db.all<RateRow>('SELECT person_id, amount, currency, unit, later, updated_at, updated_by FROM resources_rates ORDER BY updated_at, person_id');
  }

  /** Taux qui valent dans un projet : les siens s'il est partagé (D-544), et seulement pour qui en est responsable ; sinon ceux de la liste d'ici. */
  private ratesIn(projectId: string): { shared: boolean; hidden: boolean; rows: RateRow[] } {
    const rights = this.s.teamRightsOf?.(this.s, projectId) ?? null;
    if (!rights) return { shared: false, hidden: false, rows: this.rateRows() };
    const rows = rights.owner
      ? this.s.db.all<RateRow>('SELECT person_id, amount, currency, unit, later, updated_at, updated_by, 1 AS of_project FROM resources_project_rates WHERE project_id = ? AND amount IS NOT NULL ORDER BY updated_at, person_id', projectId)
      : [];
    return { shared: true, hidden: !rights.owner, rows };
  }

  /** Taux par personne d'aujourd'hui (une personne absorbée suit la personne gardée ; une personne retirée n'a plus de taux). */
  private ratesByPerson(resolve: (id: string) => string | null, rows: readonly RateRow[] = this.rateRows()): Map<string, RateRow[]> {
    const out = new Map<string, RateRow[]>();
    for (const r of rows) {
      const id = resolve(r.person_id);
      if (id === null) continue;
      const known = out.get(id) ?? [];
      // Projet partagé : une fusion d'ici n'y est pas écrite. De deux taux de ses fiches, le dernier saisi (`rows` en suit l'ordre).
      out.set(id, r.of_project === 1 ? [r] : [...known, r]);
    }
    return out;
  }

  /** Personnes qui ont des temps ou une part dans ce projet, sous la fiche citée. */
  private citedIn(projectId: string): string[] {
    return this.s.db
      .all<{ p: string }>('SELECT person_id AS p FROM timesheets_entries WHERE project_id = ? UNION SELECT person_id FROM resources_assignments WHERE project_id = ?', projectId, projectId)
      .map((r) => r.p);
  }

  /** Fiches de cette personne dans ce projet : la sienne, et celles qu'elle a absorbées ici et que le projet cite encore. */
  private cardsOf(projectId: string, personId: string, resolve: (id: string) => string | null): string[] {
    return [...new Set([personId, ...this.citedIn(projectId).filter((p) => resolve(p) === personId)])];
  }

  /** Taux par personne d'aujourd'hui, à plat (forme des aides pures). */
  private static storedOf(rates: ReadonlyMap<string, readonly RateRow[]>): StoredRate[] {
    return [...rates].flatMap(([personId, rows]) => rows.map((r) => ({ personId, amount: r.amount, currency: r.currency, unit: r.unit, later: laterOf(r) })));
  }

  private static toPersonRate(personId: string, rows: readonly RateRow[]): PersonRate {
    return {
      personId,
      entries: rows.map((r) => ({ sourcePersonId: r.person_id, amount: r.amount, currency: r.currency, unit: r.unit, later: laterOf(r), updatedAt: r.updated_at, updatedBy: r.updated_by })),
      conflict: rows.length > 1,
    };
  }

  /**
   * Une fusion s'écrit-elle dans ce projet ? Pas s'il est partagé avec une équipe (D-539 : elle y est lue, jamais écrite), ni s'il est clôturé, archivé, à la corbeille ou introuvable (`projectWriteRefusal`, la règle
   * d'`assertWritable` ; comme le port de la fusion des temps, D4 point 3). Lecture seule, sans erreur. Ne sert qu'à `reconcile`.
   */
  private modifiable(projectId: string): boolean {
    const row = this.s.db.get<{ status: Project['status']; deleted_at: string | null }>('SELECT status, deleted_at FROM projects WHERE id = ?', projectId);
    return !!row && projectWriteRefusal({ status: row.status, deletedAt: row.deleted_at }) === null && !this.s.teamRightsOf?.(this.s, projectId);
  }

  /**
   * Parts enregistrées des éléments d'un projet, personnes résolues : identifiant d'élément → parts. Dans tous les projets, une part
   * restée sous l'identifiant d'une personne absorbée se lit sous la personne gardée (empreinte gardée par `syncKnown` tant que la
   * part existe) ; dans un projet qui ne se modifie plus, elle reste enregistrée sous l'identifiant absorbé (`reconcile` ne l'y
   * réécrit pas).
   */
  private partsOf(projectId: string, resolve: (id: string) => string | null): Map<string, { personId: string | null; percent: number }[]> {
    const byItem = new Map<string, StoredPart[]>();
    for (const r of this.s.db.all<AssignmentRow>('SELECT project_id, item_id, person_id, percent FROM resources_assignments WHERE project_id = ? ORDER BY item_id, percent DESC, person_id', projectId)) {
      byItem.set(r.item_id, [...(byItem.get(r.item_id) ?? []), { personId: r.person_id, percent: r.percent }]);
    }
    return new Map([...byItem].map(([itemId, parts]) => [itemId, resolveParts(parts, resolve)]));
  }

  /**
   * Affectations d'un projet pour le calcul de la charge (clé `RESOURCE_ASSIGNMENTS_SERVICE`) : des noms et des parts, rien d'autre —
   * ni taux ni coût. Le consommateur ne compte que les éléments qu'il a (éléments supprimés ignorés).
   * Jamais d'erreur : illisibles, aucune affectation (la charge reste celle d'avant).
   */
  workloadAssignments(projectId: string): WorkloadAssignments {
    try {
      const dir = this.directory();
      const names = new Map(dir.people.map((p) => [p.id, normalizeName(p.name)]));
      const out = new Map<string, WorkloadPart[]>();
      for (const [itemId, parts] of this.partsOf(projectId, this.resolver(dir))) {
        out.set(itemId, parts.map((p) => ({ resource: p.personId !== null ? names.get(p.personId) ?? '' : '', percent: p.percent })));
      }
      return out;
    } catch {
      return NO_ASSIGNMENTS;
    }
  }

  /**
   * Lecteur interne des taux enregistrés (clé `RESOURCE_RATES_SERVICE`, D-274, S1-D1), pour le réalisé valorisé (BAO-4, source S1).
   * Taux : la résolution de ce module (`resolver`), **pour les taux seulement** (absorbée → gardée ; retirée : absente), par la même lecture
   * que l'API (`rateRows`, `ratesByPerson`). Personnes des temps : `resolvePerson` rend une personne de la liste d'aujourd'hui, celle
   * qui a absorbé la fiche citée (D-539 : une fusion ne réécrit pas les temps d'un projet partagé), sinon `null` — jamais l'empreinte.
   * Aucun événement, rien d'écrit. Erreur : `null`.
   */
  storedRates(projectId: string): StoredRatesView | null {
    try {
      const { hidden, rows } = this.ratesIn(projectId);
      if (hidden) return null;
      const dir = this.directory();
      const rates = ResourcesService.storedOf(this.ratesByPerson(this.resolver(dir), rows));
      const listed = new Set(dir.people.map((p) => p.id));
      const keeper = keeperOf(dir);
      return { rates, resolvePerson: (personId) => (listed.has(keeper(personId)) ? keeper(personId) : null) };
    } catch {
      return null;
    }
  }

  /** Voir `ProjectRatesPort.missing`. */
  listedRates(projectId: string, known: ReadonlySet<string>): ListedRate[] {
    const listed = this.rateRows();
    if (listed.every((r) => known.has(r.person_id))) return [];
    const dir = this.directory();
    const resolve = this.resolver(dir);
    const seen = new Set([...known].map((id) => resolve(id) ?? id));
    const cited = new Set(this.citedIn(projectId).map((p) => resolve(p) ?? p));
    /** Désignée par son nom dans un champ d'une fiche. */
    const isNamed = (names: readonly string[]): boolean =>
      names.some((n) => this.s.db.get("SELECT 1 AS x FROM items i, json_each(i.fields) f WHERE i.project_id = ? AND i.deleted_at IS NULL AND f.type = 'text' AND trim(f.value) = ? LIMIT 1", projectId, normalizeName(n)) !== undefined);
    return [...this.ratesByPerson(resolve, listed)].flatMap(([personId, rows]) => {
      const [r, other] = rows;
      const person = dir.people.find((p) => p.id === personId);
      if (!r || other || !person || seen.has(personId) || !(cited.has(personId) || isNamed([person.name, ...person.aliases]))) return [];
      return [{ personId, amount: r.amount, currency: r.currency, unit: r.unit, later: laterOf(r), updatedAt: r.updated_at, updatedBy: r.updated_by, cards: this.cardsOf(projectId, personId, resolve), isCard: (id) => resolve(id) === personId }];
    });
  }

  /** Voir `ProjectRatesPort.keep`. */
  keepRates(projectId: string): void {
    const dir = this.directory();
    const resolve = this.resolver(dir);
    // Une fiche absorbée suit la personne gardée ; de deux taux, le dernier saisi. Une personne retirée de la liste n'y ramène pas le
    // sien : aucun écran ne le montrerait ni ne l'effacerait (`personRemoved`).
    const listed = new Set(this.rateRows().map((r) => resolve(r.person_id) ?? r.person_id));
    for (const r of this.s.db.all<RateRow>('SELECT person_id, amount, currency, unit, later, updated_at, updated_by FROM resources_project_rates WHERE project_id = ? AND amount IS NOT NULL ORDER BY updated_at DESC, person_id', projectId)) {
      const id = resolve(r.person_id);
      if (id === null || listed.has(id)) continue;
      listed.add(id);
      this.s.db.run('INSERT INTO resources_rates (person_id, amount, currency, unit, later, updated_at, updated_by) VALUES (?, ?, ?, ?, ?, ?, ?)', id, r.amount, r.currency, r.unit, r.later, r.updated_at, r.updated_by);
    }
    this.syncKnown(dir, resolve);
  }

  /**
   * D-328 — capacités d'aujourd'hui, une par personne de la liste, unité et période : celle enregistrée sous la personne, sinon celle d'une
   * personne qu'elle a absorbée (la première par identifiant, comme `reconcile` la ferait suivre). Personne retirée : aucune. Triées par nom.
   */
  storedCapacities(): StoredPersonCapacity[] {
    const dir = this.directory();
    const resolve = this.resolver(dir);
    const names = new Map(dir.people.map((p) => [p.id, normalizeName(p.name)]));
    const chosen = new Map<string, StoredPersonCapacity & { own: boolean }>();
    for (const r of this.s.db.all<CapacityRow>('SELECT * FROM resources_capacities ORDER BY person_id, unit, period')) {
      const id = resolve(r.person_id);
      const name = id === null ? undefined : names.get(id);
      if (id === null || name === undefined) continue;
      const key = `${id}\u0000${r.unit}\u0000${r.period}`;
      const own = id === r.person_id;
      const before = chosen.get(key);
      if (before && (before.own || !own)) continue;
      chosen.set(key, { personId: id, name, unit: r.unit, period: r.period, capacity: r.capacity, updatedAt: r.updated_at, updatedBy: r.updated_by, own });
    }
    return [...chosen.values()]
      .map(({ own: _own, ...c }) => c)
      .sort((a, b) => byFrenchName(a, b) || a.unit.localeCompare(b.unit, 'fr') || a.period.localeCompare(b.period));
  }

  /** Lecteur des capacités pour la charge (clé `RESOURCE_CAPACITIES_SERVICE`) : jamais d'erreur, illisibles = aucune. */
  workloadCapacities(): StoredPersonCapacity[] {
    try {
      return this.storedCapacities();
    } catch {
      return [];
    }
  }

  capacities(): PersonCapacity[] {
    return this.storedCapacities().map((c) => ({ ...c }));
  }

  /* ------------------------------------------------------------------------------------------ Lectures de l'API */

  private static resourceItem(def: MethodDefinition, state: FinanceConfigState, it: Item, parts: readonly { personId: string | null; percent: number }[], names: ReadonlyMap<string, string>): ResourceItem {
    const cfg = state.config!.workload!.types.find((t) => t.typeKey === it.typeKey)!;
    const resourceKey = cfg.resourceField ?? findType(def, it.typeKey)?.roles?.assignee;
    const load = it.fields[cfg.loadField];
    const written = resourceKey ? it.fields[resourceKey] : null;
    return {
      itemId: it.id,
      ref: it.ref,
      title: it.title,
      load: typeof load === 'number' && Number.isFinite(load) && load > 0 ? load : null,
      person: typeof written === 'string' && written.trim() ? written.trim() : null,
      done: stateCategory(def, it.typeKey, it.state) === 'done',
      parts: parts.map((p): AssignmentPart => ({ personId: p.personId, name: p.personId !== null ? names.get(p.personId) ?? null : null, percent: p.percent })),
      rest: parts.length > 0 ? restOf(parts) : 100,
    };
  }

  /** Coût d'un projet sur des éléments donnés : aide pure. */
  private costOf(projectId: string, def: MethodDefinition, state: FinanceConfigState, items: readonly Item[], dir: PeopleDirectory, parts: CostParts, rates: ReadonlyMap<string, readonly RateRow[]>) {
    return computeResourceCost(def, state, items, { people: dir, parts, rates: ResourcesService.storedOf(rates), today: this.s.today(), days: () => this.workDays(projectId) });
  }

  /** Jours de travail d'un projet, comme pour sa charge ; illisibles : jours du calendrier. */
  private workDays(projectId: string) {
    try {
      return { calendars: readCalendars(this.s.db, { projectId }), asOf: this.s.today() };
    } catch {
      return null;
    }
  }

  project(projectId: string, withCancelled = false): ProjectResources {
    const project = this.s.projects.get(projectId);
    const def = this.s.projects.methodOf(project);
    const state = resolveFinanceConfig(def);
    const ctx = rateContextOf(state);
    const dir = this.directory();
    const resolve = this.resolver(dir);
    const names = new Map(dir.people.map((p) => [p.id, normalizeName(p.name)]));
    const people = dir.people.map((p) => ({ personId: p.id, name: normalizeName(p.name) })).sort(byFrenchName);
    const { hidden, rows } = this.ratesIn(projectId);
    const byPerson = this.ratesByPerson(resolve, rows);
    const ratesHidden = hidden ? { ratesHidden: true as const } : {};
    const rates = [...byPerson].map(([id, rows]) => ResourcesService.toPersonRate(id, rows)).sort((a, b) => (names.get(a.personId) ?? '').localeCompare(names.get(b.personId) ?? '', 'fr'));
    if (!ctx) return { configured: false, unit: '', currency: budgetCurrencyOf(state), items: [], people, loads: [], rates, cost: null, ...ratesHidden };
    const read = this.readItems(project, state);
    const parts = this.partsOf(projectId, resolve);
    const items = read.filter((i) => withCancelled || stateCategory(def, i.typeKey, i.state) !== 'cancelled').map((i) => ResourcesService.resourceItem(def, state, i, parts.get(i.id) ?? [], names));
    // Un seul calcul de la charge, celui du coût (`computeResourceCost`).
    const computed = this.costOf(projectId, def, state, read, dir, parts, byPerson);
    const loads = computed.people.map((p): PersonLoad => ({ personId: p.personId, name: p.name, load: p.load }));
    return {
      configured: true,
      unit: ctx.unit,
      currency: ctx.currency,
      items,
      people,
      loads,
      rates,
      cost: computed,
      ...ratesHidden,
    };
  }

  /** `projectId` : le taux montré est celui qui vaut dans ce projet ; absent, celui de la liste d'ici. */
  person(personId: string, projectId?: string): ResourceCard {
    const dir = this.directory();
    const entry = dir.people.find((p) => p.id === personId);
    if (!entry) throw new PosError('NOT_FOUND', UNKNOWN_PERSON, { id: personId });
    const name = normalizeName(entry.name);
    const resolve = this.resolver(dir);
    const here = projectId === undefined ? { shared: false, hidden: false, rows: this.rateRows() } : this.ratesIn(projectId);
    const projects: PersonProject[] = [];
    // Projets en cours ou clos seulement : ni la corbeille (écartée par `list`), ni les archives.
    for (const summary of this.s.projects.list()) {
      if (summary.deletedAt || summary.status === 'archived') continue;
      const project = this.s.projects.get(summary.id);
      const def = this.s.projects.methodOf(project);
      const state = resolveFinanceConfig(def);
      const ctx = rateContextOf(state);
      if (!ctx) continue;
      const parts = this.partsOf(project.id, resolve);
      const read = this.readItems(project, state);
      const { hidden, rows } = this.ratesIn(project.id);
      const cost = this.costOf(project.id, def, state, read, dir, parts, this.ratesByPerson(resolve, rows));
      const line = cost.people.find((p) => p.personId === personId);
      const assignments: PersonAssignment[] = read.flatMap((i) => {
        const part = (parts.get(i.id) ?? []).find((p) => p.personId === personId);
        if (!part || stateCategory(def, i.typeKey, i.state) === 'cancelled') return [];
        const load = ResourcesService.resourceItem(def, state, i, [], new Map()).load;
        return [{ itemId: i.id, ref: i.ref, title: i.title, percent: part.percent, load: load === null ? null : roundAmount((load * part.percent) / 100) }];
      });
      if (!line && assignments.length === 0) continue;
      projects.push({
        projectId: project.id,
        name: project.name,
        unit: ctx.unit,
        currency: ctx.currency,
        assignments,
        load: line?.load ?? 0,
        cost: { cost: line?.cost ?? 0, unratedLoad: line?.unratedLoad ?? 0, rateNote: line?.notApplied?.text ?? null, ...(hidden ? { hidden: true as const } : {}) },
      });
    }
    return {
      person: { id: entry.id, name, aliases: entry.aliases.map(normalizeName) },
      rate: ResourcesService.toPersonRate(personId, this.ratesByPerson(resolve, here.rows).get(personId) ?? []),
      ...(here.shared ? { rateScope: here.hidden ? ('hidden' as const) : ('project' as const) } : {}),
      capacities: this.capacities().filter((c) => c.personId === personId),
      projects: projects.sort(byFrenchName),
    };
  }

  /* ------------------------------------------------------------------------------------------ Écritures */

  /**
   * Fait suivre une fusion et un retrait de la liste des personnes (dans la transaction d'une écriture du module) :
   *   - affectation d'une personne absorbée : elle passe à la personne gardée (parts réunies sur un même élément), **sauf** dans un
   *     projet qui ne se modifie plus (clôturé, archivé, à la corbeille : même garde que les écritures du module) — elle y reste
   *     enregistrée sous l'identifiant absorbé et se lit sous la personne gardée (empreinte gardée par `syncKnown`) ; à la
   *     réouverture, la prochaine écriture du module la réécrit (les temps, eux, restent sans nom : D4 point 3) ;
   *   - taux d'une personne absorbée : il passe à la personne gardée si elle n'en a pas ; sinon les deux lignes restent
   *     (aucun n'est appliqué tant qu'un seul n'est pas choisi — jamais d'addition ni de choix silencieux) ;
   *   - capacité d'une personne absorbée : elle passe à la personne gardée si celle-ci n'en a pas dans la même unité et la même période ;
   *     sinon elle reste enregistrée sous l'identifiant absorbé et n'est jamais lue (celle de la personne gardée vaut) ;
   *   - taux d'une personne retirée de la liste : ni rendu ni appliqué ; le retrait l'efface (`personRemoved`) ;
   *   - affectation d'une personne retirée : gardée, dite « personne retirée de la liste » à l'écran.
   */
  private reconcile(dir: PeopleDirectory): void {
    const db = this.s.db;
    const resolve = this.resolver(dir);
    const listed = new Set(dir.people.map((p) => p.id));
    const team = this.s.service<TeamPeople>(TEAM_PEOPLE_SERVICE, () => NO_TEAM_PEOPLE);
    const modifiable = new Map<string, boolean>();
    for (const row of db.all<AssignmentRow>('SELECT project_id, item_id, person_id, percent FROM resources_assignments')) {
      if (listed.has(row.person_id)) continue;
      if (!modifiable.has(row.project_id)) modifiable.set(row.project_id, this.modifiable(row.project_id));
      if (!modifiable.get(row.project_id)) continue;
      const kept = resolve(row.person_id);
      if (kept === null) continue;
      const own = db.get<{ percent: number }>('SELECT percent FROM resources_assignments WHERE item_id = ? AND person_id = ?', row.item_id, kept);
      if (own) {
        db.run('UPDATE resources_assignments SET percent = ? WHERE item_id = ? AND person_id = ?', Math.min(100, roundAmount(own.percent + row.percent)), row.item_id, kept);
        db.run('DELETE FROM resources_assignments WHERE item_id = ? AND person_id = ?', row.item_id, row.person_id);
      } else {
        db.run('UPDATE resources_assignments SET person_id = ? WHERE item_id = ? AND person_id = ?', kept, row.item_id, row.person_id);
      }
    }
    const sources = new Map<string, string[]>();
    for (const r of db.all<{ person_id: string }>('SELECT person_id FROM resources_rates')) {
      const kept = resolve(r.person_id);
      if (kept !== null) sources.set(kept, [...(sources.get(kept) ?? []), r.person_id]);
    }
    for (const [kept, ids] of sources) if (ids.length === 1 && ids[0] !== kept) db.run('UPDATE resources_rates SET person_id = ? WHERE person_id = ?', kept, ids[0]!);
    for (const c of db.all<CapacityRow>('SELECT * FROM resources_capacities ORDER BY person_id, unit, period')) {
      if (listed.has(c.person_id)) continue;
      const kept = resolve(c.person_id);
      if (kept === null) continue;
      // La capacité d'un membre est la sienne, vue de toute l'équipe : celle-ci se lit sous lui, sans devenir la sienne.
      if (team.isMember(kept)) continue;
      const own = db.get<{ n: number }>('SELECT 1 AS n FROM resources_capacities WHERE person_id = ? AND unit = ? AND period = ?', kept, c.unit, c.period);
      if (!own) db.run('UPDATE resources_capacities SET person_id = ? WHERE person_id = ? AND unit = ? AND period = ?', kept, c.person_id, c.unit, c.period);
    }
    this.syncKnown(dir, resolve);
  }

  /**
   * Retrait d'une fiche, avant qu'elle ne quitte la liste : son taux et sa capacité partent avec elle, comme ceux restés sous une personne
   * qu'elle avait absorbée. Un taux sans personne et sans empreinte de nom (retrait fait par une version d'avant) part aussi : rien ne peut plus le
   * rendre. Celui d'une fusion défaite garde son empreinte : la refaire le rend.
   */
  personRemoved(personId: string, cited: boolean): void {
    const { db } = this.s;
    const resolve = this.resolver(this.directory());
    const known = new Set(db.all<{ person_id: string }>('SELECT person_id FROM resources_known_people').map((k) => k.person_id));
    for (const { person_id: id } of db.all<{ person_id: string }>('SELECT person_id FROM resources_rates')) {
      const kept = resolve(id);
      if (kept === personId || (kept === null && !known.has(id))) db.run('DELETE FROM resources_rates WHERE person_id = ?', id);
    }
    for (const { person_id: id } of db.all<{ person_id: string }>('SELECT DISTINCT person_id FROM resources_capacities')) {
      if (!cited && resolve(id) === personId) db.run('DELETE FROM resources_capacities WHERE person_id = ?', id);
    }
    for (const { person_id: id } of db.all<{ person_id: string }>('SELECT person_id FROM resources_known_people')) {
      if (resolve(id) === personId) db.run('DELETE FROM resources_known_people WHERE person_id = ?', id);
    }
  }

  /**
   * Empreintes à jour : une ligne par personne qui a un taux, une affectation ou une capacité et que la liste connaît encore (elle-même, ou la
   * personne qui l'a absorbée) ; l'empreinte d'une personne de la liste est celle de son nom d'aujourd'hui. Les autres sont retirées.
   */
  private syncKnown(dir: PeopleDirectory, resolve: (id: string) => string | null): void {
    const db = this.s.db;
    const names = new Map(dir.people.map((p) => [p.id, p.name]));
    const used = new Set(
      db.all<{ person_id: string }>('SELECT person_id FROM resources_rates UNION SELECT person_id FROM resources_project_rates UNION SELECT person_id FROM resources_assignments UNION SELECT person_id FROM resources_capacities').map((r) => r.person_id),
    );
    for (const k of db.all<{ person_id: string }>('SELECT person_id FROM resources_known_people')) {
      if (!used.has(k.person_id) || resolve(k.person_id) === null) db.run('DELETE FROM resources_known_people WHERE person_id = ?', k.person_id);
    }
    for (const id of used) {
      const name = names.get(id);
      if (name === undefined) continue;
      db.run('INSERT INTO resources_known_people (person_id, name_key) VALUES (?, ?) ON CONFLICT (person_id) DO UPDATE SET name_key = excluded.name_key', id, nameKeyOf(name));
    }
  }

  /**
   * Taux d'une personne de la liste ; `null` le retire. Il **remplace tout taux** de la personne : après une fusion qui en laisse
   * deux, saisir (ou reprendre) un taux est le choix explicite d'un seul. `later` : ses changements datés (D-1335), remplacés eux aussi. Journal : qui, pour qui — jamais le montant, ni avant ni après.
   * `projectId` d'un projet partagé : le taux de ce projet, que ses responsables lisent (D-544) ; sinon celui de la liste d'ici.
   */
  setRate(personId: string, wanted: WantedRate, projectId?: string): PersonRate {
    const { amount, currency, unit } = wanted;
    const later = JSON.stringify(stepsOf(wanted));
    return this.s.tx(() => {
      if (projectId !== undefined && this.ratesIn(projectId).shared) {
        this.s.projects.assertWritable(this.s.projects.get(projectId));
        if (this.ratesIn(projectId).hidden) throw new PosError('FORBIDDEN', RATES_OF_OWNERS);
      }
      const dir = this.directory();
      const person = dir.people.find((p) => p.id === personId);
      if (!person) throw new PosError('NOT_FOUND', UNKNOWN_PERSON, { id: personId });
      this.reconcile(dir);
      // Lus après le rangement d'une fusion, qui peut avoir déplacé un taux.
      const at = projectId === undefined ? null : this.ratesIn(projectId);
      const resolve = this.resolver(dir);
      const shared = at?.shared ? projectId! : null;
      const before = this.ratesByPerson(resolve, at?.rows).get(personId) ?? [];
      const same = before.length === 1 && amount !== null && before[0]!.amount === amount && before[0]!.currency === currency && before[0]!.unit === unit && before[0]!.later === later;
      // Dans un projet partagé, chaque fiche encore citée le porte (`writeProjectRate`).
      const everywhere = shared === null || this.cardsOf(shared, personId, resolve).every((id) => at!.rows.some((r) => r.person_id === id && r.amount === amount && r.currency === currency && r.unit === unit && r.later === later));
      if ((same && everywhere) || (amount === null && before.length === 0)) return ResourcesService.toPersonRate(personId, before);
      if (shared !== null) this.writeProjectRate(shared, personId, resolve, amount, currency, unit, later);
      else for (const r of before) this.s.db.run('DELETE FROM resources_rates WHERE person_id = ?', r.person_id);
      if (shared === null && amount !== null) {
        this.s.db.run('INSERT INTO resources_rates (person_id, amount, currency, unit, later, updated_at, updated_by) VALUES (?, ?, ?, ?, ?, ?, ?)', personId, amount, currency, unit, later, this.s.now(), this.s.actor.name);
      }
      this.syncKnown(dir, this.resolver(dir));
      const name = normalizeName(person.name);
      const summary = amount === null ? `Taux de ${name} retiré` : before.length > 1 ? `Taux de ${name} choisi (un seul taux après une fusion)` : before.length === 1 ? `Taux de ${name} modifié` : `Taux de ${name} saisi`;
      // Aucun champ `changes`, aucun montant : l'événement dit qui et pour qui, rien d'autre.
      this.s.record({ projectId: null, entityKind: 'resource_rate', entityId: personId, action: 'resources.rate_set', changes: [], data: { summary, person: name } });
      return ResourcesService.toPersonRate(personId, this.ratesByPerson(this.resolver(dir), projectId === undefined ? undefined : this.ratesIn(projectId).rows).get(personId) ?? []);
    });
  }

  /**
   * `sealed` vide : l'équipe reçoit ces lignes fermées (`team/sealed`). Un taux retiré reste écrit, vide : celui de la liste d'un responsable ne revient pas.
   * Une fusion n'est connue que d'ici : le taux s'écrit aussi sous chaque fiche absorbée que le projet cite encore, pour les autres responsables.
   */
  private writeProjectRate(projectId: string, personId: string, resolve: (id: string) => string | null, amount: number | null, currency: string, unit: string, later: string): void {
    const rated = this.s.db.all<{ p: string }>('SELECT person_id AS p FROM resources_project_rates WHERE project_id = ?', projectId).map((r) => r.p);
    for (const id of new Set([...this.cardsOf(projectId, personId, resolve), ...rated.filter((p) => resolve(p) === personId)])) {
      this.s.db.run(
        `INSERT INTO resources_project_rates (project_id, person_id, amount, currency, unit, later, updated_at, updated_by, sealed) VALUES (?, ?, ?, ?, ?, ?, ?, ?, NULL)
         ON CONFLICT (project_id, person_id) DO UPDATE SET amount = excluded.amount, currency = excluded.currency, unit = excluded.unit, later = excluded.later, updated_at = excluded.updated_at,
           updated_by = excluded.updated_by, sealed = NULL, due_at = NULL`,
        projectId, id, amount, currency, unit, later, this.s.now(), this.s.actor.name,
      );
    }
  }

  /**
   * D-1336 — ce qu'un taux voulu changerait au coût des temps **déjà notés** de cette personne, sans rien écrire : seuls les temps qui ont aujourd'hui un taux
   * appliqué, et qui en auraient un autre, comptent. Projets où ce taux vaut (`ratesIn`), corbeille écartée ; une ligne par unité et devise.
   */
  rateEffect(personId: string, wanted: WantedRate, projectId?: string): RateEffect[] {
    const later = stepsOf(wanted);
    const at = projectId === undefined ? null : this.ratesIn(projectId);
    if (at?.hidden) throw new PosError('FORBIDDEN', RATES_OF_OWNERS);
    const dir = this.directory();
    const resolve = this.resolver(dir);
    const before = ResourcesService.storedOf(new Map([[personId, this.ratesByPerson(resolve, at?.rows).get(personId) ?? []]]));
    const after: StoredRate[] = wanted.amount === null ? [] : [{ personId, amount: wanted.amount, currency: wanted.currency, unit: wanted.unit, later }];
    const keeper = keeperOf(dir);
    const out = new Map<string, RateEffect>();
    for (const { id, deletedAt } of at?.shared ? [{ id: projectId!, deletedAt: undefined }] : this.s.projects.list()) {
      if (deletedAt || (!at?.shared && this.s.teamRightsOf?.(this.s, id))) continue;
      const ctx = rateContextOf(resolveFinanceConfig(this.s.projects.methodOf(this.s.projects.get(id))));
      if (!ctx) continue;
      const costs = (rate: RateValue | null, quantity: number): number => (rate ? rate.amount * quantity : 0);
      for (const e of this.s.db.all<{ person_id: string; day: string; quantity: number }>(
        'SELECT t.person_id, t.day, sum(t.quantity) AS quantity FROM timesheets_entries t JOIN items i ON i.id = t.item_id AND i.deleted_at IS NULL WHERE t.project_id = ? AND t.unit = ? GROUP BY t.person_id, t.day', id, ctx.unit)) {
        if (keeper(e.person_id) !== personId) continue;
        const [was, will] = [before, after].map((rates) => chooseRate(rates, ctx, e.day).applied) as [StoredRate | null, StoredRate | null];
        if (!was || was.amount === will?.amount) continue;
        const key = `${ctx.unit} ${ctx.currency}`;
        const sum = out.get(key) ?? { unit: ctx.unit, currency: ctx.currency, quantity: 0, before: 0, after: 0 };
        out.set(key, { ...sum, quantity: sum.quantity + e.quantity, before: sum.before + costs(was, e.quantity), after: sum.after + costs(will, e.quantity) });
      }
    }
    return [...out.values()].map((x) => ({ ...x, quantity: roundAmount(x.quantity), before: roundAmount(x.before), after: roundAmount(x.after) }));
  }

  /**
   * D-328 — capacité d'une personne de la liste dans une unité et par période ; `null` la retire. La même vaut pour tous les projets et pour
   * le portefeuille. Même valeur que l'existante : rien n'est écrit ni inscrit au journal. Journal (propre au poste) : qui, pour qui, avant, après.
   */
  setCapacity(personId: string, rawUnit: string, period: WorkloadPeriodKind, capacity: number | null): PersonCapacity[] {
    return this.s.tx(() => {
      const dir = this.directory();
      const person = dir.people.find((p) => p.id === personId);
      if (!person) throw new PosError('NOT_FOUND', UNKNOWN_PERSON, { id: personId });
      this.reconcile(dir);
      const unit = rawUnit.trim();
      const before = this.storedCapacities().find((c) => c.personId === personId && c.unit === unit && c.period === period);
      if ((capacity === null && !before) || (capacity !== null && before?.capacity === capacity)) return this.capacities();
      // Toute ligne qui se lit sous cette personne (la sienne, ou celle d'une personne absorbée) est remplacée : une seule capacité.
      const resolve = this.resolver(dir);
      for (const r of this.s.db.all<{ person_id: string }>('SELECT person_id FROM resources_capacities WHERE unit = ? AND period = ?', unit, period)) {
        if (resolve(r.person_id) === personId) this.s.db.run('DELETE FROM resources_capacities WHERE person_id = ? AND unit = ? AND period = ?', r.person_id, unit, period);
      }
      if (capacity !== null) {
        this.s.db.run(
          'INSERT INTO resources_capacities (person_id, unit, period, capacity, updated_at, updated_by) VALUES (?, ?, ?, ?, ?, ?)',
          personId,
          unit,
          period,
          capacity,
          this.s.now(),
          this.s.actor.name,
        );
      }
      this.syncKnown(dir, this.resolver(dir));
      const name = normalizeName(person.name);
      const per = `${unit} par ${period === 'week' ? 'semaine' : 'mois'}`;
      const summary =
        capacity === null
          ? `Capacité de ${name} retirée (${per})`
          : `Capacité de ${name} : ${formatAmount(capacity)} ${per}${before ? ` (au lieu de ${formatAmount(before.capacity)})` : ''}`;
      this.s.record({
        projectId: null,
        entityKind: 'resource_capacity',
        entityId: personId,
        action: 'resources.capacity_set',
        changes: [{ field: 'capacity', before: before?.capacity ?? null, after: capacity }],
        data: { summary, person: name, unit, period },
      });
      return this.capacities();
    });
  }

  /**
   * Affectations d'un élément, en valeurs absolues. Refusée en entier, sans rien écrire : projet clos, archivé, supprimé ou prêté
   * (`assertWritable`), élément absent du projet, ou supprimé (même message), type qui
   * ne porte pas de charge, part invalide, personne hors liste, total au-delà de 100 %.
   */
  assign(projectId: string, itemId: string, wanted: readonly StoredPart[]): ResourceItem {
    return this.s.tx(() => {
      const project = this.s.projects.get(projectId);
      this.s.projects.assertWritable(project);
      const def = this.s.projects.methodOf(project);
      const state = resolveFinanceConfig(def);
      const types = (state.config?.workload?.types ?? []).map((t) => t.typeKey);
      if (types.length === 0) throw new PosError('VALIDATION', 'La méthode de ce projet ne configure pas la charge : il n’y a rien à affecter.');
      const item = this.s.items.list({ projectId, ids: [itemId] }).find((i) => i.id === itemId);
      if (!item) {
        throw new PosError('NOT_FOUND', UNKNOWN_ITEM);
      }
      if (!types.includes(item.typeKey)) throw new PosError('VALIDATION', 'Cet élément n’est pas d’un type qui porte une charge : on ne lui affecte personne.');
      const dir = this.directory();
      this.reconcile(dir);
      const names = new Map(dir.people.map((p) => [p.id, normalizeName(p.name)]));
      const check = validateParts(wanted, (id) => names.has(id));
      if (!check.ok) throw new PosError('VALIDATION', check.message);
      const resolve = this.resolver(dir);
      if (this.writeParts(item, this.partsOf(projectId, resolve).get(itemId) ?? [], check.parts, names)) this.syncKnown(dir, this.resolver(dir));
      return ResourcesService.resourceItem(def, state, item, this.partsOf(projectId, this.resolver(dir)).get(itemId) ?? [], names);
    });
  }

  /** Écrit les parts contrôlées d'un élément et l'inscrit au journal ; faux, sans rien écrire, si elles n'ont pas changé. */
  private writeParts(item: Item, was: readonly { personId: string | null; percent: number }[], parts: readonly StoredPart[], names: ReadonlyMap<string, string>, correlationId?: string): boolean {
    const before = was.map((p) => ({ name: p.personId !== null ? names.get(p.personId) ?? null : null, percent: p.percent }));
    const after = parts.map((p) => ({ name: names.get(p.personId)!, percent: p.percent }));
    const text = (list: readonly { name: string | null; percent: number }[]) => list.map(percentText);
    // « Rien n'a changé » ne dépend pas de l'ordre des parts (reçu : celui de la saisie ; lu : par part décroissante).
    const same = (list: readonly { name: string | null; percent: number }[]) => JSON.stringify(text(list).sort());
    if (same(before) === same(after)) return false;
    const now = this.s.now();
    const who = this.s.actor.name;
    // Seules les parts qui changent sont écrites (D-539) : celle qu'un collègue change au même moment reste la sienne.
    const wished = new Map(parts.map((p) => [p.personId, p.percent]));
    for (const r of this.s.db.all<AssignmentRow>('SELECT project_id, item_id, person_id, percent FROM resources_assignments WHERE item_id = ?', item.id)) {
      if (wished.get(r.person_id) === r.percent) wished.delete(r.person_id);
      else if (!wished.has(r.person_id)) this.s.db.run('DELETE FROM resources_assignments WHERE item_id = ? AND person_id = ?', item.id, r.person_id);
    }
    for (const [personId, percent] of wished) {
      this.s.db.run(
        `INSERT INTO resources_assignments (project_id, item_id, person_id, percent, updated_at, updated_by) VALUES (?, ?, ?, ?, ?, ?)
         ON CONFLICT (item_id, person_id) DO UPDATE SET percent = excluded.percent, updated_at = excluded.updated_at, updated_by = excluded.updated_by`,
        item.projectId, item.id, personId, percent, now, who,
      );
    }
    const summary = after.length === 0 ? `Affectations de ${item.ref} retirées` : `Affectations de ${item.ref} : ${text(after).join(', ')}`;
    // Des noms et des parts ; jamais un taux ni un coût.
    this.s.record({
      projectId: item.projectId,
      entityKind: 'resource_assignment',
      entityId: item.id,
      action: 'resources.assignment_set',
      changes: [{ field: 'assignments', before: text(before), after: text(after) }],
      data: { ref: item.ref, title: item.title, summary },
      ...(correlationId ? { correlationId } : {}),
    });
    return true;
  }

  /** Import (D-1525) : parts de plusieurs éléments d'un projet, la liste des personnes lue une seule fois (`ItemSharesPort`). */
  shareOut(projectId: string, wanted: ReadonlyMap<string, readonly { name: string; percent: number }[]>, correlationId: string): Map<string, SharesChange> {
    return this.replaceShares(projectId, correlationId, ({ people }) => {
      const idOf = new Map(people.map((p) => [normalizeName(p.name), p.id]));
      return new Map([...wanted].map(([itemId, shares]) => {
        const byPerson = new Map<string, number>();
        for (const { name, percent } of shares) {
          const id = idOf.get(normalizeName(name)) ?? '';
          byPerson.set(id, roundAmount((byPerson.get(id) ?? 0) + percent));
        }
        return [itemId, { parts: [...byPerson].map(([personId, percent]) => ({ personId, percent })) }];
      }));
    });
  }

  /** Annulation d'un import : parts d'avant remises, là où ce sont encore celles que l'import a écrites. */
  undoShares(projectId: string, changes: ReadonlyMap<string, SharesChange>, correlationId: string): void {
    this.replaceShares(projectId, correlationId, (dir) => {
      const resolve = this.resolver(dir, [...changes.values()].flatMap((c) => [...c.before, ...c.after]));
      // Une personne retirée de la liste depuis ne retrouve pas sa part : elle revient au responsable.
      const today = (parts: readonly StoredPart[]) => resolveParts(parts, resolve).flatMap((p) => (p.personId !== null && dir.people.some((x) => x.id === p.personId) ? [{ personId: p.personId, percent: p.percent }] : []));
      return new Map([...changes].map(([itemId, c]) => [itemId, { parts: today(c.before), only: today(c.after) }]));
    });
  }

  private replaceShares(
    projectId: string,
    correlationId: string,
    wantedOf: (dir: PeopleDirectory) => ReadonlyMap<string, { parts: StoredPart[]; only?: StoredPart[] }>,
  ): Map<string, SharesChange> {
    const dir = this.directory();
    this.reconcile(dir);
    const names = new Map(dir.people.map((p) => [p.id, normalizeName(p.name)]));
    const current = this.partsOf(projectId, this.resolver(dir));
    const keep = (parts: readonly StoredPart[]) => parts.map((p) => ({ ...p, nameKey: nameKeyOf(names.get(p.personId) ?? '') }));
    const key = (parts: readonly { personId: string | null; percent: number }[]) => parts.map((p) => `${p.personId} ${p.percent}`).sort().join('|');
    const done = new Map<string, SharesChange>();
    for (const [itemId, { parts, only }] of wantedOf(dir)) {
      const was = current.get(itemId) ?? [];
      if (only && key(only) !== key(was)) continue;
      const check = validateParts(parts, (id) => names.has(id));
      if (!check.ok) throw new PosError('VALIDATION', check.message);
      if (this.writeParts(this.s.items.get(itemId), was, check.parts, names, correlationId)) done.set(itemId, { before: keep(was.flatMap((p) => (p.personId !== null ? [{ personId: p.personId, percent: p.percent }] : []))), after: keep(check.parts) });
    }
    if (done.size) this.syncKnown(dir, this.resolver(dir));
    return done;
  }

  /* ------------------------------------------------------------------------------------------ Reprise (D-278, D-539) */

  /** Éléments ouverts du projet, et pour chacun les champs qui désignent la personne qui en a la charge. */
  private openItems(projectId: string): { item: Item; charge: string[] }[] {
    const def = this.s.projects.methodOf(this.s.projects.get(projectId));
    const workload = resolveFinanceConfig(def).config?.workload?.types ?? [];
    return this.s.items.list({ projectId }).flatMap((item) => {
      const category = stateCategory(def, item.typeKey, item.state);
      if (category === 'done' || category === 'cancelled') return [];
      const type = findType(def, item.typeKey);
      const keys = new Set([type?.roles?.assignee, workload.find((t) => t.typeKey === item.typeKey)?.resourceField]);
      return [{ item, charge: (type?.fields ?? []).filter((f) => f.type === 'person' && keys.has(f.key)).map((f) => f.key) }];
    });
  }

  /** Ce qui reste prévu au nom d'une personne : ses parts, et les champs où elle est désignée. */
  private plannedFor(projectId: string, personId: string, dir: PeopleDirectory) {
    const resolve = this.resolver(dir);
    const { canonical } = personResolver(dir);
    const name = normalizeName(dir.people.find((p) => p.id === personId)?.name ?? '');
    const rows = this.s.db.all<AssignmentRow>('SELECT project_id, item_id, person_id, percent FROM resources_assignments WHERE project_id = ?', projectId).filter((r) => (resolve(r.person_id) ?? r.person_id) === personId);
    const open = this.openItems(projectId);
    const ids = new Set(open.map(({ item }) => item.id));
    const named = (value: unknown): boolean => name !== '' && typeof value === 'string' && value.trim() !== '' && canonical(value) === name;
    return {
      parts: rows.filter((r) => ids.has(r.item_id)),
      items: open.flatMap(({ item, charge }) => {
        const keys = charge.filter((k) => named(item.fields[k]));
        return keys.length > 0 ? [{ item, keys }] : [];
      }),
    };
  }

  leftovers(projectId: string): LeftoverWork[] {
    this.s.projects.get(projectId);
    const without = this.s.service<TeamPeople>(TEAM_PEOPLE_SERVICE, () => NO_TEAM_PEOPLE).without(projectId);
    if (!without) return [];
    const dir = this.directory();
    return [...without]
      .map(([personId, member]): LeftoverWork => {
        const { parts, items } = this.plannedFor(projectId, personId, dir);
        return { personId, name: dir.people.find((p) => p.id === personId)?.name ?? member, assignments: new Set(parts.map((p) => p.item_id)).size, items: items.length };
      })
      .filter((w) => w.assignments + w.items > 0)
      .sort(byFrenchName);
  }

  takeOver(projectId: string, from: string, to: string): LeftoverWork[] {
    return this.s.tx(() => {
      const project = this.s.projects.get(projectId);
      this.s.projects.assertWritable(project);
      const dir = this.directory();
      const next = dir.people.find((p) => p.id === to);
      if (!next) throw new PosError('NOT_FOUND', UNKNOWN_PERSON, { id: to });
      if (from === to) throw new PosError('VALIDATION', 'Choisissez une autre personne que celle dont le travail est repris.');
      if (this.s.service<TeamPeople>(TEAM_PEOPLE_SERVICE, () => NO_TEAM_PEOPLE).without(projectId)?.has(to)) {
        throw new PosError('VALIDATION', `« ${next.name} » n’a pas accès à ce projet. Choisissez une autre personne, ou donnez-lui d’abord un accès.`);
      }
      this.reconcile(dir);
      const { parts, items } = this.plannedFor(projectId, from, dir);
      if (parts.length + items.length === 0) throw new PosError('NOT_FOUND', 'Il ne reste rien à reprendre : quelqu’un l’a peut-être déjà fait.');
      const name = normalizeName(next.name);
      this.giveParts(projectId, parts, to, name, dir.people.find((p) => p.id === from)?.name ?? REMOVED_PERSON_LABEL);
      for (const { item, keys } of items) this.s.items.update({ id: item.id, rev: item.rev, fields: Object.fromEntries(keys.map((k) => [k, name])) });
      this.syncKnown(dir, this.resolver(dir));
      return this.leftovers(projectId);
    });
  }

  /** Ces parts passent à `to`, ajoutées à celle que cette personne avait déjà sur l'élément. */
  private giveParts(projectId: string, parts: readonly AssignmentRow[], to: string, name: string, before: string): void {
    const [now, who] = [this.s.now(), this.s.actor.name];
    for (const p of parts) {
      this.s.db.run('DELETE FROM resources_assignments WHERE item_id = ? AND person_id = ?', p.item_id, p.person_id);
      const own = this.s.db.get<{ percent: number }>('SELECT percent FROM resources_assignments WHERE item_id = ? AND person_id = ?', p.item_id, to);
      const percent = Math.min(100, roundAmount((own?.percent ?? 0) + p.percent));
      this.s.db.run(
        `INSERT INTO resources_assignments (project_id, item_id, person_id, percent, updated_at, updated_by) VALUES (?, ?, ?, ?, ?, ?)
         ON CONFLICT (item_id, person_id) DO UPDATE SET percent = excluded.percent, updated_at = excluded.updated_at, updated_by = excluded.updated_by`,
        projectId, p.item_id, to, percent, now, who,
      );
    }
    for (const itemId of new Set(parts.map((p) => p.item_id))) {
      const { ref, title } = this.s.items.get(itemId);
      this.s.record({ projectId, entityKind: 'resource_assignment', entityId: itemId, action: 'resources.taken_over', changes: [], data: { ref, title, summary: `Affectation de ${ref} reprise par ${name} (avant : ${normalizeName(before)})` } });
    }
  }

  /** Parts d'une personne, celles des fiches qu'elle a absorbées comprises, éléments à la corbeille compris : restaurés, ils citent la même personne. */
  private partsHeldBy(personId: string, dir: PeopleDirectory): (AssignmentRow & { deleted: number })[] {
    const resolve = this.resolver(dir);
    return this.s.db
      .all<AssignmentRow & { deleted: number }>('SELECT a.project_id, a.item_id, a.person_id, a.percent, i.deleted_at IS NOT NULL AS deleted FROM resources_assignments a JOIN items i ON i.id = a.item_id')
      .filter((r) => (resolve(r.person_id) ?? r.person_id) === personId);
  }

  /** D-730 : nombre de parts d'une personne, par projet. */
  assignmentsOf(personId: string): Map<string, { all: number; live: number }> {
    const out = new Map<string, { all: number; live: number }>();
    for (const r of this.partsHeldBy(personId, this.directory())) {
      const n = out.get(r.project_id) ?? { all: 0, live: 0 };
      out.set(r.project_id, { all: n.all + 1, live: n.live + (r.deleted ? 0 : 1) });
    }
    return out;
  }

  /** D-730 : un profil est confié à une personne ; ses parts la suivent, éléments terminés compris. Dans la transaction de l'appelant. */
  handOver(projectId: string, from: string, to: string): number {
    const dir = this.directory();
    this.reconcile(dir);
    const parts = this.partsHeldBy(from, dir).filter((r) => r.project_id === projectId);
    const nameOf = (id: string) => dir.people.find((p) => p.id === id)?.name ?? REMOVED_PERSON_LABEL;
    this.giveParts(projectId, parts, to, normalizeName(nameOf(to)), nameOf(from));
    this.syncKnown(dir, this.resolver(dir));
    return parts.length;
  }
}
