/**
 * Service des temps passés (BAO-4, UC-18). Tables **propres au poste** tant que le partage en équipe est en pause.
 *
 * Droits (fiche BAO-4 ; réponses du propriétaire : 2026-11-19, D-260, un Observateur ne saisit pas ; 2026-11-20, D-261, un Valideur
 * saisit ses propres temps, pas ceux des autres, même sans droit de modifier les éléments) —
 * **saisir ses temps** (`timesheets.set`) et **réestimer** (`timesheets.setRemaining`) sont des écritures ordinaires du catalogue (groupe
 * des éléments, portée : le projet). Ce sont des **droits nommés**, portés par les rôles : par l'écriture des éléments (Contributeur,
 * Responsable de projet, Administrateur) ou **par leur nom** (Valideur, rôle sur mesure). Le contrôle d'accès refuse, avant ce service,
 * tout compte dont aucun rôle ne les porte dans le projet (Observateur). Aucun rôle n'est reconnu ici par son nom. Les lectures restent toujours permises au catalogue ; le service décide alors lui-même, pour le
 * compte de l'appel, **à blanc et sans trace** (`reads.ts`) :
 *   - **par élément** : un temps, un total ou une réestimation d'un élément que le compte ne lit pas (décision de lecture d'`items.get`)
 *     n'est ni rendu, ni compté, ni écrit ; élément inconnu, supprimé, d'un autre projet ou non lu : **le même refus** (`UNKNOWN_ITEM`) ;
 *     projet inconnu, supprimé ou dont le compte ne lit rien : le même refus (`UNKNOWN_PROJECT`) — aucun signe d'existence ;
 *   - **par personne** : chacun saisit et lit les temps de **sa** personne (personne de la liste liée à son compte) ; avec le droit
 *     `timesheets.setFor` sur le projet (Responsable de projet, Administrateur ; en espace individuel, la seule personne du poste), on
 *     saisit pour toute personne de la liste et on lit le détail de toutes ; sans lui, on ne reçoit des autres que le total **cumulé**
 *     par élément ; le **prévu** des autres personnes (parts des affectations de BAO-5) exige en plus la lecture des affectations
 *     (`resources.project`) — chacun reçoit toujours le sien ;
 *   - réestimer le reste à faire : la personne en charge de l'élément (champ de ressource du bloc `workload`, résolu par la liste des
 *     personnes) ou le droit `timesheets.setFor`.
 * Journal : une ligne par enregistrement, qui dit qui a saisi et pour qui — **ni jour ni quantité, ni note** ; jamais une ligne par case.
 * Note facultative (relance D-264, R-b) : rendue par `week` seulement (la personne, ou le droit `timesheets.setFor`) ; jamais par
 * `summary`, la charge ou le réalisé valorisé.
 * Aucune surveillance : aucun classement, aucune alerte, aucun total comparé entre personnes.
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
import { normalizeName, sameName } from '../../../core/domain/workcal-resolve';
import { formatAmount, roundAmount } from '../../../core/finance/format';
import { resolveFinanceConfig } from '../../../core/finance/config';
import { NO_PEOPLE_SOURCE, PEOPLE_DIRECTORY_SERVICE, personResolver, type PeopleDirectory, type PeopleDirectorySource, type PersonEntry } from '../../../core/people';
import { NO_ASSIGNMENTS_SOURCE, RESOURCE_ASSIGNMENTS_SERVICE, type ResourceAssignmentsSource, type StoredRate } from '../../../core/resources';
import { rateContextOf } from '../../../core/resources/cost';
import {
  cleanNote,
  cleanReason,
  DEFAULT_REVIEW,
  joinNotes,
  lockingVisa,
  OWN_TIMES_REVIEW,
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
} from '../../../core/timesheets';
import type { WorkspaceSession } from '../../workspace/session';
import { readDecider, readRow, type ReadDecider, type ReadRow } from './reads';

/** Capacité du catalogue qui porte « saisir pour une autre personne et lire le détail de toutes ». */
const MANAGE = 'timesheets.setFor';
/** Capacité du catalogue de la réestimation (droit nommé, D-260, D-261) : sans elle, aucune ligne du tableau ne l'offre. */
const REESTIMATE = 'timesheets.setRemaining';
/**
 * Lecture du catalogue qui rend les **affectations** d'un projet (BAO-5, groupe « Budget et charge ») : le prévu **des autres**
 * personnes en vient, il n'est donc rendu qu'à un compte qui la tient aussi (décision à blanc, sans trace). Le prévu de la personne du
 * compte lui est toujours rendu.
 */
const READ_ASSIGNMENTS = 'resources.project';
/**
 * R-c : capacité du catalogue « Viser les temps ». Le **même droit** lit les états et vise (m6) : `MANAGE` **et** `APPROVE` sur le projet,
 * décidés à blanc, et la lecture sans condition de tout élément du projet (un visa couvre tous les temps d'une personne dans le projet).
 */
const APPROVE = 'timesheets.approve';
/** Relance 8 (m4) : capacités du catalogue des autres gestes de la validation, décidées à blanc pour dire à l'écran ce qu'il offre. */
const SET_REVIEW = 'timesheets.setReviewSettings';
const REFUSE = 'timesheets.refuse';
const UNAPPROVE = 'timesheets.unapprove';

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
  /** Relance 9 (C1) : compte de l'auteur ; `null` : ligne posée avant `timesheets.0004_visa_author`. */
  created_by_account_id: string | null;
}
const visaLine = (v: VisaRow) => ({ start: v.period_start, end: v.period_end, state: v.state, row: v });
const VISA_COLUMNS = 'project_id, person_id, period_start, period_end, state, reason, created_at, created_by, created_by_account_id';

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

/** Ce que le gestionnaire sait de l'appel (lu par `access.status`, toujours permise). */
export interface Caller {
  /** Espace d'équipe ? */
  team: boolean;
}

/** Une case à écrire : `null` ou 0 retire le temps (et sa note). `note` (R-b) : absente, inchangée ; `null`, retirée. */
export interface CellInput {
  itemId: string;
  day: string;
  quantity: number | null;
  note?: string | null | undefined;
}

interface Scope {
  project: Project;
  def: MethodDefinition;
  workload: WorkloadConfig | null;
  /** Éléments vivants du projet que le compte lit. */
  items: Item[];
  d: ReadDecider;
}

const unknownItem = (): PosError => new PosError('NOT_FOUND', UNKNOWN_ITEM);
const unknownProject = (): PosError => new PosError('NOT_FOUND', UNKNOWN_PROJECT);
const NOT_CONFIGURED = 'La méthode de ce projet ne configure pas la charge : aucun temps ne se saisit.';
const NO_PERSON =
  'Votre compte n’est rattaché à aucune personne de la liste des personnes : demandez ce rattachement à un responsable (liste des personnes) avant de saisir des temps. Aucune personne n’est créée automatiquement.';
/**
 * Source S1 (D-274) — **proposition de la session, à confirmer** (demande S1-D1 au coordinateur, titulaire BAO-5) : lecteur des **taux
 * enregistrés**, personnes déjà résolues par BAO-5 (fusion : la personne gardée ; retirée : aucun taux), retrouvé par sa clé à
 * l'ouverture de l'espace, comme les autres lecteurs entre modules. Aucun module ne l'inscrit aujourd'hui : les taux sont dans les tables
 * de BAO-5, que ce module ne lit pas (et ne recopie pas : CH-12). Sans lui, la source du réalisé valorisé rend `null`, jamais un montant.
 * La clé et la forme sont à remplacer par la constante que BAO-5 écrira dans `src/core/resources`.
 */
const VALUED_RATES_SERVICE = 'resources.rates';
interface ValuedRatesSource {
  stored(): readonly StoredRate[] | null;
}
const NO_VALUED_RATES: ValuedRatesSource = { stored: () => null };

const toEntry = (r: EntryRow): TimeEntry => ({ itemId: r.item_id, personId: r.person_id, day: r.day, quantity: r.quantity, unit: r.unit });
const toEstimate = (r: RemainingRow): RemainingEstimate => ({ itemId: r.item_id, remaining: r.remaining, unit: r.unit, estimatedAt: r.updated_at, estimatedBy: r.updated_by });
const byName = (a: TimesheetPerson, b: TimesheetPerson): number => a.name.localeCompare(b.name, 'fr') || (a.id < b.id ? -1 : 1);

export class TimesheetsService {
  constructor(private readonly s: WorkspaceSession) {}

  private directory(): PeopleDirectory {
    return this.s.service<PeopleDirectorySource>(PEOPLE_DIRECTORY_SERVICE, () => NO_PEOPLE_SOURCE).directory();
  }

  /**
   * La personne de la liste du compte de l'appel : celle liée à ce compte (`people.accountId`). Espace individuel (aucun compte) : la
   * personne qui porte le nom du profil du poste, à l'écriture exacte (`sameName`). `null` : aucune — rien n'est créé en silence.
   */
  private selfOf(dir: PeopleDirectory, caller: Caller): PersonEntry | null {
    const actor = this.s.actor;
    const linked = dir.people.find((p) => p.accountId !== null && p.accountId === actor.id);
    if (linked || caller.team) return linked ?? null;
    return dir.people.find((p) => sameName(p.name, actor.name)) ?? null;
  }

  /**
   * Projet et éléments lus par le compte ; refus unique sinon (aucun signe d'existence). La décision est prise **avant** de charger quoi
   * que ce soit par les services du noyau (qui valident chaque élément et lèveraient une erreur portant un identifiant) : lignes relues
   * une à une (`readRow`, jamais d'exception), décision à blanc par élément. Ensuite, **seuls les éléments lus** sont chargés
   * (`items.list` borné à leurs identifiants) : un élément non lu qui ne se relit plus ne lève rien et ne dit rien. Un élément lu qui ne
   * se relit plus lève l'erreur d'intégrité ordinaire, celle qu'`items.get` rendrait à ce compte.
   */
  private scope(projectId: string): Scope {
    const row = this.s.db.get<{ deleted_at: string | null }>('SELECT deleted_at FROM projects WHERE id = ?', projectId);
    if (!row || row.deleted_at) throw unknownProject();
    const d = readDecider(this.s);
    const readIds = this.s.db
      .all<{ id: string }>('SELECT id FROM items WHERE project_id = ? AND deleted_at IS NULL', projectId)
      .filter((x) => {
        const r = readRow(this.s, x.id);
        return r !== null && !r.deleted && r.projectId === projectId && d.reads(r);
      })
      .map((x) => x.id);
    if (readIds.length === 0 && !d.project(projectId)) throw unknownProject();
    // La fiche du projet et sa méthode : une seule ligne de `projects`, d'un projet dont le compte lit la fiche ou au moins un élément.
    const project = this.s.projects.get(projectId);
    const def = this.s.projects.methodOf(project);
    const items = readIds.length > 0 ? this.s.items.list({ projectId, ids: readIds }) : [];
    return { project, def, workload: resolveFinanceConfig(def).config?.workload ?? null, items, d };
  }

  /** L'élément visé par une écriture, relu et décidé **avant tout** : inconnu, supprimé, d'un autre projet ou non lu, même refus. */
  private target(d: ReadDecider, projectId: string, itemId: string): ReadRow {
    const r = readRow(this.s, itemId);
    if (!r || r.deleted || r.projectId !== projectId || !d.reads(r)) throw unknownItem();
    return r;
  }

  /** Projet d'une écriture (après la décision par élément) : modifiable (ni supprimé, ni clôturé, ni archivé, ni prêté sans accord), charge configurée. */
  private writable(projectId: string): { project: Project; def: MethodDefinition; workload: WorkloadConfig } {
    const project = this.s.projects.get(projectId);
    this.s.projects.assertWritable(project);
    const def = this.s.projects.methodOf(project);
    const workload = resolveFinanceConfig(def).config?.workload;
    if (!workload) throw new PosError('VALIDATION', NOT_CONFIGURED);
    return { project, def, workload };
  }

  /** Nom canonique de la personne en charge de l'élément (champ de ressource du bloc `workload`, résolu par la liste : nom ou alias) ; `null` : aucune. */
  private chargeName(def: MethodDefinition, workload: WorkloadConfig, item: Pick<Item, 'typeKey' | 'fields'>, dir: PeopleDirectory): string | null {
    const cfg = workload.types.find((t) => t.typeKey === item.typeKey);
    const key = cfg?.resourceField ?? findType(def, item.typeKey)?.roles?.assignee;
    const value = key ? item.fields[key] : null;
    if (typeof value !== 'string' || normalizeName(value) === '') return null;
    return personResolver(dir).canonical(value);
  }

  /** Cette personne est-elle en charge de l'élément ? */
  private inCharge(def: MethodDefinition, workload: WorkloadConfig, item: Pick<Item, 'typeKey' | 'fields'>, self: PersonEntry | null, dir: PeopleDirectory): boolean {
    if (!self) return false;
    return this.chargeName(def, workload, item, dir) === normalizeName(self.name);
  }

  /** La personne de la liste en charge de l'élément ; `null` : aucune, ou un nom hors liste. */
  private ownerOf(def: MethodDefinition, workload: WorkloadConfig, item: Pick<Item, 'typeKey' | 'fields'>, dir: PeopleDirectory): PersonEntry | null {
    const name = this.chargeName(def, workload, item, dir);
    return name === null ? null : dir.people.find((p) => normalizeName(p.name) === name) ?? null;
  }

  /** Jour **local** du poste (comme les réunions et les rapports) : départ du reste à faire (R-a) et jour de référence de « À replanifier » (R-d). */
  private today(): string {
    return toIsoDate(new Date(this.s.now()));
  }

  /**
   * Étape 2 — restes à faire connus du projet pour la **charge** (clé `TIMESHEETS_REMAINING_SERVICE`, lue par `finance.workload` et par
   * le recalcul du contrôle d'accès en lecture partielle) : par élément ouvert qui a des temps comptés ou un reste réestimé, son reste
   * (`remainingByItem`, même calcul que le tableau), et le jour **local** du poste (comme les réunions et les rapports). Des nombres par élément, rien d'autre : ni personne, ni
   * jour, ni quantité saisie. `reads` : **seules les lignes des éléments pour lesquels il rend vrai sont comptées** — le consommateur en
   * lecture partielle y passe sa décision de lecture, rien d'un élément non lu n'entre dans le calcul. Ce lecteur ne décide aucun
   * droit lui-même : il n'est appelé que par des services du serveur, jamais par une méthode de l'API. Jamais d'erreur : `null`.
   */
  remainingForWorkload(projectId: string, reads?: (itemId: string) => boolean): WorkloadRemaining | null {
    try {
      const project = this.s.projects.get(projectId);
      const def = this.s.projects.methodOf(project);
      const workload = resolveFinanceConfig(def).config?.workload;
      if (!workload) return null;
      const keep = (itemId: string): boolean => reads === undefined || reads(itemId);
      const entries = this.s.db
        .all<EntryRow>('SELECT item_id, person_id, day, quantity, unit FROM timesheets_entries WHERE project_id = ?', projectId)
        .filter((e) => keep(e.item_id))
        .map(toEntry);
      const estimates = this.s.db
        .all<RemainingRow>('SELECT item_id, remaining, unit, updated_at, updated_by FROM timesheets_remaining WHERE project_id = ?', projectId)
        .filter((e) => keep(e.item_id))
        .map(toEstimate);
      const ids = [...new Set([...entries.map((e) => e.itemId), ...estimates.map((e) => e.itemId)])];
      // Seuls les éléments qui portent un temps ou une réestimation sont chargés (éléments supprimés écartés par `summarize`).
      const items = ids.length > 0 ? this.s.items.list({ projectId, ids }) : [];
      return { asOf: this.today(), byItem: remainingByItem(summarize(def, workload, items, entries, estimates).rows) };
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
   * Éléments : seuls les éléments vivants du projet (élément à la corbeille écarté) pour lesquels `reads` rend vrai ; rien d'un autre
   * élément n'entre, même dans `unratedQuantity`. Un jour n'apparaît que s'il porte un temps qui a un taux appliqué ; un élément sans
   * aucun tel temps est absent. **Aucun contrôle de droit ici** : seul son consommateur le fait ; jamais appelé par une méthode de
   * l'API. Jamais d'erreur : projet inconnu ou à la corbeille, charge non configurée, aucun lecteur des taux, `reads` qui lève : `null`.
   */
  valuedForEarnedValue(projectId: string, options: { until: string; reads?: (itemId: string) => boolean }): ValuedByItem | null {
    try {
      const row = this.s.db.get<{ deleted_at: string | null }>('SELECT deleted_at FROM projects WHERE id = ?', projectId);
      if (!row || row.deleted_at) return null;
      const context = rateContextOf(resolveFinanceConfig(this.s.projects.methodOf(this.s.projects.get(projectId))));
      if (!context) return null;
      const rates = this.s.service<ValuedRatesSource>(VALUED_RATES_SERVICE, () => NO_VALUED_RATES).stored();
      if (!rates) return null;
      const listed = new Set(this.directory().people.map((p) => p.id));
      const input: ValuedInput = { rates, context, resolvePerson: (personId) => (listed.has(personId) ? personId : null) };
      const counted = new Set(
        this.s.db
          .all<{ id: string }>('SELECT id FROM items WHERE project_id = ? AND deleted_at IS NULL', projectId)
          .map((r) => r.id)
          .filter((id) => options.reads === undefined || options.reads(id)),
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
      for (const [itemId, list] of perItem) {
        // Jour porté par un temps qui a un taux : sa quantité comptée dépasse sa quantité sans taux.
        const days = valueActuals(list, input, daily)
          .periods.filter((p) => p.quantity > p.unratedQuantity)
          .map((p): ValuedItemActual => ({ date: p.key, amount: p.cost }));
        if (days.length > 0) byItem.set(itemId, days);
      }
      return { currency: context.currency, unit: context.unit, byItem, unratedQuantity: all.total.unratedQuantity, otherUnitEntries: all.otherUnitEntries };
    } catch {
      return null;
    }
  }

  week(projectId: string, weekOf: string, personId: string | undefined, caller: Caller): TimesheetWeek {
    const sc = this.scope(projectId);
    const dir = this.directory();
    const self = this.selfOf(dir, caller);
    const canManage = sc.d.may(MANAGE, projectId);
    let person: PersonEntry | null = self;
    if (personId !== undefined && personId !== self?.id) {
      // Le droit se décide avant l'existence : sans lui, rien n'est dit de cette personne.
      if (!canManage) throw new PosError('FORBIDDEN', 'Vous lisez seulement vos propres temps dans ce projet.');
      person = dir.people.find((p) => p.id === personId) ?? null;
      if (!person) throw new PosError('NOT_FOUND', 'Cette personne n’est pas dans la liste des personnes.');
    }
    const days = weekDays(weekOf);
    const named = (p: PersonEntry): TimesheetPerson => ({ id: p.id, name: p.name });
    const base = {
      projectId,
      days,
      team: caller.team,
      self: self ? named(self) : null,
      canManage,
      people: (canManage ? dir.people.map(named) : self ? [named(self)] : []).sort(byName),
      person: person ? named(person) : null,
      personAliases: person ? [...person.aliases] : [],
    };
    if (!sc.workload) return { ...base, configured: false, unit: null, rows: [], otherUnitEntries: 0 };
    const unit = sc.workload.unit;
    const types = new Map(sc.workload.types.map((t, i) => [t.typeKey, i]));
    // R-b (D-265, question 16) : la note n'est lue que pour la personne elle-même ou avec le droit de détail (la grille d'une autre
    // personne exige déjà ce droit, plus haut : la garde est redite ici, au seul endroit où la note sort du serveur).
    const withNotes = person !== null && (person.id === self?.id || canManage);
    const entries = person
      ? this.s.db.all<NotedRow>(
          'SELECT item_id, person_id, day, quantity, unit, note FROM timesheets_entries WHERE project_id = ? AND person_id = ? AND day >= ? AND day <= ? ORDER BY day',
          projectId,
          person.id,
          days[0]!,
          days[6]!,
        )
      : [];
    let otherUnitEntries = 0;
    const rows = sc.items
      .filter((i) => types.has(i.typeKey))
      .sort((a, b) => types.get(a.typeKey)! - types.get(b.typeKey)! || a.ref.localeCompare(b.ref, 'fr', { numeric: true }) || (a.id < b.id ? -1 : 1))
      .flatMap((i) => {
        const mine = entries.filter((e) => e.item_id === i.id);
        // Un temps d'une autre unité n'est ni affiché ni compté : sa note non plus (m11).
        const cells = mine.filter((e) => e.unit === unit).map((e) => ({ day: e.day, quantity: e.quantity, ...(withNotes && e.note !== null ? { note: e.note } : {}) }));
        otherUnitEntries += mine.length - cells.length;
        const category = stateCategory(sc.def, i.typeKey, i.state);
        const status = category === 'cancelled' ? ('cancelled' as const) : category === 'done' ? ('done' as const) : ('open' as const);
        // R-a (D-264, question 9 : « Autorisé ») : un élément terminé ou annulé est rendu même sans temps de la semaine — un temps s'y saisit
        // (saisie tardive) ; l'écran le range dans un groupe replié.
        // Étape 3 (D-274) : la personne **affichée** (pas celle du compte) est-elle en charge de cet élément lu ? Sert au dépliage de la
        // feuille tous projets ; le champ de ressource d'un élément lu est déjà lisible par ce compte.
        const charge = this.inCharge(sc.def, sc.workload!, i, person, dir) ? { inCharge: true as const } : {};
        return [{ itemId: i.id, ref: i.ref, title: i.title, typeKey: i.typeKey, status, cells, ...charge }];
      });
    const out: TimesheetWeek = { ...base, configured: true, unit, rows, otherUnitEntries };
    // R-c : verrou des jours de la personne affichée et, à elle-même ou au viseur seulement, ses périodes refusées avec leur motif.
    const review = this.reviewOf(projectId);
    if (review.mode === 'visa' && person) {
      const visas = this.countedVisas(projectId, dir, caller, person.id).map(visaLine);
      const locks = days.flatMap((d) => {
        const v = lockingVisa(d, visas);
        return v ? [{ day: d, approvedAt: v.row.created_at, approvedBy: v.row.created_by }] : [];
      });
      const mayReadRefusals = person.id === self?.id || this.reviewer(sc.d, projectId);
      const week = { start: days[0]!, end: days[6]! };
      const refusals = mayReadRefusals
        ? visas.filter((v) => v.state === 'refused' && overlaps(v, week)).map((v) => ({ start: v.start, end: v.end, reason: v.row.reason ?? '', refusedAt: v.row.created_at }))
        : [];
      out.review = { mode: 'visa', period: review.period, locks, refusals };
    }
    return out;
  }

  summary(projectId: string, caller: Caller): TimesheetSummary {
    const sc = this.scope(projectId);
    const canManage = sc.d.may(MANAGE, projectId);
    const mayReestimate = sc.d.may(REESTIMATE, projectId);
    // Le prévu des autres : le détail par personne **et** la lecture des affectations (même décision qu'un appel direct, sans trace).
    const plannedOfOthers = canManage && sc.d.may(READ_ASSIGNMENTS, projectId);
    if (!sc.workload) {
      return { projectId, asOf: this.today(), configured: false, unit: null, canManage, rows: [], totals: { planned: 0, actual: 0, remaining: 0, variance: 0 }, otherUnitEntries: 0, otherUnitEstimates: 0 };
    }
    const dir = this.directory();
    const self = this.selfOf(dir, caller);
    const read = new Set(sc.items.map((i) => i.id));
    const entries = this.s.db
      .all<EntryRow>('SELECT item_id, person_id, day, quantity, unit FROM timesheets_entries WHERE project_id = ?', projectId)
      .filter((e) => read.has(e.item_id))
      .map(toEntry);
    const estimates = this.s.db
      .all<RemainingRow>('SELECT item_id, remaining, unit, updated_at, updated_by FROM timesheets_remaining WHERE project_id = ?', projectId)
      .filter((e) => read.has(e.item_id))
      .map(toEstimate);
    const core = summarize(sc.def, sc.workload, sc.items, entries, estimates);
    // Temps d'une autre unité : un **nombre de saisies** (personne × jour). Sans le droit de détail, seules celles du compte sont dites.
    const otherUnit = (itemId?: string): number =>
      entries.filter((e) => e.unit !== sc.workload!.unit && (itemId === undefined || e.itemId === itemId) && (canManage || e.personId === self?.id)).length;
    const nameOf = new Map(dir.people.map((p) => [p.id, p.name]));
    const itemOf = new Map(sc.items.map((i) => [i.id, i]));
    // Étape 2 — prévu par personne d'après les affectations de BAO-5 (part × charge), lues par la clé de service du module `resources`
    // (des noms et des parts, ni taux ni coût) et **des seuls éléments lus** ; sans module ou sans affectation : tout le prévu à la
    // personne en charge de l'élément. Une part sans personne de la liste n'est rendue sous aucun nom. Rendu : à chacun **le sien**
    // (`minePlanned`) ; celui des autres seulement avec `plannedOfOthers` — sans lui, ni nombre prévu ni personne citée pour sa seule part.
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
        canReestimate: r.status === 'open' && mayReestimate && (canManage || this.inCharge(sc.def, sc.workload!, itemOf.get(r.itemId)!, self, dir)),
      };
      const minePlanned = self ? planned.get(self.id) : undefined;
      if (minePlanned !== undefined) out.minePlanned = minePlanned;
      if (canManage) {
        // Trié par nom, jamais par quantité : aucun classement. Personne retirée de la liste : comptée, sans nom, à la fin.
        const actualOf = new Map(byPerson.map((p) => [p.personId, p.actual]));
        const shown = plannedOfOthers ? planned : new Map<string, number>();
        out.byPerson = [...new Set([...actualOf.keys(), ...shown.keys()])]
          .map((personId) => ({ personId, name: nameOf.get(personId) ?? null, actual: actualOf.get(personId) ?? 0, ...(shown.has(personId) ? { planned: shown.get(personId)! } : {}) }))
          .sort((a, b) => (a.name === null ? 1 : 0) - (b.name === null ? 1 : 0) || (a.name ?? '').localeCompare(b.name ?? '', 'fr') || (a.personId < b.personId ? -1 : 1));
      }
      return out;
    });
    const out: TimesheetSummary = { projectId, asOf: this.today(), configured: true, unit: core.unit, canManage, rows, totals: core.totals, otherUnitEntries: otherUnit(), otherUnitEstimates: core.otherUnitEstimates };
    // R-c (D-265, question 20 : « Compté tout de suite ») : tout est compté ; au seul responsable, en mode visa, la part qu'aucun visa posé
    // ne couvre (refusée comprise), sur les seuls temps comptés (éléments lus, unité de la méthode).
    if (canManage && this.reviewOf(projectId).mode === 'visa') {
      const visas = new Map<string, ReturnType<typeof visaLine>[]>();
      for (const v of this.countedVisas(projectId, dir, caller)) visas.set(v.person_id, [...(visas.get(v.person_id) ?? []), visaLine(v)]);
      const counted = new Set(core.rows.map((r) => r.itemId));
      out.notReviewed = roundAmount(
        entries.filter((e) => e.unit === sc.workload!.unit && counted.has(e.itemId) && lockingVisa(e.day, visas.get(e.personId) ?? []) === null).reduce((n, e) => n + e.quantity, 0),
      );
    }
    // Personnes retirées : compte de toutes leurs saisies du projet (éléments à la corbeille compris) — rendu seulement à qui lit, sans
    // condition, tout élément du projet (jamais un nombre tiré d'éléments que le compte ne lit pas).
    if (canManage && sc.d.allItems(projectId)) {
      out.removedPeople = this.s.db
        .all<{ person_id: string; n: number }>('SELECT person_id, COUNT(*) AS n FROM timesheets_entries WHERE project_id = ? GROUP BY person_id ORDER BY person_id', projectId)
        .filter((r) => !nameOf.has(r.person_id))
        .map((r) => ({ personId: r.person_id, entries: Number(r.n) }));
    }
    return out;
  }

  /**
   * Enregistre des temps (valeurs absolues par case). `personId` absent : la personne du compte de l'appel (« chacun saisit les siens »,
   * droit nommé `timesheets.set` déjà contrôlé par le dispatcher : un compte qui ne le tient pas n'arrive pas ici, D-260 et D-261) ;
   * présent : une personne de la liste, avec le droit `timesheets.setFor` (déjà contrôlé par le dispatcher, redécidé ici sans trace).
   * Tout est refusé si une case l'est ; rien n'est écrit avant la fin des contrôles.
   */
  set(projectId: string, personId: string | undefined, cells: readonly CellInput[], caller: Caller, expectedSelf?: string): TimesheetWriteResult {
    return this.s.tx(() => {
      // 1. Décision par élément, avant toute lecture du projet : même refus pour « inconnu » et « non lu ».
      const d = readDecider(this.s);
      const targets = new Map<string, ReadRow>();
      for (const c of cells) if (!targets.has(c.itemId)) targets.set(c.itemId, this.target(d, projectId, c.itemId));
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
      const self = this.selfOf(dir, caller);
      let person: PersonEntry;
      if (personId === undefined) {
        if (!self) throw new PosError('FORBIDDEN', NO_PERSON);
        // La grille affichée était celle d'une personne : si le compte n'est plus rattaché à elle, rien n'est écrit pour une autre.
        if (expectedSelf !== undefined && expectedSelf !== self.id) {
          throw new PosError('CONFLICT', 'Votre compte n’est plus rattaché à la personne dont la feuille était affichée : rien n’a été enregistré. Rechargez la feuille de temps.');
        }
        person = self;
      } else {
        if (personId !== self?.id && !d.may(MANAGE, projectId)) throw new PosError('FORBIDDEN', 'Vous saisissez seulement vos propres temps dans ce projet.');
        const found = dir.people.find((p) => p.id === personId);
        if (!found) throw new PosError('VALIDATION', 'Cette personne n’est pas dans la liste des personnes : choisissez une personne de la liste.', [{ path: 'personId', message: 'Personne hors liste.' }]);
        person = found;
      }
      // 4. R-a (D-264, question 9 : « Autorisé ») : un temps nouveau se saisit aussi sur un élément terminé ou annulé (saisie tardive) ;
      //    un terminé garde un reste nul, un annulé n'a pas de reste (`summarize`).
      const existing = (c: CellInput) =>
        this.s.db.get<{ quantity: number; unit: string; note: string | null }>('SELECT quantity, unit, note FROM timesheets_entries WHERE item_id = ? AND person_id = ? AND day = ?', c.itemId, person.id, c.day);
      // 5. Ce qui change, case par case (rien n'est écrit avant la fin des contrôles).
      const plan = cells.map((c) => {
        const quantity = c.quantity === null ? 0 : roundAmount(c.quantity);
        const before = existing(c);
        // R-b (m10) : note absente = inchangée ; sinon rognée, vide = retirée. Retirer le temps retire sa note (la ligne disparaît).
        const note = c.note === undefined ? (before?.note ?? null) : cleanNote(c.note);
        const action = quantity <= 0 ? (before ? ('remove' as const) : ('none' as const)) : !before || before.quantity !== quantity || before.unit !== workload.unit || before.note !== note ? ('write' as const) : ('none' as const);
        return { c, quantity, note, action };
      });
      // 6. R-c (m13, m15) : en mode visa, un jour couvert par un visa posé de la personne est verrouillé — saisie tardive sur un élément
      //    terminé ou annulé comprise ; la réestimation du reste ne l'est pas. Repasser en « Pas de validation » lève le verrou.
      const changedDays = [...new Set(plan.filter((x) => x.action !== 'none').map((x) => x.c.day))];
      const posed = changedDays.length > 0 ? this.visasOf(projectId, person.id) : [];
      const visas = posed.map(visaLine);
      if (this.reviewOf(projectId).mode === 'visa') {
        // Relance 9 (C1) : en équipe, un visa posé par le compte lié à la personne ne verrouille rien.
        const counted = posed.filter(this.counts(dir, caller)).map(visaLine);
        for (const d of changedDays) {
          const v = lockingVisa(d, counted);
          if (v) throw new PosError('CONFLICT', `${lockMessage(v.row.created_at, v.row.created_by)} Rien n’a été enregistré.`);
        }
      }
      // 7. Écriture : unité de la méthode au moment de la saisie, qui a saisi et quand.
      let written = 0;
      let removed = 0;
      const now = this.s.now();
      const by = this.s.actor.name;
      for (const { c, quantity, note, action } of plan) {
        if (action === 'none') continue;
        if (action === 'remove') {
          this.s.db.run('DELETE FROM timesheets_entries WHERE item_id = ? AND person_id = ? AND day = ?', c.itemId, person.id, c.day);
          removed += 1;
        } else {
          this.s.db.run(
            `INSERT INTO timesheets_entries (project_id, item_id, person_id, day, quantity, unit, updated_at, updated_by, note) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
             ON CONFLICT (item_id, person_id, day) DO UPDATE SET project_id = excluded.project_id, quantity = excluded.quantity, unit = excluded.unit,
               updated_at = excluded.updated_at, updated_by = excluded.updated_by, note = excluded.note`,
            projectId,
            c.itemId,
            person.id,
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
          this.s.db.run('DELETE FROM timesheets_visas WHERE project_id = ? AND person_id = ? AND period_start = ? AND period_end = ?', projectId, person.id, v.start, v.end);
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
  setRemaining(projectId: string, itemId: string, remaining: number | null, caller: Caller): TimesheetSummary {
    this.s.tx(() => {
      const d = readDecider(this.s);
      const t = this.target(d, projectId, itemId);
      const { def, workload } = this.writable(projectId);
      if (!workload.types.some((x) => x.typeKey === t.typeKey)) {
        throw new PosError('VALIDATION', `« ${t.title} » est d’un type qui ne porte pas de charge dans la méthode de ce projet : il n’a pas de reste à faire.`);
      }
      const dir = this.directory();
      if (!d.may(MANAGE, projectId) && !this.inCharge(def, workload, t, this.selfOf(dir, caller), dir)) {
        throw new PosError('FORBIDDEN', 'Le reste à faire d’un élément est réestimé par la personne en charge de l’élément ou par un responsable du projet.');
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
    return this.summary(projectId, caller);
  }

  /**
   * Efface les temps du projet d'une personne **retirée de la liste** (ses temps restaient comptés, sans nom). Refusé pour une personne
   * encore dans la liste : ses temps se corrigent dans la grille. Droit `timesheets.setFor` (dispatcher, redécidé ici sans trace).
   */
  erasePerson(projectId: string, personId: string, caller: Caller): TimesheetSummary {
    this.s.tx(() => {
      const sc = this.scope(projectId);
      // Tous les temps de la personne dans le projet sont effacés : il faut le droit, **et** lire sans condition tout élément du projet.
      if (!sc.d.may(MANAGE, projectId) || !sc.d.allItems(projectId)) {
        throw new PosError('FORBIDDEN', 'Effacer les temps d’une personne retirée de la liste revient à un responsable du projet qui lit tous ses éléments.');
      }
      this.s.projects.assertWritable(sc.project);
      if (this.directory().people.some((p) => p.id === personId)) {
        throw new PosError('VALIDATION', 'Cette personne est dans la liste des personnes : ses temps se corrigent dans la grille, ils ne s’effacent pas en bloc.');
      }
      const n = this.s.db.run('DELETE FROM timesheets_entries WHERE project_id = ? AND person_id = ?', projectId, personId).changes;
      if (n === 0) throw new PosError('NOT_FOUND', 'Aucun temps de cette personne dans ce projet.');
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
    return this.summary(projectId, caller);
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
   * Aucun droit contrôlé ici (c'est `people.merge` qui est décidée), aucun événement (la liste des personnes n'en inscrit pas).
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
    return new Set(rows.filter((p) => projectWriteRefusal({ status: p.status, deletedAt: p.deleted_at }) === null).map((p) => p.id));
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

  /**
   * Relance 9 (C1, contre-relecture de niveau 3) : **en équipe, un visa de ses propres temps ne vaut jamais**, quel que soit l'ordre des
   * gestes (compte délié de la personne, visa, compte relié : la garde de `decide` ne voit alors rien). Règle lue **à chaque lecture et au
   * verrou**, sans rien écrire : une ligne dont l'auteur est le compte **aujourd'hui lié** à la personne visée ne compte pas. L'auteur est
   * son compte (`created_by_account_id`) ; pour une ligne posée avant cette colonne, son nom (`created_by`) comparé au nom et aux autres
   * écritures de la personne liée (le nom d'un compte fait foi : une personne liée porte le nom de son compte). Espace individuel : tout
   * compte (le compte y est seul, il vise ses propres temps — relance 8, m3). Rien n'est retiré : de retour en espace individuel, ou le
   * compte délié, la ligne vaut de nouveau.
   */
  private counts(dir: PeopleDirectory, caller: Caller): (v: VisaRow) => boolean {
    if (!caller.team) return () => true;
    const people = new Map(dir.people.map((p) => [p.id, p]));
    return (v) => {
      const person = people.get(v.person_id);
      if (!person || person.accountId === null) return true;
      if (v.created_by_account_id !== null) return v.created_by_account_id !== person.accountId;
      return !sameName(v.created_by, person.name) && !person.aliases.some((a) => sameName(a, v.created_by));
    };
  }

  /** Visas et refus **qui comptent** (C1) dans le projet, d'une personne ou de toutes. */
  private countedVisas(projectId: string, dir: PeopleDirectory, caller: Caller, personId?: string): VisaRow[] {
    return this.visasOf(projectId, personId).filter(this.counts(dir, caller));
  }

  /** Le viseur (m6) : le même droit lit les états et vise — décision à blanc, sans trace. */
  private reviewer(d: ReadDecider, projectId: string): boolean {
    return d.may(MANAGE, projectId) && d.may(APPROVE, projectId) && d.allItems(projectId);
  }

  /** Temps d'une personne (ou de toutes) sur les éléments vivants et lus du projet, entre deux jours inclus. */
  private reviewEntries(projectId: string, items: readonly Item[], range?: PeriodRange, personId?: string): EntryRow[] {
    const live = new Set(items.map((i) => i.id));
    return this.s.db
      .all<EntryRow>('SELECT item_id, person_id, day, quantity, unit FROM timesheets_entries WHERE project_id = ? ORDER BY day', projectId)
      .filter((e) => live.has(e.item_id) && (personId === undefined || e.person_id === personId) && (range === undefined || (range.start <= e.day && e.day <= range.end)));
  }

  /**
   * Réglage et, au viseur en mode visa, les états par (personne, période). Tout lecteur du projet le lit ; un compte qui ne lit pas le
   * projet reçoit le refus d'un projet inconnu (`scope`, m6).
   */
  reviewSettings(projectId: string, caller: Caller): TimesheetReviewSettings {
    const sc = this.scope(projectId);
    const settings = this.reviewOf(projectId);
    const canManage = sc.d.may(MANAGE, projectId);
    const canReview = this.reviewer(sc.d, projectId);
    // m4 : un geste par droit du catalogue, décidé à blanc — l'écran n'offre que ceux-là (aucun refus inscrit par l'écran).
    const gestures = {
      settings: canManage && sc.d.may(SET_REVIEW, projectId),
      approve: canReview,
      refuse: canReview && sc.d.may(REFUSE, projectId),
      unapprove: canReview && sc.d.may(UNAPPROVE, projectId),
    };
    const out: TimesheetReviewSettings = { projectId, asOf: this.today(), mode: settings.mode, period: settings.period, canManage, canReview, gestures };
    if (!canReview || settings.mode !== 'visa') return out;
    // m3 : en équipe, la personne du compte n'a aucun geste sur ses propres périodes.
    const dir = this.directory();
    const ownId = caller.team ? this.selfOf(dir, caller)?.id ?? null : null;
    const unit = sc.workload?.unit ?? null;
    const today = this.today();
    const nameOf = new Map(dir.people.map((p) => [p.id, p.name]));
    // Relance 9 (C1) : en équipe, une ligne posée par le compte lié à la personne ne compte pas — ni état, ni trace, ni motif rendus ;
    // les périodes qu'elle couvre restent « à viser » et portent `voided`.
    const posed = this.visasOf(projectId);
    const counts = this.counts(dir, caller);
    const visas = posed.filter(counts);
    const voided = posed.filter((v) => !counts(v));
    const rows = new Map<string, TimesheetReviewPeriodRow & { visa: VisaRow | null }>();
    const rowFor = (personId: string, range: PeriodRange, visa: VisaRow | null) => {
      const key = `${personId}|${range.start}|${range.end}`;
      let r = rows.get(key);
      if (!r) {
        r = { personId, name: nameOf.get(personId) ?? null, start: range.start, end: range.end, state: 'open', quantity: 0, entries: 0, visa };
        rows.set(key, r);
      }
      return r;
    };
    for (const v of visas) rowFor(v.person_id, { start: v.period_start, end: v.period_end }, v);
    for (const e of this.reviewEntries(projectId, sc.items)) {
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
        if (ownId !== null && r.personId === ownId) row.own = true;
        if (voided.some((v) => v.person_id === r.personId && overlaps({ start: v.period_start, end: v.period_end }, r))) row.voided = true;
        if (visa) {
          row.decidedAt = visa.created_at;
          row.decidedBy = visa.created_by;
          if (visa.reason !== null) row.reason = visa.reason;
        }
        return row;
      })
      .filter((r) => r.entries > 0 || r.decidedAt !== undefined)
      .sort((a, b) => (a.start < b.start ? -1 : a.start > b.start ? 1 : 0) || (a.name ?? '\uffff').localeCompare(b.name ?? '\uffff', 'fr') || (a.personId < b.personId ? -1 : 1));
    return out;
  }

  /** Règle la validation des temps du projet (droit `timesheets.setFor`) ; une ligne au Journal si le réglage change, sans nom de personne. */
  setReviewSettings(projectId: string, mode: ReviewMode, period: ReviewPeriod, caller: Caller): TimesheetReviewSettings {
    this.s.tx(() => {
      const sc = this.scope(projectId);
      if (!sc.d.may(MANAGE, projectId)) throw new PosError('FORBIDDEN', 'La validation des temps se règle par qui gère les temps du projet.');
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
    return this.reviewSettings(projectId, caller);
  }

  /**
   * Vise (`approved`), refuse (`refused`, motif obligatoire) ou retire (`null`) la décision posée sur une (personne, période). Le viseur
   * seul (m6) ; projet modifiable. **Aucune ligne au Journal** (B2) : la trace (qui, quand) est dans la ligne du visa.
   */
  decide(projectId: string, personId: string, range: PeriodRange, decision: 'approved' | 'refused' | null, reasonIn: string | null, caller: Caller): TimesheetReviewSettings {
    this.s.tx(() => {
      const sc = this.scope(projectId);
      if (!this.reviewer(sc.d, projectId)) {
        throw new PosError('FORBIDDEN', 'Viser les temps d’une personne revient à qui gère les temps du projet, tient le droit « Viser les temps » et lit tous ses éléments.');
      }
      // m3 (décision de la coordination, en attendant le sujet « équipe et droits ») : seul (espace individuel, `caller.team` faux), le
      // compte vise ses propres temps ; en équipe, ni visa, ni refus, ni retrait sur ses propres temps — la période reste où elle est.
      if (caller.team && personId === this.selfOf(this.directory(), caller)?.id) throw new PosError('FORBIDDEN', OWN_TIMES_REVIEW);
      this.s.projects.assertWritable(sc.project);
      const key = [projectId, personId, range.start, range.end] as const;
      const posed = this.s.db.get<VisaRow>(`SELECT ${VISA_COLUMNS} FROM timesheets_visas WHERE project_id = ? AND person_id = ? AND period_start = ? AND period_end = ?`, ...key);
      // Relance 9 (C1) : une ligne posée par le compte lié à la personne ne compte pas — un autre viseur la retire, ou décide comme si elle
      // n'était pas là (elle est alors remplacée).
      const counts = this.counts(this.directory(), caller);
      const exact = posed && counts(posed) ? posed : undefined;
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
      if (this.reviewEntries(projectId, sc.items, range, personId).length === 0) throw new PosError('VALIDATION', 'Cette période ne porte aucun temps de cette personne : rien à viser.');
      const reason = decision === 'refused' ? cleanReason(reasonIn ?? '') : null;
      if (decision === 'refused' && reason === null) throw new PosError('VALIDATION', 'Le motif du refus est obligatoire.', [{ path: 'reason', message: 'Motif vide.' }]);
      if (exact) {
        if (exact.state === 'approved' && decision === 'refused') throw new PosError('VALIDATION', 'Cette période est visée : retirez d’abord le visa pour la refuser.');
        if (exact.state === 'approved' && decision === 'approved') return;
        this.s.db.run(
          'UPDATE timesheets_visas SET state = ?, reason = ?, created_at = ?, created_by = ?, created_by_account_id = ? WHERE project_id = ? AND person_id = ? AND period_start = ? AND period_end = ?',
          decision,
          reason,
          this.s.now(),
          this.s.actor.name,
          this.s.actor.id,
          ...key,
        );
        return;
      }
      // m5 : deux périodes d'une même personne ne se chevauchent jamais.
      const over = this.visasOf(projectId, personId).filter((v) => overlaps({ start: v.period_start, end: v.period_end }, range));
      const other = over.find(counts);
      if (other) {
        throw new PosError(
          'VALIDATION',
          `Cette période chevauche ${other.state === 'approved' ? 'un visa' : 'un refus'} posé du ${formatDateFr(other.period_start)} au ${formatDateFr(other.period_end)} : retirez-le d’abord, ou revenez à la période de ce réglage.`,
        );
      }
      // Les lignes sans effet que la période chevauche (celle de la même période comprise) cèdent la place : sans ligne au Journal (B2).
      for (const v of over) this.s.db.run('DELETE FROM timesheets_visas WHERE project_id = ? AND person_id = ? AND period_start = ? AND period_end = ?', projectId, personId, v.period_start, v.period_end);
      this.s.db.run(`INSERT INTO timesheets_visas (${VISA_COLUMNS}) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`, ...key, decision, reason, this.s.now(), this.s.actor.name, this.s.actor.id);
    });
    return this.reviewSettings(projectId, caller);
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
