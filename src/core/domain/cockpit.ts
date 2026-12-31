/**
 * Cockpit d'un projet (UC-15) : synthèse calculée uniquement à partir des objets réels et de la
 * configuration de la méthode (traits, rôles, catégories d'état, indicateur `blocked`). Aucun libellé
 * métier n'est interprété.
 */
import type { MeetingHours } from '../contracts/api/meetings';
import type { Item } from '../contracts/entities';
import { viewShows, type ViewScope } from './view-scope';
import type { MethodDefinition, ObjectTypeDef, StateCategory } from '../contracts/method';
import { compareMeetings, meetingIsOver } from '../meetings/order';
import { toIsoDate } from './dates';
import { findState, findType, findWorkflow, roleDate } from './method-model';
import { evaluateRules } from './rules';
import { OPEN_STATE_CATEGORIES } from './dashboard';
import { resolveFinanceConfig } from '../finance/config';
import { resolveQualityConfig } from '../quality/config';
import { formatAmount, roundAmount } from '../finance/format';
import { otherUnitEstimatesText, otherUnitText, timesheetMeasures, unknownRemainingText, type TimesheetMeasuresInput } from '../timesheets';
import { computeWbsRollups, WBS_NO_LOAD_TEXT } from './wbs-rollup';
import { buildWbsTree } from './wbs-tree';
import { dueOr, hasDueRule, type BoardMarks } from './work-due';

export interface CockpitEntry {
  id: string;
  ref: string;
  title: string;
  typeLabel: string;
  stateLabel: string | null;
  /** Date utile à l'affichage (échéance, date de réunion…), AAAA-MM-JJ. */
  date: string | null;
  /** Nom de la date quand elle n'est pas une échéance (« Date prévue ») : elle ne se dit ni en retard, ni à reporter (D-1225). */
  dateLabel?: string;
  assignee: string | null;
  /** Heures de la prochaine réunion, si elles sont données au calcul ; absentes : journée entière, ou autre élément. */
  hours?: MeetingHours;
}

/** Ce que le calcul ne lit pas dans les éléments pour désigner la prochaine réunion : les heures par réunion, et l'instant présent. */
export interface CockpitMeetings {
  hours: ReadonlyMap<string, MeetingHours>;
  /** Retire une réunion du jour déjà finie. Sans effet si `today` n'est pas le jour de cet instant (rapport daté d'un autre jour). */
  now?: Date | undefined;
}

export interface TypeProgress {
  typeKey: string;
  label: string;
  total: number;
  done: number;
  cancelled: number;
  open: number;
  /** Part terminée parmi les objets non annulés (0 à 1) ; null si aucun. */
  ratio: number | null;
}

export interface Cockpit {
  progress: TypeProgress[];
  overdue: CockpitEntry[];
  blocked: CockpitEntry[];
  /** Actions ouvertes et non bloquées, par échéance puis par référence. */
  openActions: CockpitEntry[];
  nextAction: CockpitEntry | null;
  /**
   * Audit du 21/12/2026 (ERG-11) : première action ouverte qui n'est pas déjà « En retard » — l'encart « Prochaine action » du
   * tableau de bord ne répète pas une ligne de l'encart « En retard ». `nextAction` reste inchangée (rapports, communications).
   */
  nextActionOnTime: CockpitEntry | null;
  pendingDecisions: CockpitEntry[];
  nextMeeting: CockpitEntry | null;
  nextMilestone: CockpitEntry | null;
  /** Éléments ouverts à échéance aujourd'hui ou plus tard : mêmes types que `overdue` ; un élément bloqué reste dans `blocked`. */
  upcoming: CockpitEntry[];
  /** Jalons ouverts dont la date est passée, du plus ancien au plus récent (`nextMilestone` ne montre que le prochain à venir). */
  lateMilestones: CockpitEntry[];
  /** Vrai si la méthode ne définit aucun type de trait `milestone`. */
  noMilestoneType: boolean;
  /** Vrai si la méthode ne définit aucun type de trait `meeting`. */
  noMeetingType: boolean;
  /** Objets ouverts qui déclenchent une alerte de contrôle (UC-11), avec les messages. */
  warnings: (CockpitEntry & { messages: string[] })[];
}

const OPEN: (StateCategory | null)[] = ['todo', 'active', null];

export function cockpitEntry(def: MethodDefinition, item: Item, date: string | null): CockpitEntry {
  const type = findType(def, item.typeKey);
  const state = findState(findWorkflow(def, item.typeKey), item.state);
  const assigneeKey = type?.roles?.assignee;
  const assignee = assigneeKey ? item.fields[assigneeKey] : null;
  return {
    id: item.id,
    ref: item.ref,
    title: item.title,
    typeLabel: type?.label ?? item.typeKey,
    stateLabel: state?.label ?? null,
    date,
    assignee: typeof assignee === 'string' ? assignee : null,
  };
}

/**
 * **Règle unique** des échéances : éléments ouverts, quel que soit leur type, dont le rôle « échéance » porte une date, par date puis par
 * référence. « En retard » et « À venir » (tableau de bord, export) comme « À faire cette semaine » (« Mon travail ») la lisent : un risque
 * qui passera en retard est annoncé avant.
 */
export function openDue(def: MethodDefinition, items: readonly Item[]): (CockpitEntry & { date: string })[] {
  return items
    .filter((i) => !i.deletedAt && OPEN.includes(findState(findWorkflow(def, i.typeKey), i.state)?.category ?? null))
    .map((i) => cockpitEntry(def, i, dueOr(def, i, roleDate(findType(def, i.typeKey), i.fields, 'due'))))
    .filter((e): e is CockpitEntry & { date: string } => e.date !== null)
    .sort(byDateThenRef);
}

/** Ordre des références, créé une seule fois (EC-19, R-5) : même ordre que `localeCompare(…, 'fr', { numeric: true })`. */
const REF_ORDER = new Intl.Collator('fr', { numeric: true });

/** Par date, sans date à la fin, puis par référence. */
export function byDateThenRef(a: CockpitEntry, b: CockpitEntry): number {
  if (a.date !== b.date) return (a.date ?? '9999') < (b.date ?? '9999') ? -1 : 1;
  return REF_ORDER.compare(a.ref, b.ref);
}

/**
 * Encart « liste d'une vue » d'un tableau de bord composé (UC-08, écart EC-13) : éléments des types de la vue dont la
 * catégorie d'état est retenue (éléments ouverts par défaut, types sans workflow compris), triés par date utile puis
 * par référence. Retourne le total et les `limit` premiers.
 * `marks` : repères du tableau sur les cartes sans statuts ; une carte archivée n'est pas listée, une carte cochée « Terminé » compte comme
 * terminée. Seul cet encart, qui liste une vue, les reçoit : aucun nombre du projet n'en dépend (D-66, D-69).
 */
export function viewCardEntries(
  def: MethodDefinition,
  typeKeys: readonly string[],
  items: Item[],
  opts: { categories?: readonly StateCategory[] | undefined; limit: number; /** Condition et période de la vue (D-597, D-612) : l'encart liste ce qu'elle montre. */ scope?: (ViewScope & { today: string }) | undefined; marks?: BoardMarks | null | undefined },
): { total: number; entries: CockpitEntry[] } {
  const wanted = opts.categories;
  const matches = items
    .filter((i) => !i.deletedAt && typeKeys.includes(i.typeKey) && (!opts.scope || viewShows(def, opts.scope, i, opts.scope.today)))
    .filter((i) => {
      const workflow = findWorkflow(def, i.typeKey);
      if (!workflow && opts.marks?.archived.has(i.id)) return false;
      const category = !workflow && opts.marks?.done.has(i.id) ? 'done' : (findState(workflow, i.state)?.category ?? null);
      // Sans catégorie (type sans workflow) : élément ouvert, retenu dès qu'un état ouvert l'est (NOUVEAU-C-10).
      if (!wanted) return OPEN.includes(category);
      return category === null ? wanted.some((c) => OPEN_STATE_CATEGORIES.includes(c)) : wanted.includes(category);
    })
    .map((i) => cockpitEntry(def, i, dueOr(def, i, roleDate(findType(def, i.typeKey), i.fields, 'due', 'date', 'start'))))
    .sort(byDateThenRef);
  return { total: matches.length, entries: matches.slice(0, opts.limit) };
}

/** Aucun élément retiré de l'avancement (défaut : réponse d'avant, portefeuille compris). */
const NO_EXCLUSION: ReadonlySet<string> = new Set();

/**
 * Avancement en nombre, par type (encart « Avancement ») : objets de travail terminés parmi les non annulés. Les risques et les
 * lignes budgétaires ont leurs propres encarts (modules) : un risque clos ou une dépense payée ne mesure pas l'avancement du projet.
 * MANDAT-AUTONOMIE, tranche l3-5 (D-291 Q26) : `excluded`, éléments retirés du compte — les éditions diffusées des points qui ne portent
 * aucun document attendu par la méthode (règle unique `editionsOutOfProgress`, `core/reports/edition-progress.ts`). Vide par défaut.
 */
export function typeProgress(def: MethodDefinition, items: readonly Item[], excluded: ReadonlySet<string> = NO_EXCLUSION): TypeProgress[] {
  const live = items.filter((i) => !i.deletedAt && !excluded.has(i.id));
  const category = (i: Item): StateCategory | null => findState(findWorkflow(def, i.typeKey), i.state)?.category ?? null;
  return def.objectTypes
    .filter(progressTypeFilter(def))
    .map((t) => progressOfType(t.key, t.pluralLabel, live.filter((i) => i.typeKey === t.key).map(category)))
    .filter((p) => p.total > 0);
}

/**
 * Éléments ouverts, terminés et en retard écrits dans un document (D-1494). Les trois nombres portent sur les mêmes éléments : ceux de
 * l'avancement, et ceux dont le type a une échéance. Un risque en retard est donc aussi un élément ouvert, et il n'y a jamais plus de retards
 * que d'éléments ouverts. `excluded` : éditions hors de l'avancement, et le document en train d'être produit.
 */
export function itemCounts(def: MethodDefinition, items: readonly Item[], today: string, excluded: ReadonlySet<string> = NO_EXCLUSION): { open: number; done: number; overdue: number } {
  const followed = progressTypeFilter(def);
  const types = new Set(def.objectTypes.filter((t) => followed(t) || hasDueRule(def, t)).map((t) => t.key));
  const live = items.filter((i) => !i.deletedAt && !excluded.has(i.id) && types.has(i.typeKey));
  const { open, done } = progressOfType('', '', live.map((i) => findState(findWorkflow(def, i.typeKey), i.state)?.category ?? null));
  return { open, done, overdue: openDue(def, live).filter((e) => e.date < today).length };
}

/**
 * **Règle unique** « compte dans l'avancement » d'un type (CH-12) : il a des statuts, ne porte ni l'usage risque ni l'usage coût, et
 * n'est pas le type réserve de la méthode (`modules.quality.reserves`, fournie ou faite au Studio ; décision D-295 du propriétaire :
 * « l'action suffit » — l'action qui lève la réserve compte déjà). Lue par `typeProgress` (tableau de bord, points, communications,
 * documents) et par le portefeuille (`portfolio/indicators.ts`). Les blocages, la Recette, les listes, les retards et les rappels ne la
 * lisent pas : une réserve « Bloquante » reste un blocage.
 */
export function countsInProgress(def: MethodDefinition, type: ObjectTypeDef): boolean {
  return progressTypeFilter(def)(type);
}

/**
 * Traits « travail » (constat FUN-N23 de l'audit du 16/12/2026, D-422) : actions, livrables, jalons et documents gérés. Quand la méthode
 * déclare au moins un type qui porte l'un d'eux, l'avancement ne compte que ces types : parties prenantes, marchés et pièces d'achat,
 * cas et exécutions de test, hypothèses, problèmes, décisions, réunions… n'y entrent plus. Une méthode qui n'en déclare aucun (méthode
 * faite au Studio sans traits) garde l'ancienne règle : tous les types à statuts, hors risque, coût et réserve. Aucun marqueur de méthode
 * n'existe pour cela : la règle est celle du noyau, sans nouvelle version des méthodes fournies.
 */
export const PROGRESS_WORK_TRAITS: readonly ObjectTypeDef['traits'][number][] = ['action', 'deliverable', 'milestone', 'document'];

const isWorkType = (t: ObjectTypeDef): boolean => t.traits.some((x) => PROGRESS_WORK_TRAITS.includes(x));

/** Forme préparée de `countsInProgress` pour un parcours des types (type réserve lu une fois). */
export function progressTypeFilter(def: MethodDefinition): (type: ObjectTypeDef) => boolean {
  const reserve = resolveQualityConfig(def).config?.reserves?.typeKey;
  const base = (t: ObjectTypeDef): boolean => !!t.workflow && !t.traits.some((x) => x === 'risk' || x === 'cost') && t.key !== reserve;
  const workOnly = (def.objectTypes ?? []).some((t) => base(t) && isWorkType(t));
  return (t) => base(t) && (!workOnly || isWorkType(t));
}

/** Types désignés par un réglage de module (parties prenantes, fournisseurs…) : leur place est ailleurs que dans l'avancement. */
function typesOfModules(value: unknown, out = new Set<string>()): Set<string> {
  if (Array.isArray(value)) for (const v of value) typesOfModules(v, out);
  else if (typeof value === 'object' && value !== null) {
    for (const [k, v] of Object.entries(value)) {
      if (/^(typeKey|sprintType)$/.test(k) && typeof v === 'string') out.add(v);
      else typesOfModules(v, out);
    }
  }
  return out;
}

/**
 * Types dont le projet a des éléments à statuts, mais qui n'entrent pas dans l'avancement faute d'usage réglé (D-784). Un type qui porte un
 * usage, ou qu'un module suit déjà, n'y est pas : son absence est voulue. Rien non plus pour une méthode fournie ou prête à l'emploi : ses
 * types sont écartés exprès (D-422), et elle ne se modifie pas.
 */
export function typesLeftOut(def: MethodDefinition, items: readonly Item[]): { type: ObjectTypeDef; count: number }[] {
  if (/^(builtin|pret)\./.test(def.key)) return [];
  const counts = progressTypeFilter(def);
  const elsewhere = typesOfModules(def.modules);
  return def.objectTypes
    .filter((t) => !!t.workflow && t.traits.length === 0 && !counts(t) && !elsewhere.has(t.key))
    .map((type) => ({ type, count: items.filter((i) => !i.deletedAt && i.typeKey === type.key).length }))
    .filter((x) => x.count > 0);
}

/** Types comptés avant et plus après : un premier type d'action, de livrable, de jalon ou de document écarte ceux qui n'ont pas d'usage. */
export function typesNoLongerCounted(before: MethodDefinition, after: MethodDefinition): ObjectTypeDef[] {
  const counts = progressTypeFilter(after);
  return before.objectTypes.filter(progressTypeFilter(before)).filter((t) => {
    const now = after.objectTypes.find((x) => x.key === t.key);
    return !!now && !counts(now);
  });
}

/** « 40 éléments « Site » n'entrent pas dans l'avancement… » : ce qui n'est pas compté, puis où le régler. */
export function leftOutText(left: readonly { type: ObjectTypeDef; count: number }[]): string {
  const total = left.reduce((n, x) => n + x.count, 0);
  const names = left.map((x) => `« ${x.type.label} »`).join(', ');
  return (
    `${total} ${total > 1 ? 'éléments' : 'élément'} (${names}) ${total > 1 ? 'n’entrent' : 'n’entre'} pas dans l’avancement. ` +
    `Pour ${total > 1 ? 'les' : 'le'} compter, ouvrez ${left.length > 1 ? 'ces types' : 'ce type'} dans « Méthodes » et cochez « Livrable », « Jalon » ou « Action suivie » sous « Usages transverses ». ` +
    'Publiez, puis passez le projet à cette version.'
  );
}

/**
 * Total de l'avancement (FUN-N23, D-422) : somme des types comptés, terminés parmi les non annulés — le même total que la synthèse du
 * portefeuille (`done` / `counted`) et que la liste des projets.
 */
export function progressTotal(progress: readonly TypeProgress[]): { done: number; counted: number; ratio: number | null } {
  const done = progress.reduce((n, p) => n + p.done, 0);
  const counted = progress.reduce((n, p) => n + p.total - p.cancelled, 0);
  return { done, counted, ratio: counted > 0 ? done / counted : null };
}

/**
 * Phrase d'explication de l'avancement (FUN-N23, D-422), dépliée au tableau de bord, au survol ailleurs (portefeuille,
 * liste des projets) : « Avancement : éléments terminés (actions, documents et jalons), parmi ceux qui ne sont pas annulés. Les autres
 * éléments (parties prenantes, marchés…) n'y entrent pas. » (tournure neutre : « éléments » porte l'accord, quel que soit le genre des types).
 */
export function progressScopeText(def: MethodDefinition): string {
  const counts = progressTypeFilter(def);
  const types = def.objectTypes ?? [];
  const inLabels = types.filter(counts).map((t) => t.pluralLabel.toLocaleLowerCase('fr'));
  const outLabels = types.filter((t) => !counts(t) && t.workflow).map((t) => t.pluralLabel.toLocaleLowerCase('fr'));
  const list = (xs: string[]) => (xs.length <= 1 ? xs.join('') : `${xs.slice(0, -1).join(', ')} et ${xs[xs.length - 1]}`);
  if (inLabels.length === 0) return 'Avancement : aucun type d’élément de la méthode n’y entre.';
  const head = `Avancement : éléments terminés (${list(inLabels)}), parmi ceux qui ne sont pas annulés.`;
  if (outLabels.length === 0) return head;
  const shown = outLabels.slice(0, 4);
  return `${head} Les autres éléments (${shown.join(', ')}${outLabels.length > shown.length ? '…' : ''}) n’y entrent pas.`;
}

/**
 * Compte d'avancement d'un type à partir des catégories d'état de ses éléments : terminés parmi les non annulés. Règle unique, lue
 * par le tableau de bord (`typeProgress`) et par les valeurs figées d'un point d'avancement (`frozenCockpit`, MANDAT-AUTONOMIE
 * l3-1 ; dette R6 levée par la coordination à l'intégration, CH-329).
 */
export function progressOfType(typeKey: string, label: string, categories: readonly (StateCategory | null)[]): TypeProgress {
  const done = categories.filter((c) => c === 'done').length;
  const cancelled = categories.filter((c) => c === 'cancelled').length;
  const denominator = categories.length - cancelled;
  return { typeKey, label, total: categories.length, done, cancelled, open: categories.length - done - cancelled, ratio: denominator > 0 ? done / denominator : null };
}

/**
 * Tableau de bord d'un projet. Tranche l3-5 : `excluded` (éditions diffusées hors de la méthode) ne s'applique qu'à l'avancement ;
 * retards, blocages, décisions et alertes lisent tous les éléments. `meetings` ne change que la prochaine réunion ; sans lui, elle se
 * lit au jour près.
 */
export function computeCockpit(def: MethodDefinition, items: Item[], today: string, excluded: ReadonlySet<string> = NO_EXCLUSION, meetings?: CockpitMeetings): Cockpit {
  const live = items.filter((i) => !i.deletedAt);
  const category = (i: Item): StateCategory | null => findState(findWorkflow(def, i.typeKey), i.state)?.category ?? null;
  const isOpen = (i: Item) => OPEN.includes(category(i));
  const hasTrait = (i: Item, t: ObjectTypeDef['traits'][number]) => !!findType(def, i.typeKey)?.traits.includes(t);

  const progress = typeProgress(def, live, excluded);

  const due = openDue(def, live);
  const overdue = due.filter((e) => e.date < today);

  const blocked = live
    .filter((i) => findState(findWorkflow(def, i.typeKey), i.state)?.blocked === true)
    .map((i) => cockpitEntry(def, i, dueOr(def, i, roleDate(findType(def, i.typeKey), i.fields, 'due'))))
    .sort(byDateThenRef);
  const blockedIds = new Set(blocked.map((e) => e.id));

  const openActions = live
    .filter((i) => hasTrait(i, 'action') && isOpen(i) && findState(findWorkflow(def, i.typeKey), i.state)?.blocked !== true)
    .map((i) => cockpitEntry(def, i, dueOr(def, i, roleDate(findType(def, i.typeKey), i.fields, 'due'))))
    .sort(byDateThenRef);

  // À prendre : la date limite (rôle « échéance ») dit quand décider ; la date de décision, saisie d'avance, ne la masque pas.
  const pendingDecisions = live
    .filter((i) => hasTrait(i, 'decision') && isOpen(i))
    .map((i) => cockpitEntry(def, i, roleDate(findType(def, i.typeKey), i.fields, 'due', 'date')))
    .sort(byDateThenRef);

  const dated = (trait: 'meeting' | 'milestone') =>
    live
      .filter((i) => hasTrait(i, trait) && isOpen(i))
      .map((i) => cockpitEntry(def, i, roleDate(findType(def, i.typeKey), i.fields, 'date', 'due', 'start')))
      .filter((e) => e.date !== null)
      .sort(byDateThenRef);
  const milestones = dated('milestone');

  const now = meetings?.now && toIsoDate(meetings.now) === today ? meetings.now : null;
  const nextMeeting = dated('meeting')
    .filter((e) => e.date! >= today)
    .map((e): CockpitEntry => {
      const hours = meetings?.hours.get(e.id);
      return hours ? { ...e, hours } : e;
    })
    .filter((e) => !now || !meetingIsOver(e.date!, e.hours, now))
    .sort(compareMeetings)[0];

  const warnings = live
    .filter((i) => isOpen(i))
    .map((i) => {
      const type = findType(def, i.typeKey);
      const messages = type ? evaluateRules(type, { title: i.title, state: i.state, fields: i.fields }).warnings.map((w) => w.message) : [];
      return { ...cockpitEntry(def, i, dueOr(def, i, roleDate(type, i.fields, 'due'))), messages };
    })
    .filter((e) => e.messages.length > 0)
    .sort(byDateThenRef);

  return {
    warnings,
    progress,
    overdue,
    blocked,
    openActions,
    nextAction: openActions[0] ?? null,
    nextActionOnTime: openActions.find((a) => !overdue.some((o) => o.id === a.id)) ?? null,
    pendingDecisions,
    nextMeeting: nextMeeting ?? null,
    nextMilestone: milestones.find((e) => e.date! >= today) ?? null,
    upcoming: due.filter((e) => e.date >= today && !blockedIds.has(e.id)),
    lateMilestones: milestones.filter((e) => e.date! < today),
    noMilestoneType: !def.objectTypes.some((t) => t.traits.includes('milestone')),
    noMeetingType: !def.objectTypes.some((t) => t.traits.includes('meeting')),
  };
}

/* ------------------------------------------------------------------ Quatre mesures (mandat D-288, lot 3, point 7) */

/** Aucune charge prévue sur les éléments suivis : la part de la charge n'a pas de base. */
export const MEASURE_NO_PLANNED_TEXT = 'Aucun élément suivi n’a de charge prévue : la part de la charge n’est pas calculable.';
/** Le tableau « Temps » n'a pas pu être lu : réalisé et reste ne sont pas affichés (jamais un zéro supposé). */
export const MEASURE_TIMES_UNREAD_TEXT = 'Les temps saisis n’ont pas pu être lus : charge réalisée et reste à faire non affichés.';
/** Rappel affiché sous les mesures : les temps consommés ne sont pas de l'avancement, et la part de la charge n'est pas un montant. */
export const MEASURE_DISTINCT_TEXT =
  'Les temps saisis mesurent la charge consommée, pas l’avancement. La part de la charge prévue se compte en charge, pas en euros : ce n’est pas la valeur acquise du budget.';

export function measureUnitMismatchText(timesUnit: string, loadUnit: string): string {
  return `Les temps sont comptés en « ${timesUnit} », la charge prévue en « ${loadUnit} » : unités différentes, ni comparées ni converties.`;
}

/**
 * La base de la part (règle des cumuls du découpage) diffère du prévu de l'onglet « Temps » (qui additionne tous les éléments, parents
 * compris), d'où vient le reste à faire : les deux périmètres sont dits côte à côte.
 */
export function measureBasisText(sharePlanned: number, timesPlanned: number, unit: string): string {
  return `La part se compte sur ${formatAmount(sharePlanned)} ${unit} prévus (un parent dont des sous-éléments sont chargés compte pour eux, sans double compte) ; la rubrique « Temps » additionne les prévus de tous les éléments (${formatAmount(timesPlanned)} ${unit}), et le reste à faire se lit sur ce total.`;
}

function unloadedText(count: number): string {
  return count === 1 ? '1 élément sans charge prévue : hors de la part de la charge.' : `${count} éléments sans charge prévue : hors de la part de la charge.`;
}

export type Measure<T> = ({ status: 'ok' } & T) | { status: 'na'; reason: string };

/**
 * Les quatre mesures de l'avancement d'un projet, **distinctes** (mandat D-288, lot 3, point 7 ; lignes L3.7-a, L3.7-c, L3.7-d, L3.7-e,
 * S11-b). Aucune n'est déduite d'une autre :
 *   1. `done` — éléments terminés, **en nombre**, par type (règle de l'encart « Avancement », `typeProgress`) ;
 *   2. `loadShare` — **part de la charge prévue portée par les éléments terminés** (règle des cumuls du découpage au niveau du projet,
 *      `computeWbsRollups(...).project` : feuilles chargées, annulés et supprimés hors du compte). Elle ne lit que l'état terminé et la
 *      charge prévue : un temps saisi ne la change pas. Ce n'est pas la valeur acquise en euros du budget (BAO-24) ;
 *   3. `actual` — **charge réalisée** : la somme des temps saisis (totaux du tableau « Temps », `timesheetMeasures`) ;
 *   4. `remaining` — **reste à faire** (même tableau).
 * Absence de données et unités : chaque mesure dit pourquoi elle n'est pas calculable (`status: 'na'`, `reason`) ; les temps et
 * réestimations d'une autre unité, les éléments sans charge et les restes inconnus sont comptés à part et dits (`notes`), ainsi que
 * l'écart entre la base de la part et le prévu de l'onglet « Temps » quand elles diffèrent (`measureBasisText`).
 * `times` : le tableau « Temps » lu pour les mêmes éléments ; `null` : non lu.
 */
export interface ProgressMeasures {
  done: TypeProgress[];
  /** Unité de la charge de la méthode ; `null` : la méthode ne suit pas la charge. */
  unit: string | null;
  /** `actions` : tous les types qui portent une charge ont le trait `action` ; sinon `elements` (libellé de la part). */
  scope: 'actions' | 'elements';
  loadShare: Measure<{ ratio: number; doneLoad: number; plannedLoad: number }>;
  /** Éléments suivis d'un type qui porte une charge, sans charge prévue : hors de la part. */
  unloaded: number;
  actual: Measure<{ value: number; noTimes: boolean }>;
  remaining: Measure<{ value: number; unknown: number }>;
  /** Phrases à dire sous les mesures (données absentes, unités différentes). */
  notes: string[];
}

export function computeProgressMeasures(
  def: MethodDefinition,
  all: readonly Item[],
  times: TimesheetMeasuresInput | null,
  /** Tranche l3-5 : éléments retirés des mesures (éditions diffusées hors de la méthode, `editionsOutOfProgress`) ; vide par défaut. */
  excluded: ReadonlySet<string> = NO_EXCLUSION,
): ProgressMeasures {
  const items = excluded.size === 0 ? all : all.filter((i) => !excluded.has(i.id));
  const done = typeProgress(def, items);
  const workload = resolveFinanceConfig(def).config?.workload ?? null;
  const scope: ProgressMeasures['scope'] =
    workload && workload.types.length > 0 && workload.types.every((t) => findType(def, t.typeKey)?.traits.includes('action')) ? 'actions' : 'elements';
  if (!workload) {
    const na = { status: 'na', reason: WBS_NO_LOAD_TEXT } as const;
    return { done, unit: null, scope, loadShare: na, unloaded: 0, actual: na, remaining: na, notes: [] };
  }
  const notes: string[] = [];
  const project = computeWbsRollups(def, buildWbsTree(items.filter((i) => !i.deletedAt)).roots).project;
  const loadShare: ProgressMeasures['loadShare'] =
    project.weighted === null
      ? { status: 'na', reason: MEASURE_NO_PLANNED_TEXT }
      : { status: 'ok', ratio: project.weighted, doneLoad: project.loadDone, plannedLoad: project.loadTotal };
  if (project.unloaded > 0) notes.push(unloadedText(project.unloaded));

  let actual: ProgressMeasures['actual'];
  let remaining: ProgressMeasures['remaining'];
  const t = times ? timesheetMeasures(times) : null;
  if (!times) actual = remaining = { status: 'na', reason: MEASURE_TIMES_UNREAD_TEXT };
  else if (!t) actual = remaining = { status: 'na', reason: WBS_NO_LOAD_TEXT };
  else if (t.unit !== workload.unit) actual = remaining = { status: 'na', reason: measureUnitMismatchText(t.unit, workload.unit) };
  else {
    actual = { status: 'ok', value: t.actual, noTimes: t.noTimes };
    remaining = { status: 'ok', value: t.remaining, unknown: t.unknownRemaining };
    if (t.unknownRemaining > 0) notes.push(unknownRemainingText(t.unknownRemaining));
    if (t.otherUnitEntries > 0) notes.push(otherUnitText(t.otherUnitEntries, t.unit)!);
    if (t.otherUnitEstimates > 0) notes.push(otherUnitEstimatesText(t.otherUnitEstimates));
    if (loadShare.status === 'ok' && roundAmount(loadShare.plannedLoad) !== roundAmount(t.planned)) notes.push(measureBasisText(loadShare.plannedLoad, t.planned, t.unit));
  }
  return { done, unit: workload.unit, scope, loadShare, unloaded: project.unloaded, actual, remaining, notes };
}

/**
 * Audit du 21/12/2026 (ERG-11) : action montrée dans « Prochaine action » — la première qui n'est pas déjà « En retard » quand
 * l'encart « En retard » est montré (pas de ligne répétée), sinon la première ouverte (elle ne disparaît jamais). Règle unique de
 * l'écran et de l'export du tableau de bord.
 */
export function shownNextAction(c: Pick<Cockpit, 'nextAction' | 'nextActionOnTime'>, overdueShown: boolean): CockpitEntry | null {
  return overdueShown ? c.nextActionOnTime : c.nextAction;
}
