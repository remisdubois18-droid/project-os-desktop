/**
 * Service des temps passés (BAO-4, UC-18). La personne du poste saisit pour toute personne de la liste.
 * Élément inconnu, supprimé ou d'un autre projet : le même refus (`UNKNOWN_ITEM`). Journal : une ligne par enregistrement, qui dit pour
 * qui, jamais le jour, la quantité ni la note. La note ne sort que par `week`. Aucune surveillance.
 */
import type {
  TimesheetPerson,
  TimesheetReviewPeriodRow,
  TimesheetReviewSettings,
  TimesheetSummary,
  TimesheetSummaryRow,
  TimesheetWeek,
  TimesheetWriteResult,
} from '../../../core/contracts/api/timesheets';
import type { WorkloadConfig } from '../../../core/contracts/api/finance';
import type { Item, Project } from '../../../core/contracts/entities';
import { PosError } from '../../../core/contracts/errors';
import type { MethodDefinition } from '../../../core/contracts/method';
import { formatDateFr, toIsoDate } from '../../../core/domain/dates';
import { findType, stateCategory } from '../../../core/domain/method-model';
import { projectWriteRefusal } from '../../../core/domain/project-trash';
import { hasTeamRight } from '../../../core/domain/project-writable';
import { normalizeName } from '../../../core/domain/workcal-resolve';
import { formatAmount, roundAmount } from '../../../core/finance/format';
import { resolveFinanceConfig } from '../../../core/finance/config';
import { NO_PEOPLE_SOURCE, PEOPLE_DIRECTORY_SERVICE, keeperOf, personResolver, selfEntryOf, type PeopleDirectory, type PeopleDirectorySource, type PersonEntry, type PersonResolver } from '../../../core/people';
import { NO_ASSIGNMENTS_SOURCE, NO_RATES_SOURCE, RESOURCE_ASSIGNMENTS_SERVICE, RESOURCE_RATES_SERVICE, type ResourceAssignmentsSource, type ResourceRatesSource } from '../../../core/resources';
import { rateContextOf } from '../../../core/resources/cost';
import {
  cleanNote,
  cleanReason,
  DEFAULT_REVIEW,
  joinNotes,
  lockingVisa,
  lockMessage,
  NOTE_NEEDS_TIME,
  overlaps,
  periodBounds,
  plannedByPerson,
  reviewEventSummary,
  reviewState,
  type PeriodRange,
  type ReviewMode,
  type ReviewPeriod,
  remainingByItem,
  summarize,
  TIMESHEET_EVENT_KIND,
  cellChangedText,
  TIMESHEET_REMAINING_EVENT_KIND,
  UNKNOWN_ITEM,
  UNKNOWN_PROJECT,
  weekDays,
  type RemainingEstimate,
  type TimeEntry,
  type ValuedByItem,
  type ValuedInput,
  type ValuedItemActual,
  valueActuals,
  type WorkloadRemaining,
  type TimeCellNow,
} from '../../../core/timesheets';
import type { WorkspaceSession } from '../../workspace/session';
import { sha256 } from '../../util/hash';
import { readJson } from '../../util/json';
import { readRow, type ReadRow } from './reads';

/** R-c : une ligne de `timesheets_visas`. */
interface VisaRow {
  project_id: string;
  person_id: string;
  period_start: string;
  period_end: string;
  state: 'approved' | 'refused';
  reason: string | null;
  created_at: string;
  created_by: string;
  /** JSON : élément → empreinte des temps que l'auteur voyait (`coverOf`) ; `null` : visa d'avant, qui vaut tel quel. */
  covered: string | null;
}
const VISA_COLUMNS = 'project_id, person_id, period_start, period_end, state, reason, created_at, created_by, covered';

interface EntryRow {
  item_id: string;
  person_id: string;
  day: string;
  quantity: number;
  unit: string;
}

/** Ligne de la grille avec sa note (R-b) : lue **seulement** pour la grille, jamais pour un total, le tableau ou la charge. */
interface NotedRow extends EntryRow {
  note: string | null;
}

interface RemainingRow {
  item_id: string;
  remaining: number;
  unit: string;
  updated_at: string;
  updated_by: string;
}

/** Une case à écrire : `null` ou 0 retire le temps (et sa note). `expected` : voir le contrat. `note` (R-b) : absente, inchangée ; `null`, retirée. */
export interface CellInput {
  itemId: string;
  day: string;
  quantity: number | null;
  expected?: number | null | undefined;
  note?: string | null | undefined;
}

interface Scope {
  project: Project;
  def: MethodDefinition;
  workload: WorkloadConfig | null;
  /** Éléments vivants du projet, de ces types seulement s'ils sont donnés ; lus à la demande, une fois par appel. */
  items: (typeKeys?: string[]) => Item[];
}

const unknownItem = (): PosError => new PosError('NOT_FOUND', UNKNOWN_ITEM);
const unknownProject = (): PosError => new PosError('NOT_FOUND', UNKNOWN_PROJECT);
const NOT_CONFIGURED = 'La méthode de ce projet ne configure pas la charge : aucun temps ne se saisit.';
const NO_PERSON =
  'Aucune fiche de la liste des personnes n’est marquée « moi » ni ne porte le nom de votre profil. Inscrivez-vous dans cette liste, ou choisissez la personne dont vous saisissez les temps.';

/** Identifiants sous lesquels les temps d'une personne sont écrits : le sien, et ceux des fiches que cette liste a fusionnées dans la sienne. */
const idsOf = (p: PersonEntry): string[] => [p.id, ...(p.absorbed ?? [])];
const toEntry = (r: EntryRow): TimeEntry => ({ itemId: r.item_id, personId: r.person_id, day: r.day, quantity: r.quantity, unit: r.unit });
const toEstimate = (r: RemainingRow): RemainingEstimate => ({ itemId: r.item_id, remaining: r.remaining, unit: r.unit, estimatedAt: r.updated_at, estimatedBy: r.updated_by });
/** Même ordre que `localeCompare(…, 'fr', { numeric: true })`, collateur créé une fois. */
const BY_REF = new Intl.Collator('fr', { numeric: true });
const byName = (a: TimesheetPerson, b: TimesheetPerson): number => a.name.localeCompare(b.name, 'fr') || (a.id < b.id ? -1 : 1);

export class TimesheetsService {
  constructor(private readonly s: WorkspaceSession) {}

  private directory(): PeopleDirectory {
    return this.s.service<PeopleDirectorySource>(PEOPLE_DIRECTORY_SERVICE, () => NO_PEOPLE_SOURCE).directory();
  }

  private selfOf(dir: PeopleDirectory): PersonEntry | null {
    return selfEntryOf(dir.people, this.s.actor.name);
  }

  /** Projet et ses éléments vivants. Un élément dont les champs ne se relisent plus est écarté sans bloquer les autres (même règle que `readRow`). */
  private scope(projectId: string): Scope {
    const row = this.s.db.get<{ deleted_at: string | null }>('SELECT deleted_at FROM projects WHERE id = ?', projectId);
    if (!row || row.deleted_at) throw unknownProject();
    const project = this.s.projects.get(projectId);
    const def = this.s.projects.methodOf(project);
    const items = (typeKeys?: string[]): Item[] => {
      const damaged = new Set(
        this.s.db
          .all<{ id: string }>(
            `SELECT id FROM items WHERE project_id = ? AND deleted_at IS NULL AND CASE WHEN fields IS NULL THEN 0 WHEN json_valid(fields) THEN json_type(fields) <> 'object' ELSE 1 END`,
            projectId,
          )
          .map((x) => x.id),
      );
      return this.s.items.listReadable({ projectId, typeKeys }).filter((i) => !damaged.has(i.id));
    };
    return { project, def, workload: resolveFinanceConfig(def).config?.workload ?? null, items };
  }

  /** L'élément visé par une écriture, relu **avant tout** : inconnu, supprimé ou d'un autre projet, même refus. */
  private target(projectId: string, itemId: string): ReadRow {
    const r = readRow(this.s, itemId);
    if (!r || r.deleted || r.projectId !== projectId) throw unknownItem();
    return r;
  }

  /** Projet d'une écriture : modifiable (ni supprimé, ni clôturé, ni archivé, ni prêté sans accord), charge configurée. */
  private writable(projectId: string): { project: Project; def: MethodDefinition; workload: WorkloadConfig } {
    const project = this.s.projects.get(projectId);
    this.s.projects.assertWritable(project);
    const def = this.s.projects.methodOf(project);
    const workload = resolveFinanceConfig(def).config?.workload;
    if (!workload) throw new PosError('VALIDATION', NOT_CONFIGURED);
    return { project, def, workload };
  }

  /** Nom canonique de la personne en charge de l'élément (champ de ressource du bloc `workload`, résolu par la liste : nom ou alias) ; `null` : aucune. */
  private chargeName(def: MethodDefinition, workload: WorkloadConfig, item: Pick<Item, 'typeKey' | 'fields'>, people: PersonResolver): string | null {
    const cfg = workload.types.find((t) => t.typeKey === item.typeKey);
    const key = cfg?.resourceField ?? findType(def, item.typeKey)?.roles?.assignee;
    const value = key ? item.fields[key] : null;
    if (typeof value !== 'string' || normalizeName(value) === '') return null;
    return people.canonical(value);
  }

  /** Cette personne est-elle en charge de l'élément ? */
  private inCharge(def: MethodDefinition, workload: WorkloadConfig, item: Pick<Item, 'typeKey' | 'fields'>, self: PersonEntry | null, people: PersonResolver): boolean {
    if (!self) return false;
    return this.chargeName(def, workload, item, people) === normalizeName(self.name);
  }

  /** La personne de la liste en charge de l'élément ; `null` : aucune, ou un nom hors liste. */
  private ownerOf(def: MethodDefinition, workload: WorkloadConfig, item: Pick<Item, 'typeKey' | 'fields'>, dir: PeopleDirectory): PersonEntry | null {
    const name = this.chargeName(def, workload, item, personResolver(dir));
    return name === null ? null : dir.people.find((p) => normalizeName(p.name) === name) ?? null;
  }

  /** Jour **local** du poste (comme les réunions et les rapports) : départ du reste à faire (R-a) et jour de référence de « À replanifier » (R-d). */
  private today(): string {
    return toIsoDate(new Date(this.s.now()));
  }

  /** Éléments qui ont des sous-éléments, comme `items.setProgress` les compte. */
  private parentsOf(projectId: string): Set<string> {
    return new Set(this.s.db.all<{ id: string }>('SELECT DISTINCT parent_id AS id FROM items WHERE project_id = ? AND parent_id IS NOT NULL AND deleted_at IS NULL', projectId).map((r) => r.id));
  }

  /**
   * Étape 2 — restes à faire connus du projet pour la **charge** (clé `TIMESHEETS_REMAINING_SERVICE`, lue par `finance.workload`) : par élément ouvert qui a des temps comptés ou un reste réestimé, son reste
   * (`remainingByItem`, même calcul que le tableau), et le jour **local** du poste (comme les réunions et les rapports). Des nombres par élément, rien d'autre : ni personne, ni
   * jour, ni quantité saisie. Appelé par des services du serveur seulement, jamais par une méthode de l'API. Jamais d'erreur : `null`.
   */
  remainingForWorkload(projectId: string): WorkloadRemaining | null {
    try {
      const project = this.s.projects.get(projectId);
      const def = this.s.projects.methodOf(project);
      const workload = resolveFinanceConfig(def).config?.workload;
      if (!workload) return null;
      const entries = this.s.db.all<EntryRow>('SELECT item_id, person_id, day, quantity, unit FROM timesheets_entries WHERE project_id = ?', projectId).map(toEntry);
      const estimates = this.s.db.all<RemainingRow>('SELECT item_id, remaining, unit, updated_at, updated_by FROM timesheets_remaining WHERE project_id = ?', projectId).map(toEstimate);
      const started = this.s.db.all<{ id: string }>('SELECT id FROM items WHERE project_id = ? AND deleted_at IS NULL AND percent_complete > 0', projectId).map((r) => r.id);
      const ids = [...new Set([...entries.map((e) => e.itemId), ...estimates.map((e) => e.itemId), ...started])];
      // Seuls les éléments qui portent un temps, une réestimation ou un avancement (D-1365) sont chargés (éléments supprimés écartés par `summarize`).
      const items = ids.length > 0 ? this.s.items.listReadable({ projectId, ids }) : [];
      return { asOf: this.today(), byItem: remainingByItem(summarize(def, workload, items, entries, estimates, this.parentsOf(projectId)).rows) };
    } catch {
      return null;
    }
  }

  /**
   * D-274 — source S1 du **réalisé valorisé par élément** (clé `TIMESHEETS_VALUED_SERVICE`), pour la valeur acquise (BAO-24 étape 2a) :
   * par élément et par jour jusqu'à `until` inclus, le coût des temps qui ont un taux appliqué. Le calcul est **celui de `valueActuals`**
   * (taux choisi par `chooseRate`, unité de la méthode, devise du budget, arrondi), appelé par élément au pas du jour, jamais recopié
   * (CH-12) ; la quantité sans taux et les temps d'une autre unité sont ceux de `valueActuals` sur l'ensemble des temps comptés.
   * Personnes : un temps suit la personne gardée depuis la fusion (port D4) ; une personne qui n'est plus dans la liste n'a aucun taux.
   * Éléments : seuls les éléments vivants du projet (élément à la corbeille écarté) ; rien d'un autre élément n'entre, même dans
   * `unratedQuantity`. Un jour n'apparaît que s'il porte un temps qui a un taux appliqué ; un élément sans
   * aucun tel temps est absent. Jamais appelé par une méthode de l'API. Jamais d'erreur : projet inconnu ou à la corbeille, charge non configurée, aucun lecteur des taux : `null`.
   */
  valuedForEarnedValue(projectId: string, options: { until: string }): ValuedByItem | null {
    try {
      const row = this.s.db.get<{ deleted_at: string | null }>('SELECT deleted_at FROM projects WHERE id = ?', projectId);
      if (!row || row.deleted_at) return null;
      const context = rateContextOf(resolveFinanceConfig(this.s.projects.methodOf(this.s.projects.get(projectId))));
      if (!context) return null;
      const view = this.s.service<ResourceRatesSource>(RESOURCE_RATES_SERVICE, () => NO_RATES_SOURCE).stored(projectId);
      if (!view) return null;
      const input: ValuedInput = { rates: view.rates, context, resolvePerson: view.resolvePerson };
      const counted = new Set(
        this.s.db
          .all<{ id: string }>('SELECT id FROM items WHERE project_id = ? AND deleted_at IS NULL', projectId)
          .map((r) => r.id),
      );
      const entries = this.s.db
        .all<EntryRow>('SELECT item_id, person_id, day, quantity, unit FROM timesheets_entries WHERE project_id = ? ORDER BY item_id, day, person_id', projectId)
        .filter((e) => counted.has(e.item_id))
        .map(toEntry);
      const daily = { period: 'day', until: options.until } as const;
      const all = valueActuals(entries, input, daily);
      const perItem = new Map<string, TimeEntry[]>();
      for (const e of entries) {
        const list = perItem.get(e.itemId);
        if (list) list.push(e);
        else perItem.set(e.itemId, [e]);
      }
      const byItem = new Map<string, readonly ValuedItemActual[]>();
      const spent = new Map<string, number>();
      for (const [itemId, list] of perItem) {
        const valued = valueActuals(list, input, daily);
        spent.set(itemId, valued.total.quantity);
        // Jour porté par un temps qui a un taux : sa quantité comptée dépasse sa quantité sans taux.
        const days = valued.periods.filter((p) => p.quantity > p.unratedQuantity)
          .map((p): ValuedItemActual => ({ date: p.key, amount: p.cost }));
        if (days.length > 0) byItem.set(itemId, days);
      }
      return { currency: context.currency, unit: context.unit, byItem, spent, unratedQuantity: all.total.unratedQuantity, otherUnitEntries: all.otherUnitEntries };
    } catch {
      return null;
    }
  }

  week(projectId: string, weekOf: string, personId: string | undefined): TimesheetWeek {
    const sc = this.scope(projectId);
    const dir = this.directory();
    const self = this.selfOf(dir);
    let person: PersonEntry | null = self;
    if (personId !== undefined && personId !== self?.id) {
      person = dir.people.find((p) => p.id === personId) ?? null;
      if (!person) throw new PosError('NOT_FOUND', 'Cette personne n’est pas dans la liste des personnes.');
    }
    const days = weekDays(weekOf);
    const named = (p: PersonEntry): TimesheetPerson => ({ id: p.id, name: p.name });
    const base = {
      projectId,
      days,
      self: self ? named(self) : null,
      // Un profil à pourvoir n'est encore personne : il ne note pas d'heures (D-728).
      people: dir.people.filter((p) => !p.profile).map(named).sort(byName),
      person: person ? named(person) : null,
      personAliases: person ? [...person.aliases] : [],
    };
    if (!sc.workload) return { ...base, configured: false, unit: null, rows: [], otherUnitEntries: 0 };
    const unit = sc.workload.unit;
    const types = new Map(sc.workload.types.map((t, i) => [t.typeKey, i]));
    const resolver = personResolver(dir);
    // R-b (D-265, question 16) : la note est lue pour la personne affichée.
    const withNotes = person !== null;
    const entries = person
      ? this.together(
          this.s.db.all<NotedRow>(
            'SELECT item_id, person_id, day, quantity, unit, note FROM timesheets_entries WHERE project_id = ? AND person_id IN (SELECT value FROM json_each(?)) AND day >= ? AND day <= ? ORDER BY day, person_id',
            projectId,
            JSON.stringify(idsOf(person)),
            days[0]!,
            days[6]!,
          ),
          person.id,
        )
      : [];
    const entriesOf = new Map<string, typeof entries>();
    for (const e of entries) entriesOf.set(e.item_id, [...(entriesOf.get(e.item_id) ?? []), e]);
    let otherUnitEntries = 0;
    const rows = sc
      .items([...types.keys()])
      .sort((a, b) => types.get(a.typeKey)! - types.get(b.typeKey)! || BY_REF.compare(a.ref, b.ref) || (a.id < b.id ? -1 : 1))
      .flatMap((i) => {
        const mine = entriesOf.get(i.id) ?? [];
        // Un temps d'une autre unité n'est ni affiché ni compté : sa note non plus (m11).
        const cells = mine.filter((e) => e.unit === unit).map((e) => ({ day: e.day, quantity: e.quantity, ...(withNotes && e.note !== null ? { note: e.note } : {}) }));
        otherUnitEntries += mine.length - cells.length;
        const category = stateCategory(sc.def, i.typeKey, i.state);
        const status = category === 'cancelled' ? ('cancelled' as const) : category === 'done' ? ('done' as const) : ('open' as const);
        // R-a (D-264, question 9 : « Autorisé ») : un élément terminé ou annulé est rendu même sans temps de la semaine — un temps s'y saisit
        // (saisie tardive) ; l'écran le range dans un groupe replié.
        // Étape 3 (D-274) : la personne **affichée** est-elle en charge de cet élément ? Sert au dépliage de la feuille tous projets.
        const charge = this.inCharge(sc.def, sc.workload!, i, person, resolver) ? { inCharge: true as const } : {};
        return [{ itemId: i.id, ref: i.ref, title: i.title, typeKey: i.typeKey, status, cells, ...charge }];
      });
    const out: TimesheetWeek = { ...base, configured: true, unit, rows, otherUnitEntries };
    // R-c : jours verrouillés de la personne affichée, et ses périodes refusées avec leur motif.
    const review = this.reviewOf(projectId);
    if (review.mode === 'visa' && person) {
      const visas = idsOf(person).flatMap((id) => this.visasOf(projectId, id)).map((v) => this.visaLine(v));
      const locks = days.flatMap((d) => {
        const v = lockingVisa(d, visas);
        return v ? [{ day: d, approvedAt: v.row.created_at, approvedBy: v.row.created_by }] : [];
      });
      const week = { start: days[0]!, end: days[6]! };
      const refusals = visas.filter((v) => v.state === 'refused' && overlaps(v, week)).map((v) => ({ start: v.start, end: v.end, reason: this.readsReason(projectId, person.id, dir) ? (v.row.reason ?? '') : '', refusedAt: v.row.created_at }));
      out.review = { mode: 'visa', period: review.period, locks, refusals };
    }
    return out;
  }

  /** Temps d'une personne écrits sous plusieurs de ses identifiants : une seule ligne par élément, jour et unité. */
  private together(rows: readonly NotedRow[], personId: string): NotedRow[] {
    const out = new Map<string, NotedRow>();
    for (const r of [...rows].sort((a, b) => Number(b.person_id === personId) - Number(a.person_id === personId))) {
      const key = `${r.item_id}|${r.day}|${r.unit}`;
      const kept = out.get(key);
      out.set(key, kept ? { ...kept, quantity: roundAmount(kept.quantity + r.quantity), note: joinNotes(kept.note, r.note) } : { ...r, person_id: personId });
    }
    return [...out.values()].sort((a, b) => (a.day < b.day ? -1 : a.day > b.day ? 1 : 0));
  }

  summary(projectId: string): TimesheetSummary {
    const sc = this.scope(projectId);
    if (!sc.workload) {
      return { projectId, asOf: this.today(), configured: false, unit: null, rows: [], totals: { planned: 0, actual: 0, remaining: 0, variance: 0 }, otherUnitEntries: 0, otherUnitEstimates: 0 };
    }
    const dir = this.directory();
    const self = this.selfOf(dir);
    const items = sc.items();
    const read = new Set(items.map((i) => i.id));
    const keeper = keeperOf(dir);
    const written = this.s.db
      .all<EntryRow>('SELECT item_id, person_id, day, quantity, unit FROM timesheets_entries WHERE project_id = ?', projectId)
      .filter((e) => read.has(e.item_id))
      .map(toEntry);
    const entries = written.map((e) => ({ ...e, personId: keeper(e.personId) }));
    const estimates = this.s.db
      .all<RemainingRow>('SELECT item_id, remaining, unit, updated_at, updated_by FROM timesheets_remaining WHERE project_id = ?', projectId)
      .filter((e) => read.has(e.item_id))
      .map(toEstimate);
    const core = summarize(sc.def, sc.workload, items, entries, estimates, this.parentsOf(projectId));
    // Temps d'une autre unité : un **nombre de saisies** (personne × jour).
    const otherUnit = (itemId?: string): number => entries.filter((e) => e.unit !== sc.workload!.unit && (itemId === undefined || e.itemId === itemId)).length;
    const nameOf = new Map(dir.people.map((p) => [p.id, p.name]));
    const itemOf = new Map(items.map((i) => [i.id, i]));
    // Étape 2 — prévu par personne d'après les affectations de BAO-5 (part × charge), lues par la clé de service du module `resources`
    // (des noms et des parts, ni taux ni coût) ; sans module ou sans affectation : tout le prévu à la personne en charge de l'élément.
    // Une part sans personne de la liste n'est rendue sous aucun nom.
    const idOfName = new Map(dir.people.map((p) => [normalizeName(p.name), p.id]));
    const assignments = this.s.service<ResourceAssignmentsSource>(RESOURCE_ASSIGNMENTS_SERVICE, () => NO_ASSIGNMENTS_SOURCE).forProject(projectId);
    const plannedOf = (r: { itemId: string; planned: number | null; plannedCounted: boolean }): Map<string, number> => {
      const parts = (assignments.get(r.itemId) ?? []).map((p) => ({ personId: idOfName.get(normalizeName(p.resource)) ?? null, percent: p.percent }));
      const ownerId = this.ownerOf(sc.def, sc.workload!, itemOf.get(r.itemId)!, dir)?.id ?? null;
      // R-a (D-264, question 8) : un élément annulé est retiré du prévu, aussi par personne (`plannedCounted` faux).
      return new Map(plannedByPerson(r.plannedCounted ? r.planned : null, parts, ownerId).flatMap((p) => (p.personId !== null && p.planned > 0 ? [[p.personId, p.planned] as const] : [])));
    };
    const rows = core.rows.map((r): TimesheetSummaryRow => {
      const { byPerson, ...row } = r;
      const planned = plannedOf(r);
      const out: TimesheetSummaryRow = {
        ...row,
        otherUnitEntries: otherUnit(r.itemId),
        mine: self ? (byPerson.find((p) => p.personId === self.id)?.actual ?? 0) : 0,
        canReestimate: r.status === 'open',
      };
      const minePlanned = self ? planned.get(self.id) : undefined;
      if (minePlanned !== undefined) out.minePlanned = minePlanned;
      // Trié par nom, jamais par quantité : aucun classement. Personne retirée de la liste : comptée, sans nom, à la fin.
      const actualOf = new Map(byPerson.map((p) => [p.personId, p.actual]));
      out.byPerson = [...new Set([...actualOf.keys(), ...planned.keys()])]
        .map((personId) => ({ personId, name: nameOf.get(personId) ?? null, actual: actualOf.get(personId) ?? 0, ...(planned.has(personId) ? { planned: planned.get(personId)! } : {}) }))
        .sort((a, b) => (a.name === null ? 1 : 0) - (b.name === null ? 1 : 0) || (a.name ?? '').localeCompare(b.name ?? '', 'fr') || (a.personId < b.personId ? -1 : 1));
      return out;
    });
    const out: TimesheetSummary = { projectId, asOf: this.today(), configured: true, unit: core.unit, rows, totals: core.totals, otherUnitEntries: otherUnit(), otherUnitEstimates: core.otherUnitEstimates };
    // R-c (D-265, question 20 : « Compté tout de suite ») : tout est compté ; en mode visa, la part qu'aucun visa posé ne couvre
    // (refusée comprise), sur les seuls temps comptés (éléments vivants, unité de la méthode).
    if (this.reviewOf(projectId).mode === 'visa') {
      const visas = new Map<string, ReturnType<TimesheetsService['visaLine']>[]>();
      for (const v of this.visasOf(projectId)) visas.set(v.person_id, [...(visas.get(v.person_id) ?? []), this.visaLine(v)]);
      const counted = new Set(core.rows.map((r) => r.itemId));
      out.notReviewed = roundAmount(
        written.filter((e) => e.unit === sc.workload!.unit && counted.has(e.itemId) && lockingVisa(e.day, visas.get(e.personId) ?? []) === null).reduce((n, e) => n + e.quantity, 0),
      );
    }
    // Personnes retirées : compte de toutes leurs saisies du projet (éléments à la corbeille compris).
    out.removedPeople = this.s.db
      .all<{ person_id: string; n: number }>('SELECT person_id, COUNT(*) AS n FROM timesheets_entries WHERE project_id = ? GROUP BY person_id ORDER BY person_id', projectId)
      .filter((r) => !nameOf.has(keeper(r.person_id)))
      .map((r) => ({ personId: r.person_id, entries: Number(r.n) }));
    return out;
  }

  /** Voir `TimesheetsNotePort.look`. */
  look(projectId: string, personId: string, cells: readonly { itemId: string; day: string }[]): (TimeCellNow | null)[] {
    const { workload, items } = this.scope(projectId);
    const person = this.directory().people.find((p) => p.id === personId);
    if (!workload || !person) return cells.map(() => null);
    const open = new Set(items(workload.types.map((t) => t.typeKey)).map((i) => i.id));
    const people = idsOf(person);
    const visas = this.reviewOf(projectId).mode === 'visa' ? people.flatMap((id) => this.visasOf(projectId, id)).map((v) => this.visaLine(v)) : [];
    return cells.map(({ itemId, day }) => {
      if (!open.has(itemId)) return null;
      const rows = this.together(this.s.db.all<NotedRow>('SELECT item_id, person_id, day, quantity, unit, note FROM timesheets_entries WHERE item_id = ? AND day = ? AND person_id IN (SELECT value FROM json_each(?))', itemId, day, JSON.stringify(people)), personId);
      const now = rows.find((r) => r.unit === workload.unit) ?? rows[0];
      return { now: now ? { quantity: now.quantity, unit: now.unit } : null, people, locked: lockingVisa(day, visas) !== null };
    });
  }

  /**
   * Enregistre des temps (valeurs absolues par case), pour `personId` ou, absent, pour la personne du poste (`selfOf`).
   * Tout est refusé si une case l'est ; rien n'est écrit avant la fin des contrôles.
   */
  set(projectId: string, personId: string | undefined, cells: readonly CellInput[], expectedSelf?: string): TimesheetWriteResult {
    return this.s.tx(() => {
      // 1. Chaque élément, avant toute lecture du projet : même refus pour « inconnu », « supprimé » et « d'un autre projet ».
      const targets = new Map<string, ReadRow>();
      for (const c of cells) if (!targets.has(c.itemId)) targets.set(c.itemId, this.target(projectId, c.itemId));
      // 2. Projet modifiable, charge configurée, types qui portent une charge.
      const { workload } = this.writable(projectId);
      const loadTypes = new Set(workload.types.map((t) => t.typeKey));
      const seen = new Set<string>();
      cells.forEach((c, i) => {
        const t = targets.get(c.itemId)!;
        if (!loadTypes.has(t.typeKey)) {
          throw new PosError('VALIDATION', `« ${t.title} » est d’un type qui ne porte pas de charge dans la méthode de ce projet : aucun temps ne s’y saisit.`, [{ path: `entries.${i}.itemId`, message: 'Type sans charge.' }]);
        }
        const key = `${c.itemId}|${c.day}`;
        if (seen.has(key)) throw new PosError('VALIDATION', 'La même case (élément et jour) figure deux fois dans cet enregistrement.', [{ path: `entries.${i}`, message: 'Case en double.' }]);
        seen.add(key);
        // R-b (m10) : une note accompagne un temps — jamais ignorée en silence sur une case sans temps.
        if ((c.quantity === null || roundAmount(c.quantity) <= 0) && cleanNote(c.note) !== null) {
          throw new PosError('VALIDATION', NOTE_NEEDS_TIME, [{ path: `entries.${i}.note`, message: 'Note sans temps.' }]);
        }
      });
      // 3. La personne.
      const dir = this.directory();
      const self = this.selfOf(dir);
      let person: PersonEntry;
      if (personId === undefined) {
        if (!self) throw new PosError('FORBIDDEN', NO_PERSON);
        // La grille affichée était celle d'une personne : si « moi » désigne maintenant une autre fiche, rien n'est écrit.
        if (expectedSelf !== undefined && expectedSelf !== self.id) {
          throw new PosError('CONFLICT', 'La feuille affichée était celle d’une autre personne que vous : rien n’a été enregistré. Rechargez la feuille de temps.');
        }
        person = self;
      } else {
        const found = dir.people.find((p) => p.id === personId);
        if (!found) throw new PosError('VALIDATION', 'Cette personne n’est pas dans la liste des personnes : choisissez une personne de la liste.', [{ path: 'personId', message: 'Personne hors liste.' }]);
        if (found.profile) throw new PosError('VALIDATION', `« ${found.name} » est un profil à pourvoir : il ne note pas d’heures. Confiez-le d’abord à une personne.`, [{ path: 'personId', message: 'Profil à pourvoir.' }]);
        person = found;
      }
      // 4. R-a (D-264, question 9 : « Autorisé ») : un temps nouveau se saisit aussi sur un élément terminé ou annulé (saisie tardive) ;
      //    un terminé garde un reste nul, un annulé n'a pas de reste (`summarize`).
      const ids = idsOf(person);
      const existing = (c: CellInput) =>
        this.s.db.all<NotedRow>('SELECT item_id, person_id, day, quantity, unit, note FROM timesheets_entries WHERE item_id = ? AND day = ? AND person_id IN (SELECT value FROM json_each(?)) ORDER BY person_id', c.itemId, c.day, JSON.stringify(ids));
      // 5. Ce qui change, case par case (rien n'est écrit avant la fin des contrôles).
      const plan = cells.map((c) => {
        const quantity = c.quantity === null ? 0 : roundAmount(c.quantity);
        const rows = existing(c);
        // La case montre la somme de ses lignes : la changer les réunit dans la première.
        const before = this.together(rows, person.id).find((r) => r.unit === workload.unit) ?? rows[0];
        const holder = rows.find((r) => r.person_id === person.id)?.person_id ?? rows[0]?.person_id ?? person.id;
        // R-b (m10) : note absente = inchangée ; sinon rognée, vide = retirée. Retirer le temps retire sa note (la ligne disparaît).
        const note = c.note === undefined ? (before?.note ?? null) : cleanNote(c.note);
        const action = quantity <= 0 ? (before ? ('remove' as const) : ('none' as const)) : !before || before.quantity !== quantity || before.unit !== workload.unit || before.note !== note ? ('write' as const) : ('none' as const);
        // Ce que la grille montrait : un temps d'une autre unité n'y paraît pas. La valeur voulue déjà enregistrée n'écrase rien (double envoi).
        const shown = before?.unit === workload.unit ? before.quantity : null;
        const changed = c.expected !== undefined && roundAmount(c.expected ?? 0) !== (shown ?? 0) && quantity !== (shown ?? 0);
        return { c, quantity, note, action, holder, shown, changed, others: rows.filter((r) => r.person_id !== holder).map((r) => r.person_id) };
      });
      const lost = plan.filter((x) => x.changed).map((x) => cellChangedText(targets.get(x.c.itemId)!.ref, x.c.day, x.shown, workload.unit));
      if (lost.length > 0) throw new PosError('CONFLICT', `${lost.join(' ')} Rien n’a été enregistré.`);
      // 6. R-c (m13, m15) : en mode visa, un jour couvert par un visa posé de la personne est verrouillé — saisie tardive sur un élément
      //    terminé ou annulé comprise ; la réestimation du reste ne l'est pas. Repasser en « Pas de validation » lève le verrou.
      const changedDays = [...new Set(plan.filter((x) => x.action !== 'none').map((x) => x.c.day))];
      const posed = changedDays.length > 0 ? ids.flatMap((id) => this.visasOf(projectId, id)) : [];
      const visas = posed.map((v) => this.visaLine(v));
      if (this.reviewOf(projectId).mode === 'visa') {
        for (const d of changedDays) {
          const v = lockingVisa(d, visas);
          if (v) throw new PosError('CONFLICT', `${lockMessage(v.row.created_at, v.row.created_by)} Rien n’a été enregistré.`);
        }
      }
      // 7. Écriture : unité de la méthode au moment de la saisie, qui a saisi et quand.
      let written = 0;
      let removed = 0;
      const now = this.s.now();
      const by = this.s.actor.name;
      for (const { c, quantity, note, action, holder, others } of plan) {
        if (action === 'none') continue;
        for (const id of others) this.s.db.run('DELETE FROM timesheets_entries WHERE item_id = ? AND person_id = ? AND day = ?', c.itemId, id, c.day);
        if (action === 'remove') {
          this.s.db.run('DELETE FROM timesheets_entries WHERE item_id = ? AND person_id = ? AND day = ?', c.itemId, holder, c.day);
          removed += 1;
        } else {
          this.s.db.run(
            `INSERT INTO timesheets_entries (project_id, item_id, person_id, day, quantity, unit, updated_at, updated_by, note) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
             ON CONFLICT (item_id, person_id, day) DO UPDATE SET project_id = excluded.project_id, quantity = excluded.quantity, unit = excluded.unit,
               updated_at = excluded.updated_at, updated_by = excluded.updated_by, note = excluded.note`,
            projectId,
            c.itemId,
            holder,
            c.day,
            quantity,
            workload.unit,
            now,
            by,
            note,
          );
          written += 1;
        }
      }
      // R-c (D-265, question 19) : un temps saisi, corrigé ou retiré dans une période refusée lève le refus — elle repasse « à viser ».
      // Sans ligne au Journal (B2).
      for (const v of visas) {
        if (v.state === 'refused' && changedDays.some((d) => v.start <= d && d <= v.end)) {
          this.s.db.run('DELETE FROM timesheets_visas WHERE project_id = ? AND person_id = ? AND period_start = ? AND period_end = ?', projectId, v.row.person_id, v.start, v.end);
        }
      }
      if (written + removed > 0) {
        // Une seule ligne par enregistrement : qui (auteur de l'événement) et pour qui — ni jour, ni quantité, ni élément, ni note (R-b).
        const own = person.id === self?.id;
        this.s.record({
          projectId,
          entityKind: TIMESHEET_EVENT_KIND,
          entityId: `${projectId}:${person.id}`,
          action: 'timesheets.entries_set',
          changes: [],
          data: { summary: own ? 'Temps passés saisis (ses propres temps)' : `Temps passés de ${person.name} saisis` },
        });
      }
      return { written, removed };
    });
  }

  /** Réestime le reste à faire d'un élément ouvert (`null` retire la réestimation : le calcul revient). */
  setRemaining(projectId: string, itemId: string, remaining: number | null): TimesheetSummary {
    this.s.tx(() => {
      const t = this.target(projectId, itemId);
      const { def, workload } = this.writable(projectId);
      if (!workload.types.some((x) => x.typeKey === t.typeKey)) {
        throw new PosError('VALIDATION', `« ${t.title} » est d’un type qui ne porte pas de charge dans la méthode de ce projet : il n’a pas de reste à faire.`);
      }
      const category = stateCategory(def, t.typeKey, t.state);
      if (remaining !== null && (category === 'done' || category === 'cancelled')) {
        throw new PosError('VALIDATION', category === 'done' ? 'Cet élément est terminé : son reste à faire est nul, il ne se réestime pas.' : 'Cet élément est annulé : il n’a pas de reste à faire.');
      }
      const before = this.s.db.get<{ remaining: number; unit: string }>('SELECT remaining, unit FROM timesheets_remaining WHERE item_id = ?', itemId);
      const value = remaining === null ? null : roundAmount(remaining);
      if (value === null) {
        if (!before) return;
        this.s.db.run('DELETE FROM timesheets_remaining WHERE item_id = ?', itemId);
      } else {
        if (before && before.remaining === value && before.unit === workload.unit) return;
        this.s.db.run(
          `INSERT INTO timesheets_remaining (item_id, project_id, remaining, unit, updated_at, updated_by) VALUES (?, ?, ?, ?, ?, ?)
           ON CONFLICT (item_id) DO UPDATE SET project_id = excluded.project_id, remaining = excluded.remaining, unit = excluded.unit,
             updated_at = excluded.updated_at, updated_by = excluded.updated_by`,
          itemId,
          projectId,
          value,
          workload.unit,
          this.s.now(),
          this.s.actor.name,
        );
      }
      // L'événement désigne l'élément (sa lecture suit celle de l'élément) ; il ne cite ni son titre ni une personne.
      this.s.record({
        projectId,
        entityKind: TIMESHEET_REMAINING_EVENT_KIND,
        entityId: itemId,
        action: 'timesheets.remaining_set',
        changes: [{ field: 'remaining', before: before ? before.remaining : null, after: value }],
        data: { summary: value === null ? 'Réestimation du reste à faire retirée : le reste est de nouveau calculé' : `Reste à faire réestimé : ${formatAmount(value)} ${workload.unit}` },
      });
    });
    return this.summary(projectId);
  }

  /**
   * Efface les temps du projet d'une personne **retirée de la liste** (ses temps restaient comptés, sans nom). Refusé pour une personne
   * encore dans la liste : ses temps se corrigent dans la grille.
   */
  erasePerson(projectId: string, personId: string): TimesheetSummary {
    this.s.tx(() => {
      const sc = this.scope(projectId);
      this.s.projects.assertWritable(sc.project);
      if (this.directory().people.some((p) => p.id === personId)) {
        throw new PosError('VALIDATION', 'Cette personne est dans la liste des personnes : ses temps se corrigent dans la grille, ils ne s’effacent pas en bloc.');
      }
      const n = this.s.db.run('DELETE FROM timesheets_entries WHERE project_id = ? AND person_id = ?', projectId, personId).changes;
      // Projet partagé (D-544) : ses notes, fermées ou gardées ici, même quand ses heures ont été retirées, et les clés remises pour les lire.
      const kept = ['sealed_notes', 'team_shown_notes', 'sealed_keys'].reduce((sum, table) => sum + Number(this.s.db.run(`DELETE FROM ${table} WHERE project_id = ? AND person_id = ?`, projectId, personId).changes), 0);
      if (n === 0 && kept === 0) throw new PosError('NOT_FOUND', 'Aucun temps de cette personne dans ce projet.');
      // R-c (B3) : ses visas et refus dans ce projet partent avec ses temps.
      this.s.db.run('DELETE FROM timesheets_visas WHERE project_id = ? AND person_id = ?', projectId, personId);
      this.s.record({
        projectId,
        entityKind: TIMESHEET_EVENT_KIND,
        entityId: `${projectId}:${personId}`,
        action: 'timesheets.person_erased',
        changes: [],
        data: { summary: 'Temps passés d’une personne retirée de la liste effacés' },
      });
    });
    return this.summary(projectId);
  }

  /**
   * Port de la liste des personnes (`TIMESHEETS_PEOPLE_SERVICE`), appelé par `people.merge` dans sa transaction (demande D4, D-274) : après
   * une fusion confirmée, les temps de la personne absorbée suivent la personne gardée. Deux temps du même élément et du même jour :
   * additionnés s'ils sont de la même unité, sinon celui de la personne absorbée reste à son identifiant (compté sous « personne retirée »,
   * jamais converti). R-b : un temps déplacé garde sa note ; deux temps additionnés joignent leurs notes par « ; » (celle de la personne
   * gardée d'abord), tronquées à 500 caractères. `updated_at` et `updated_by` ne sont pas réécrits : une fusion n'est pas une saisie.
   *
   * **Projets qui ne se modifient plus** (clôturé, archivé, à la corbeille : `projectWriteRefusal`, la règle d'`assertWritable`) : aucune
   * ligne n'y est écrite — ni temps, ni visa ; les temps de la personne absorbée y restent sous son identifiant. L'état est lu sans lever
   * d'erreur (le port ne refuse jamais une fusion pour un projet clos). Aucun rattrapage à la réouverture.
   *
   * **Projets partagés avec une équipe** (D-539) : rien n'y est écrit non plus. La fusion est l'affaire de cette liste ; les temps y gardent leur
   * identifiant et se lisent ici sous la personne gardée. Deux personnes qui fusionnent chacune de leur côté n'additionnent donc jamais deux fois.
   *
   * Aucun événement (la liste des personnes n'en inscrit pas).
   */
  personMerged(absorbedId: string, keepId: string): number {
    if (typeof absorbedId !== 'string' || absorbedId === '' || typeof keepId !== 'string' || keepId === '') {
      throw new Error('Temps passés : une fusion désigne deux personnes de la liste par leur identifiant.');
    }
    if (absorbedId === keepId) return 0;
    const open = this.mergeableProjects(absorbedId, keepId);
    this.mergeVisas(absorbedId, keepId, open);
    let moved = 0;
    for (const e of this.s.db.all<NotedRow & { project_id: string }>('SELECT project_id, item_id, person_id, day, quantity, unit, note FROM timesheets_entries WHERE person_id = ?', absorbedId)) {
      if (!open.has(e.project_id)) continue;
      const kept = this.s.db.get<{ quantity: number; unit: string; note: string | null }>('SELECT quantity, unit, note FROM timesheets_entries WHERE item_id = ? AND person_id = ? AND day = ?', e.item_id, keepId, e.day);
      if (!kept) {
        this.s.db.run('UPDATE timesheets_entries SET person_id = ? WHERE item_id = ? AND person_id = ? AND day = ?', keepId, e.item_id, absorbedId, e.day);
      } else if (kept.unit === e.unit) {
        this.s.db.run(
          'UPDATE timesheets_entries SET quantity = ?, note = ? WHERE item_id = ? AND person_id = ? AND day = ?',
          roundAmount(kept.quantity + e.quantity),
          joinNotes(kept.note, e.note),
          e.item_id,
          keepId,
          e.day,
        );
        this.s.db.run('DELETE FROM timesheets_entries WHERE item_id = ? AND person_id = ? AND day = ?', e.item_id, absorbedId, e.day);
      } else continue;
      moved += 1;
    }
    return moved;
  }

  /** Dans un projet partagé, les temps se touchent avec le droit « Temps » (D-539) ; ailleurs, toujours. */
  private mayWrite(projectId: string): boolean {
    return hasTeamRight({ teamRights: this.s.teamRightsOf?.(this.s, projectId) ?? undefined }, 'temps');
  }

  /**
   * Projets où une fusion peut écrire, parmi ceux où l'une des deux personnes a un temps ou un visa : ceux qui se modifient
   * (`projectWriteRefusal` nul). Lecture seule, sans erreur : un projet clôturé, archivé, à la corbeille ou introuvable n'y est pas.
   */
  private mergeableProjects(absorbedId: string, keepId: string): Set<string> {
    const rows = this.s.db.all<{ id: string; status: Project['status']; deleted_at: string | null }>(
      `SELECT id, status, deleted_at FROM projects WHERE id IN (
         SELECT project_id FROM timesheets_entries WHERE person_id IN (?, ?)
         UNION SELECT project_id FROM timesheets_visas WHERE person_id IN (?, ?))`,
      absorbedId,
      keepId,
      absorbedId,
      keepId,
    );
    return new Set(rows.filter((p) => projectWriteRefusal({ status: p.status, deletedAt: p.deleted_at }) === null && !this.s.teamRightsOf?.(this.s, p.id)).map((p) => p.id));
  }

  /**
   * Purge d'un projet supprimé **définitivement** : ses temps et ses réestimations, dans la transaction de l'appelant. Le produit n'a
   * aujourd'hui aucune suppression définitive d'un projet (A5 : la corbeille n'efface rien) ; la fonction est prête pour ce geste
   * (demande D5 de la fiche BAO-4). Rend le nombre de lignes retirées.
   */
  purgeProject(projectId: string): number {
    const a = this.s.db.run('DELETE FROM timesheets_entries WHERE project_id = ?', projectId).changes;
    const b = this.s.db.run('DELETE FROM timesheets_remaining WHERE project_id = ?', projectId).changes;
    // R-c (B3) : réglage et visas du projet.
    const c = this.s.db.run('DELETE FROM timesheets_review_settings WHERE project_id = ?', projectId).changes;
    const d = this.s.db.run('DELETE FROM timesheets_visas WHERE project_id = ?', projectId).changes;
    return Number(a) + Number(b) + Number(c) + Number(d);
  }

  /* ------------------------------------------------------------------ R-c — visa au choix par projet */

  /** Réglage du projet ; sans ligne : « Pas de validation » (défaut, aucun projet existant ne change). */
  private reviewOf(projectId: string): { mode: ReviewMode; period: ReviewPeriod } {
    const r = this.s.db.get<{ mode: ReviewMode; period: ReviewPeriod }>('SELECT mode, period FROM timesheets_review_settings WHERE project_id = ?', projectId);
    return r ?? { ...DEFAULT_REVIEW };
  }

  /** Visas et refus posés dans le projet (d'une personne, ou de toutes), triés par début. */
  private visasOf(projectId: string, personId?: string): VisaRow[] {
    return personId === undefined
      ? this.s.db.all<VisaRow>(`SELECT ${VISA_COLUMNS} FROM timesheets_visas WHERE project_id = ? ORDER BY period_start`, projectId)
      : this.s.db.all<VisaRow>(`SELECT ${VISA_COLUMNS} FROM timesheets_visas WHERE project_id = ? AND person_id = ? ORDER BY period_start`, projectId, personId);
  }

  /** Le motif d'un refus ne se montre, dans un projet partagé, qu'à la personne et à qui tient les temps. */
  private readsReason(projectId: string, personId: string, dir: PeopleDirectory): boolean {
    const self = this.selfOf(dir);
    return (self !== null && idsOf(self).includes(personId)) || this.mayWrite(projectId);
  }

  private visaLine(v: VisaRow) {
    return { start: v.period_start, end: v.period_end, state: v.state, changed: this.hasChanged(v), row: v };
  }

  /** Empreinte, par élément, des temps d'une personne dans une période : aucune quantité ne reste dans le visa quand ses temps sont effacés. */
  private coverOf(projectId: string, personId: string, range: PeriodRange): Map<string, string> {
    const byItem = new Map<string, string[]>();
    for (const e of this.s.db.all<EntryRow>('SELECT item_id, person_id, day, quantity, unit FROM timesheets_entries WHERE project_id = ? AND person_id = ? AND day >= ? AND day <= ? ORDER BY item_id, day', projectId, personId, range.start, range.end)) {
      byItem.set(e.item_id, [...(byItem.get(e.item_id) ?? []), `${e.day} ${e.quantity} ${e.unit}`]);
    }
    return new Map([...byItem].map(([id, lines]) => [id, sha256(lines.join('\n')).slice(0, 16)]));
  }

  /** Les temps ne sont plus ceux que l'auteur de la décision voyait : saisis sur un autre ordinateur avant qu'elle n'y arrive. Un élément effacé pour de bon ne compte pas. */
  private hasChanged(v: VisaRow): boolean {
    if (v.covered === null) return false;
    // Reçu d'un autre ordinateur : illisible, le visa ne vaut pour aucun temps.
    const read = readJson(v.covered);
    const then = new Map<string, unknown>(typeof read === 'object' && read !== null ? Object.entries(read) : []);
    const now = this.coverOf(v.project_id, v.person_id, { start: v.period_start, end: v.period_end });
    return [...new Set([...then.keys(), ...now.keys()])].some((id) => then.get(id) !== now.get(id) && this.s.db.get('SELECT 1 AS x FROM items WHERE id = ?', id) !== undefined);
  }

  /** Temps d'une personne (ou de toutes) sur les éléments vivants du projet, entre deux jours inclus. */
  private reviewEntries(projectId: string, items: readonly Item[], range?: PeriodRange, personId?: string): EntryRow[] {
    const live = new Set(items.map((i) => i.id));
    return this.s.db
      .all<EntryRow>('SELECT item_id, person_id, day, quantity, unit FROM timesheets_entries WHERE project_id = ? ORDER BY day', projectId)
      .filter((e) => live.has(e.item_id) && (personId === undefined || e.person_id === personId) && (range === undefined || (range.start <= e.day && e.day <= range.end)));
  }

  /** Réglage et, en mode visa, les états par (personne, période). */
  reviewSettings(projectId: string): TimesheetReviewSettings {
    const sc = this.scope(projectId);
    const settings = this.reviewOf(projectId);
    const out: TimesheetReviewSettings = { projectId, asOf: this.today(), mode: settings.mode, period: settings.period };
    if (settings.mode !== 'visa') return out;
    const dir = this.directory();
    const unit = sc.workload?.unit ?? null;
    const today = this.today();
    const keeper = keeperOf(dir);
    const nameOf = new Map(dir.people.map((p) => [p.id, p.name]));
    const visas = this.visasOf(projectId);
    const rows = new Map<string, TimesheetReviewPeriodRow & { visa: VisaRow | null }>();
    const rowFor = (personId: string, range: PeriodRange, visa: VisaRow | null) => {
      const key = `${personId}|${range.start}|${range.end}`;
      let r = rows.get(key);
      if (!r) {
        r = { personId, name: nameOf.get(keeper(personId)) ?? null, start: range.start, end: range.end, state: 'open', quantity: 0, entries: 0, visa };
        rows.set(key, r);
      }
      return r;
    };
    for (const v of visas) rowFor(v.person_id, { start: v.period_start, end: v.period_end }, v);
    for (const e of this.reviewEntries(projectId, sc.items())) {
      // Un jour couvert par un visa ou un refus posé reste dans sa période ; sinon, la période du réglage courant.
      const v = visas.find((x) => x.person_id === e.person_id && x.period_start <= e.day && e.day <= x.period_end) ?? null;
      const r = rowFor(e.person_id, v ? { start: v.period_start, end: v.period_end } : periodBounds(settings.period, e.day), v);
      r.entries += 1;
      if (e.unit === unit) r.quantity = roundAmount(r.quantity + e.quantity);
    }
    out.periods = [...rows.values()]
      .map(({ visa, ...r }): TimesheetReviewPeriodRow => {
        const state = reviewState(r, today, r.entries, visa);
        const row: TimesheetReviewPeriodRow = { ...r, state: state === 'empty' ? 'open' : state };
        if (visa) {
          row.decidedAt = visa.created_at;
          row.decidedBy = visa.created_by;
          if (visa.reason !== null && this.readsReason(projectId, visa.person_id, dir)) row.reason = visa.reason;
          if (this.hasChanged(visa)) row.changed = true;
        }
        return row;
      })
      .filter((r) => r.entries > 0 || r.decidedAt !== undefined)
      .sort((a, b) => (a.start < b.start ? -1 : a.start > b.start ? 1 : 0) || (a.name ?? '\uffff').localeCompare(b.name ?? '\uffff', 'fr') || (a.personId < b.personId ? -1 : 1));
    return out;
  }

  /** Règle la validation des temps du projet ; une ligne au Journal si le réglage change, sans nom de personne. */
  setReviewSettings(projectId: string, mode: ReviewMode, period: ReviewPeriod): TimesheetReviewSettings {
    this.s.tx(() => {
      const sc = this.scope(projectId);
      this.s.projects.assertWritable(sc.project);
      const before = this.reviewOf(projectId);
      if (before.mode === mode && before.period === period) return;
      this.s.db.run(
        `INSERT INTO timesheets_review_settings (project_id, mode, period, updated_at, updated_by) VALUES (?, ?, ?, ?, ?)
         ON CONFLICT (project_id) DO UPDATE SET mode = excluded.mode, period = excluded.period, updated_at = excluded.updated_at, updated_by = excluded.updated_by`,
        projectId,
        mode,
        period,
        this.s.now(),
        this.s.actor.name,
      );
      // B2 : la seule ligne de la validation des temps au Journal — le réglage, que tout lecteur voit déjà ; ni personne, ni état.
      this.s.record({
        projectId,
        entityKind: TIMESHEET_EVENT_KIND,
        entityId: `${projectId}:review`,
        action: 'timesheets.review_set',
        changes: [
          { field: 'mode', before: before.mode, after: mode },
          { field: 'period', before: before.period, after: period },
        ],
        data: { summary: reviewEventSummary(mode, period) },
      });
    });
    return this.reviewSettings(projectId);
  }

  /**
   * Vise (`approved`), refuse (`refused`, motif obligatoire) ou retire (`null`) la décision posée sur une (personne, période). Projet
   * modifiable. **Aucune ligne au Journal** (B2) : la trace (qui, quand) est dans la ligne du visa.
   */
  decide(projectId: string, personId: string, range: PeriodRange, decision: 'approved' | 'refused' | null, reasonIn: string | null): TimesheetReviewSettings {
    this.s.tx(() => {
      const sc = this.scope(projectId);
      this.s.projects.assertWritable(sc.project);
      const key = [projectId, personId, range.start, range.end] as const;
      const posed = this.s.db.get<VisaRow>(`SELECT ${VISA_COLUMNS} FROM timesheets_visas WHERE project_id = ? AND person_id = ? AND period_start = ? AND period_end = ?`, ...key);
      if (decision === null) {
        if (!posed) throw new PosError('NOT_FOUND', 'Aucun visa ni refus n’est posé sur cette période.');
        this.s.db.run('DELETE FROM timesheets_visas WHERE project_id = ? AND person_id = ? AND period_start = ? AND period_end = ?', ...key);
        return;
      }
      const settings = this.reviewOf(projectId);
      if (settings.mode !== 'visa') throw new PosError('VALIDATION', 'Ce projet est en « Pas de validation » : choisissez d’abord « Visa du chef de projet » dans « Validation des temps ».');
      const expected = periodBounds(settings.period, range.start);
      if (expected.start !== range.start || expected.end !== range.end) {
        throw new PosError('VALIDATION', `Cette période n’est pas une période du réglage (${settings.period === 'week' ? 'semaine' : settings.period === 'month' ? 'mois' : settings.period === 'quarter' ? 'trimestre' : 'semestre'} du ${formatDateFr(expected.start)} au ${formatDateFr(expected.end)}).`);
      }
      if (range.end >= this.today()) throw new PosError('VALIDATION', 'Cette période n’est pas finie : elle se vise après sa fin.');
      // Proposition appliquée en attendant : une période sans aucun temps n'est pas visable.
      if (this.reviewEntries(projectId, sc.items(), range, personId).length === 0) throw new PosError('VALIDATION', 'Cette période ne porte aucun temps de cette personne : rien à viser.');
      const reason = decision === 'refused' ? cleanReason(reasonIn ?? '') : null;
      if (decision === 'refused' && reason === null) throw new PosError('VALIDATION', 'Le motif du refus est obligatoire.', [{ path: 'reason', message: 'Motif vide.' }]);
      const covered = JSON.stringify(Object.fromEntries(this.coverOf(projectId, personId, range)));
      if (posed) {
        const changed = this.hasChanged(posed);
        if (posed.state === 'approved' && !changed && decision === 'refused') throw new PosError('VALIDATION', 'Cette période est visée : retirez d’abord le visa pour la refuser.');
        if (posed.state === 'approved' && !changed && decision === 'approved') return;
        this.s.db.run(
          'UPDATE timesheets_visas SET state = ?, reason = ?, created_at = ?, created_by = ?, covered = ? WHERE project_id = ? AND person_id = ? AND period_start = ? AND period_end = ?',
          decision,
          reason,
          this.s.now(),
          this.s.actor.name,
          covered,
          ...key,
        );
        return;
      }
      // m5 : deux périodes d'une même personne ne se chevauchent jamais.
      const over = this.visasOf(projectId, personId).filter((v) => overlaps({ start: v.period_start, end: v.period_end }, range));
      const other = over[0];
      if (other) {
        throw new PosError(
          'VALIDATION',
          `Cette période chevauche ${other.state === 'approved' ? 'un visa' : 'un refus'} posé du ${formatDateFr(other.period_start)} au ${formatDateFr(other.period_end)} : retirez-le d’abord, ou revenez à la période de ce réglage.`,
        );
      }
      this.s.db.run(`INSERT INTO timesheets_visas (${VISA_COLUMNS}) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`, ...key, decision, reason, this.s.now(), this.s.actor.name, covered);
    });
    return this.reviewSettings(projectId);
  }

  /**
   * Fusion (B3, m8) : les visas suivent la personne gardée, **dans les projets qui se modifient seulement** (`open` ; demande D4 : dans un
   * projet clôturé, archivé ou à la corbeille, aucun visa n'est levé, déplacé ni retiré). Un visa ou un refus dont la période **reçoit**
   * des temps de l'autre personne (dans le même projet) est retiré ; puis un visa de la personne absorbée qui chevauche un visa restant de
   * la personne gardée est retiré (celui de la personne gardée reste). Aucun événement (la fusion n'en inscrit pas).
   */
  private mergeVisas(absorbedId: string, keepId: string, open: ReadonlySet<string>): void {
    const all = (personId: string) => this.s.db.all<VisaRow>(`SELECT ${VISA_COLUMNS} FROM timesheets_visas WHERE person_id = ?`, personId).filter((v) => open.has(v.project_id));
    const has = (projectId: string, personId: string, v: VisaRow) =>
      this.s.db.get<{ n: number }>('SELECT COUNT(*) AS n FROM timesheets_entries WHERE project_id = ? AND person_id = ? AND day >= ? AND day <= ?', projectId, personId, v.period_start, v.period_end)!.n > 0;
    const drop = (v: VisaRow) =>
      this.s.db.run('DELETE FROM timesheets_visas WHERE project_id = ? AND person_id = ? AND period_start = ? AND period_end = ?', v.project_id, v.person_id, v.period_start, v.period_end);
    for (const v of all(keepId)) if (has(v.project_id, absorbedId, v)) drop(v);
    for (const v of all(absorbedId)) if (has(v.project_id, keepId, v)) drop(v);
    const kept = all(keepId);
    for (const v of all(absorbedId)) {
      if (kept.some((k) => k.project_id === v.project_id && overlaps({ start: k.period_start, end: k.period_end }, { start: v.period_start, end: v.period_end }))) drop(v);
      else this.s.db.run('UPDATE timesheets_visas SET person_id = ? WHERE project_id = ? AND person_id = ? AND period_start = ? AND period_end = ?', keepId, v.project_id, absorbedId, v.period_start, v.period_end);
    }
  }
}
