/**
 * Service des ressources (BAO-5 ; UC-18) : taux des personnes, affectations des éléments à plusieurs personnes, coût prévu.
 *
 * **Droits** (données personnelles) : le taux d'une personne et tout coût (par personne, par élément, total d'un projet — un coût
 * divisé par une charge donne un taux) ne sont rendus qu'à un compte qui a le droit d'écrire les taux **sur l'espace**
 * (`resources.setRate`), jugé par une décision à blanc, sans trace (`rateAccess`, comme `workcal/service.ts`). Tout autre compte
 * reçoit `rateAccess: false`, `rates: null`, `cost: null` : jamais un refus, donc rien au Journal. Les éléments et les
 * affectations rendus sont les seuls que le compte lit (décision à blanc `projects.get` puis `items.get`, élément par élément).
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
 * aucun n'est appliqué tant qu'un seul n'est pas choisi). Le taux d'une personne **retirée** de la liste n'est ni rendu ni appliqué,
 * et **n'est pas effacé** : aucune écriture du module n'efface un taux sans un geste de qui a le droit des taux (question 5 de la
 * fiche, non tranchée). Les lectures font la même résolution sans rien écrire (`personIdResolver`).
 */
import { createHash } from 'node:crypto';
import { PosError } from '../../../core/contracts/errors';
import type { Item, Project } from '../../../core/contracts/entities';
import type { FinanceConfigState, WorkloadPeriodKind } from '../../../core/contracts/api/finance';
import type { AssignmentPart, PersonAssignment, PersonCapacity, PersonLoad, PersonProject, PersonRate, ProjectResources, ResourceCard, ResourceItem } from '../../../core/contracts/api/resources';
import type { MethodDefinition } from '../../../core/contracts/method';
import { newId } from '../../../core/domain/ids';
import { projectWriteRefusal } from '../../../core/domain/project-trash';
import { findType, stateCategory } from '../../../core/domain/method-model';
import { normalizeName } from '../../../core/domain/workcal-resolve';
import { formatAmount, resolveFinanceConfig, roundAmount } from '../../../core/finance';
import { NO_PEOPLE_SOURCE, PEOPLE_DIRECTORY_SERVICE, type PeopleDirectory, type PeopleDirectorySource } from '../../../core/people';
import { NO_ASSIGNMENTS, personIdResolver, type StoredPersonCapacity, REMOVED_PERSON_LABEL, resolveParts, restOf, validateParts, type KnownPerson, type StoredPart, type StoredRate, type StoredRatesView, type WorkloadAssignments, type WorkloadPart } from '../../../core/resources';
import { budgetCurrencyOf, computeResourceCost, rateContextOf, type CostParts } from '../../../core/resources/cost';
import type { ServiceOperationKind } from '../../workspace/call-context';
import type { WorkspaceSession } from '../../workspace/session';
import type { ServiceWriteTarget } from '../types';

interface RateRow {
  person_id: string;
  amount: number;
  currency: string;
  unit: string;
  updated_at: string;
  updated_by: string;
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

/** Nature de l'opération déclarée à la décision d'accès (décision à blanc, sans trace). */
const RESOURCES_DECISION = 'resources' as string as ServiceOperationKind;
const UNKNOWN_PERSON = 'Cette personne n’est plus dans la liste des personnes : rouvrez l’onglet et recommencez.';
const UNKNOWN_ITEM = 'Élément introuvable dans ce projet.';

/** Empreinte du nom d'une personne (espaces de bord retirés) : un condensat tronqué, jamais le nom. */
export const nameKeyOf = (name: string): string => createHash('sha256').update(normalizeName(name)).digest('hex').slice(0, 32);

const byFrenchName = (a: { name: string }, b: { name: string }): number => a.name.localeCompare(b.name, 'fr') || (a.name < b.name ? -1 : a.name > b.name ? 1 : 0);
const percentText = (p: { name: string | null; percent: number }): string => `${p.name ?? REMOVED_PERSON_LABEL} ${formatAmount(p.percent)} %`;

export class ResourcesService {
  constructor(private readonly s: WorkspaceSession) {}

  /* ------------------------------------------------------------------------------------------ Droits (décisions à blanc) */

  /** Ce que la décision d'accès répondrait à ce compte, **sans trace** ; une décision qui échoue vaut un refus. Espace individuel : oui. */
  private may(method: string, target: ServiceWriteTarget): boolean {
    try {
      const actor = this.s.actor;
      const operation = { kind: RESOURCES_DECISION, operationId: this.s.callInfo().operationId ?? newId(), accountId: actor.id, accountName: actor.name };
      return this.s.checkServiceWrite({ operation, action: 'update', method, target }).allowed;
    } catch {
      return false;
    }
  }

  /** Ce compte lit-il les taux et les coûts ? Le droit d'écrire les taux **sur l'espace** : un responsable limité à un projet ne l'a pas. */
  rateAccess(): boolean {
    return this.may('resources.setRate', { projectId: null });
  }

  /** Éléments des types qui portent une charge (non supprimés), que le compte lit : tous s'il lit tout le projet, sinon un par un. */
  private readItems(project: Project, state: FinanceConfigState): Item[] {
    const typeKeys = (state.config?.workload?.types ?? []).map((t) => t.typeKey);
    if (typeKeys.length === 0) return [];
    const items = this.s.items.list({ projectId: project.id, typeKeys });
    if (this.may('items.get', { projectId: project.id })) return items;
    return items.filter((i) => this.may('items.get', { projectId: project.id, typeKey: i.typeKey, objectId: i.id, subject: { title: i.title, state: i.state, fields: i.fields } }));
  }

  /* ------------------------------------------------------------------------------------------ Lectures des tables */

  private directory(): PeopleDirectory {
    return this.s.service<PeopleDirectorySource>(PEOPLE_DIRECTORY_SERVICE, () => NO_PEOPLE_SOURCE).directory();
  }

  private resolver(dir: PeopleDirectory): (personId: string) => string | null {
    const known = this.s.db.all<{ person_id: string; name_key: string }>('SELECT person_id, name_key FROM resources_known_people').map((k): KnownPerson => ({ personId: k.person_id, nameKey: k.name_key }));
    return personIdResolver(dir, known, nameKeyOf);
  }

  private rateRows(): RateRow[] {
    return this.s.db.all<RateRow>('SELECT person_id, amount, currency, unit, updated_at, updated_by FROM resources_rates ORDER BY updated_at, person_id');
  }

  /** Taux par personne d'aujourd'hui (une personne absorbée suit la personne gardée ; une personne retirée n'a plus de taux). */
  private ratesByPerson(resolve: (id: string) => string | null): Map<string, RateRow[]> {
    const out = new Map<string, RateRow[]>();
    for (const r of this.rateRows()) {
      const id = resolve(r.person_id);
      if (id !== null) out.set(id, [...(out.get(id) ?? []), r]);
    }
    return out;
  }

  /** Taux par personne d'aujourd'hui, à plat (forme des aides pures). */
  private static storedOf(rates: ReadonlyMap<string, readonly RateRow[]>): StoredRate[] {
    return [...rates].flatMap(([personId, rows]) => rows.map((r) => ({ personId, amount: r.amount, currency: r.currency, unit: r.unit })));
  }

  private static toPersonRate(personId: string, rows: readonly RateRow[]): PersonRate {
    return {
      personId,
      entries: rows.map((r) => ({ sourcePersonId: r.person_id, amount: r.amount, currency: r.currency, unit: r.unit, updatedAt: r.updated_at, updatedBy: r.updated_by })),
      conflict: rows.length > 1,
    };
  }

  /**
   * Le projet se modifie-t-il encore ? Non s'il est clôturé, archivé, à la corbeille ou introuvable (`projectWriteRefusal`, la règle
   * d'`assertWritable` ; comme le port de la fusion des temps, D4 point 3). Lecture seule, sans erreur. Ne sert qu'à `reconcile`.
   */
  private modifiable(projectId: string): boolean {
    const row = this.s.db.get<{ status: Project['status']; deleted_at: string | null }>('SELECT status, deleted_at FROM projects WHERE id = ?', projectId);
    return !!row && projectWriteRefusal({ status: row.status, deletedAt: row.deleted_at }) === null;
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
   * ni taux ni coût. Le consommateur ne compte que les éléments qu'il a (éléments supprimés ignorés) et, en lecture partielle, ceux
   * que le compte lit. Jamais d'erreur : illisibles, aucune affectation (la charge reste celle d'avant).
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
   * Les mêmes affectations, rendues seulement au compte qui lit « Budget et charge » du projet (`resources.project` : la décision d'un
   * appel direct, à blanc, sans trace) ; sinon aucune (D-267, question 6 : charge partagée du portefeuille).
   */
  readableWorkloadAssignments(projectId: string): WorkloadAssignments {
    return this.may('resources.project', { projectId }) ? this.workloadAssignments(projectId) : NO_ASSIGNMENTS;
  }

  /**
   * Lecteur interne des taux enregistrés (clé `RESOURCE_RATES_SERVICE`, D-274, S1-D1), pour le réalisé valorisé (BAO-4, source S1).
   * Taux : la résolution de ce module (`resolver`), **pour les taux seulement** (absorbée → gardée ; retirée : absente), par la même lecture
   * que l'API (`rateRows`, `ratesByPerson`). Personnes des temps : `resolvePerson` rend une personne de la liste d'aujourd'hui, sinon
   * `null` — jamais l'empreinte (règle D4 : les temps d'une personne absorbée suivent par le port de la fusion, ou restent sans taux).
   * **Aucun contrôle de droit** ici, aucun refus inscrit, aucun événement, rien d'écrit : seul le consommateur filtre. Erreur : `null`.
   */
  storedRates(): StoredRatesView | null {
    try {
      const dir = this.directory();
      const rates = ResourcesService.storedOf(this.ratesByPerson(this.resolver(dir)));
      const listed = new Set(dir.people.map((p) => p.id));
      return { rates, resolvePerson: (personId) => (listed.has(personId) ? personId : null) };
    } catch {
      return null;
    }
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

  /** Coût d'un projet sur des éléments donnés : aide pure ; **à ne rendre qu'avec le droit du taux**. */
  private costOf(def: MethodDefinition, state: FinanceConfigState, items: readonly Item[], dir: PeopleDirectory, parts: CostParts, rates: ReadonlyMap<string, readonly RateRow[]>) {
    return computeResourceCost(def, state, items, { people: dir, parts, rates: ResourcesService.storedOf(rates) });
  }

  project(projectId: string): ProjectResources {
    const project = this.s.projects.get(projectId);
    const def = this.s.projects.methodOf(project);
    const state = resolveFinanceConfig(def);
    const ctx = rateContextOf(state);
    const dir = this.directory();
    const resolve = this.resolver(dir);
    const names = new Map(dir.people.map((p) => [p.id, normalizeName(p.name)]));
    // La liste des personnes à affecter n'est rendue qu'à qui lit la liste (`people.list`) ; les parts déjà posées gardent leur nom.
    const people = this.may('people.list', { projectId: null }) ? dir.people.map((p) => ({ personId: p.id, name: normalizeName(p.name) })).sort(byFrenchName) : [];
    const rateAccess = this.rateAccess();
    const byPerson = rateAccess ? this.ratesByPerson(resolve) : null;
    const rates = byPerson ? [...byPerson].map(([id, rows]) => ResourcesService.toPersonRate(id, rows)).sort((a, b) => (names.get(a.personId) ?? '').localeCompare(names.get(b.personId) ?? '', 'fr')) : null;
    if (!ctx) return { configured: false, unit: '', currency: budgetCurrencyOf(state), items: [], people, loads: [], rateAccess, rates, cost: null };
    const read = this.readItems(project, state);
    const parts = this.partsOf(projectId, resolve);
    const items = read.filter((i) => stateCategory(def, i.typeKey, i.state) !== 'cancelled').map((i) => ResourcesService.resourceItem(def, state, i, parts.get(i.id) ?? [], names));
    // Un seul calcul de la charge, celui du coût (`computeResourceCost`). Sans le droit du taux, il est fait **sans aucun taux** et
    // seule la charge par personne en est gardée : trois champs recopiés un par un, jamais un coût ni une « charge sans taux ».
    const computed = this.costOf(def, state, read, dir, parts, byPerson ?? new Map());
    const loads = computed.people.map((p): PersonLoad => ({ personId: p.personId, name: p.name, load: p.load }));
    return {
      configured: true,
      unit: ctx.unit,
      currency: ctx.currency,
      items,
      people,
      loads,
      rateAccess,
      rates,
      // Tout coût suit le droit du taux : par personne, par élément (terminés compris) et total du projet.
      cost: byPerson ? computed : null,
    };
  }

  person(personId: string): ResourceCard {
    const dir = this.directory();
    const entry = dir.people.find((p) => p.id === personId);
    if (!entry) throw new PosError('NOT_FOUND', UNKNOWN_PERSON, { id: personId });
    const name = normalizeName(entry.name);
    const resolve = this.resolver(dir);
    const rateAccess = this.rateAccess();
    const byPerson = this.ratesByPerson(resolve);
    // Autres écritures et compte lié : seulement pour qui lit la liste des personnes.
    const listed = this.may('people.list', { projectId: null });
    const projects: PersonProject[] = [];
    // Projets en cours ou clos seulement : ni la corbeille (écartée par `list`), ni les archives.
    for (const summary of this.s.projects.list()) {
      if (summary.deletedAt || summary.status === 'archived') continue;
      if (!this.may('projects.get', { projectId: summary.id })) continue;
      const project = this.s.projects.get(summary.id);
      const def = this.s.projects.methodOf(project);
      const state = resolveFinanceConfig(def);
      const ctx = rateContextOf(state);
      if (!ctx) continue;
      const parts = this.partsOf(project.id, resolve);
      const read = this.readItems(project, state);
      const cost = this.costOf(def, state, read, dir, parts, byPerson);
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
        cost: rateAccess ? { cost: line?.cost ?? 0, unratedLoad: line?.unratedLoad ?? 0, rateNote: line?.notApplied?.text ?? null } : null,
      });
    }
    return {
      person: { id: entry.id, name, aliases: listed ? entry.aliases.map(normalizeName) : [], accountId: listed ? entry.accountId : null },
      rateAccess,
      rate: rateAccess ? ResourcesService.toPersonRate(personId, byPerson.get(personId) ?? []) : null,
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
 *   - taux d'une personne retirée de la liste : **gardé tel quel** (ni rendu ni appliqué ; jamais effacé ici — question 5) ;
   *   - affectation d'une personne retirée : gardée, dite « personne retirée de la liste » à l'écran.
   */
  private reconcile(dir: PeopleDirectory): void {
    const db = this.s.db;
    const resolve = this.resolver(dir);
    const listed = new Set(dir.people.map((p) => p.id));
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
      const own = db.get<{ n: number }>('SELECT 1 AS n FROM resources_capacities WHERE person_id = ? AND unit = ? AND period = ?', kept, c.unit, c.period);
      if (!own) db.run('UPDATE resources_capacities SET person_id = ? WHERE person_id = ? AND unit = ? AND period = ?', kept, c.person_id, c.unit, c.period);
    }
    this.syncKnown(dir, resolve);
  }

  /**
   * Empreintes à jour : une ligne par personne qui a un taux, une affectation ou une capacité et que la liste connaît encore (elle-même, ou la
   * personne qui l'a absorbée) ; l'empreinte d'une personne de la liste est celle de son nom d'aujourd'hui. Les autres sont retirées.
   */
  private syncKnown(dir: PeopleDirectory, resolve: (id: string) => string | null): void {
    const db = this.s.db;
    const names = new Map(dir.people.map((p) => [p.id, p.name]));
    const used = new Set(
      db.all<{ person_id: string }>('SELECT person_id FROM resources_rates UNION SELECT person_id FROM resources_assignments UNION SELECT person_id FROM resources_capacities').map((r) => r.person_id),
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
   * deux, saisir (ou reprendre) un taux est le choix explicite d'un seul. Droit : `resources.setRate` sur l'espace (catalogue,
   * décidé par le contrôle d'accès avant l'appel). Journal : qui, pour qui — jamais le montant, ni avant ni après.
   */
  setRate(personId: string, amount: number | null, currency: string, unit: string): PersonRate {
    return this.s.tx(() => {
      const dir = this.directory();
      const person = dir.people.find((p) => p.id === personId);
      if (!person) throw new PosError('NOT_FOUND', UNKNOWN_PERSON, { id: personId });
      this.reconcile(dir);
      const resolve = this.resolver(dir);
      const before = this.ratesByPerson(resolve).get(personId) ?? [];
      const same = before.length === 1 && amount !== null && before[0]!.amount === amount && before[0]!.currency === currency && before[0]!.unit === unit;
      if (same || (amount === null && before.length === 0)) return ResourcesService.toPersonRate(personId, before);
      for (const r of before) this.s.db.run('DELETE FROM resources_rates WHERE person_id = ?', r.person_id);
      if (amount !== null) {
        this.s.db.run('INSERT INTO resources_rates (person_id, amount, currency, unit, updated_at, updated_by) VALUES (?, ?, ?, ?, ?, ?)', personId, amount, currency, unit, this.s.now(), this.s.actor.name);
      }
      this.syncKnown(dir, this.resolver(dir));
      const name = normalizeName(person.name);
      const summary = amount === null ? `Taux de ${name} retiré` : before.length > 1 ? `Taux de ${name} choisi (un seul taux après une fusion)` : before.length === 1 ? `Taux de ${name} modifié` : `Taux de ${name} saisi`;
      // Aucun champ `changes`, aucun montant : l'événement dit qui et pour qui, rien d'autre.
      this.s.record({ projectId: null, entityKind: 'resource_rate', entityId: personId, action: 'resources.rate_set', changes: [], data: { summary, person: name } });
      return ResourcesService.toPersonRate(personId, this.ratesByPerson(this.resolver(dir)).get(personId) ?? []);
    });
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
   * (`assertWritable`), élément absent du projet, supprimé ou que le compte ne lit pas (même message : rien n'est appris), type qui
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
      if (!item || !this.may('items.get', { projectId, typeKey: item.typeKey, objectId: item.id, subject: { title: item.title, state: item.state, fields: item.fields } })) {
        throw new PosError('NOT_FOUND', UNKNOWN_ITEM);
      }
      if (!types.includes(item.typeKey)) throw new PosError('VALIDATION', 'Cet élément n’est pas d’un type qui porte une charge : on ne lui affecte personne.');
      const dir = this.directory();
      this.reconcile(dir);
      const names = new Map(dir.people.map((p) => [p.id, normalizeName(p.name)]));
      const check = validateParts(wanted, (id) => names.has(id));
      if (!check.ok) throw new PosError('VALIDATION', check.message);
      const resolve = this.resolver(dir);
      const before = (this.partsOf(projectId, resolve).get(itemId) ?? []).map((p) => ({ name: p.personId !== null ? names.get(p.personId) ?? null : null, percent: p.percent }));
      const after = check.parts.map((p) => ({ name: names.get(p.personId)!, percent: p.percent }));
      const text = (list: readonly { name: string | null; percent: number }[]) => list.map(percentText);
      // « Rien n'a changé » ne dépend pas de l'ordre des parts (reçu : celui de la saisie ; lu : par part décroissante).
      const same = (list: readonly { name: string | null; percent: number }[]) => JSON.stringify(text(list).sort());
      if (same(before) !== same(after)) {
        const now = this.s.now();
        const who = this.s.actor.name;
        this.s.db.run('DELETE FROM resources_assignments WHERE item_id = ?', itemId);
        for (const p of check.parts) {
          this.s.db.run('INSERT INTO resources_assignments (project_id, item_id, person_id, percent, updated_at, updated_by) VALUES (?, ?, ?, ?, ?, ?)', projectId, itemId, p.personId, p.percent, now, who);
        }
        this.syncKnown(dir, this.resolver(dir));
        const summary = after.length === 0 ? `Affectations de ${item.ref} retirées` : `Affectations de ${item.ref} : ${text(after).join(', ')}`;
        // Des noms et des parts ; jamais un taux ni un coût.
        this.s.record({
          projectId,
          entityKind: 'resource_assignment',
          entityId: itemId,
          action: 'resources.assignment_set',
          changes: [{ field: 'assignments', before: text(before), after: text(after) }],
          data: { ref: item.ref, title: item.title, summary },
        });
      }
      return ResourcesService.resourceItem(def, state, item, this.partsOf(projectId, this.resolver(dir)).get(itemId) ?? [], names);
    });
  }
}
