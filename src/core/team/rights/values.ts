/**
 * Valeurs qu'aucun écran n'écrit (D-539) : un jour qui n'est pas une date, une quantité négative, un nom vide. Un lot qui en porte une est refusé,
 * même d'un responsable : elle fausserait les totaux ou la liste des personnes de tous les autres.
 */
import type { TeamCell, TeamRow, TeamValue } from '../../contracts/team';
import { isSupplierName, SUPPLIER_ADDRESS_MAX, SUPPLIER_CONTACT_MAX, SUPPLIER_EMAIL_MAX, SUPPLIER_NOTES_MAX, SUPPLIER_OTHER_NAMES_MAX, SUPPLIER_PHONE_MAX } from '../../suppliers';
import { BOOKING_LABEL_MAX, isMoment, THING_COUNT_MAX, THING_KINDS, THING_NAME_MAX, THING_NOTES_MAX, THING_PLACE_MAX } from '../../bookings';
import { isIsoDate } from '../../domain/dates';
import { roundAmount } from '../../finance/format';
import { NO_PROJECT_DAYS, readProjectDays } from '../../domain/workcal-project';
import { normalizeName } from '../../domain/workcal-resolve';
import { MAX_DATE, MIN_DATE } from '../../domain/workdays';
import type { WorkcalProjectDays } from '../../contracts/api/workcal';
import { RUNSHEET_DURATION_MAX, RUNSHEET_OFFSET_MAX } from '../../runsheets/bounds';
import { PERSON_NAME_MAX } from '../../people';
import { arbitrationRef, requestRef } from '../../portfolio/shared-rows';
import { isSealed, isWrap } from '../sealed';
import { TIME_DAY_MAX, TIME_DAY_MIN, TIME_QUANTITY_MAX } from '../../timesheets';

type Check = (value: TeamValue) => boolean;
const from = (min: number, max: number, above = false): Check => (v) => typeof v === 'number' && Number.isFinite(v) && (above ? v > min : v >= min) && v <= max;
const among = (...all: string[]): Check => (v) => typeof v === 'string' && all.includes(v);
const isDay: Check = (v) => isIsoDate(v) && v >= TIME_DAY_MIN && v <= TIME_DAY_MAX;

/** Un nom qui se lit : ni vide, ni trop long, ni fait de signes cachés. */
export const isPersonName: Check = (v) => typeof v === 'string' && v.length <= PERSON_NAME_MAX && !/\p{Cc}/u.test(v) && normalizeName(v.replace(/\p{Cf}/gu, '')) !== '';

const isText: Check = (v) => typeof v === 'string' && v.trim() !== '';
const atMost = (max: number): Check => (v) => typeof v === 'string' && v.length <= max;
/** Autres écritures d'un fournisseur : une liste de noms, en JSON. */
const isNameList: Check = (v) => {
  if (typeof v !== 'string') return false;
  try {
    const list = JSON.parse(v) as unknown;
    return Array.isArray(list) && list.length <= SUPPLIER_OTHER_NAMES_MAX && list.every((x) => typeof x === 'string' && isSupplierName(x));
  } catch {
    return false;
  }
};
const isCount: Check = (v) => Number.isInteger(v) && from(1, THING_COUNT_MAX)(v);
const isAmount = from(0, 1e12);
const isMeasure = from(-1e12, 1e12);
const isSeq: Check = (v) => Number.isInteger(v) && from(1, 1e9)(v);
/** La référence d'une demande ou d'un arbitrage se tire de son numéro. */
const isRef = (of: (seq: number) => string): Check => (v) => {
  const seq = typeof v === 'string' ? Number(/^[A-Z]+-(\d+)$/.exec(v)?.[1]) : NaN;
  return isSeq(seq) && of(seq) === v;
};

const CHECKS: Readonly<Record<string, Readonly<Record<string, Check>>>> = {
  // Arrondie comme à l'écran : un temps qui se lirait « 0 » n'en est pas un.
  timesheets_entries: { day: isDay, quantity: (v) => typeof v === 'number' && from(0, TIME_QUANTITY_MAX, true)(v) && roundAmount(v) > 0 },
  timesheets_remaining: { remaining: from(0, TIME_QUANTITY_MAX) },
  timesheets_visas: { period_start: isDay, period_end: isDay, state: among('approved', 'refused') },
  resources_assignments: { percent: from(0, 100, true) },
  sealed_notes: { day: isDay, sealed: isSealed },
  sealed_rates: { sealed: isSealed },
  sealed_keys: { wrap: isWrap },
  people: { name: isPersonName },
  resources_capacities: { capacity: from(0, Number.MAX_SAFE_INTEGER) },
  suppliers_cards: { name: (v) => typeof v === 'string' && isSupplierName(v), other_names: isNameList, contact: atMost(SUPPLIER_CONTACT_MAX), phone: atMost(SUPPLIER_PHONE_MAX), email: atMost(SUPPLIER_EMAIL_MAX), address: atMost(SUPPLIER_ADDRESS_MAX), notes: atMost(SUPPLIER_NOTES_MAX) },
  bookings_things: { name: (v) => isText(v) && atMost(THING_NAME_MAX)(v), place: atMost(THING_PLACE_MAX), notes: atMost(THING_NOTES_MAX), kind: among(...THING_KINDS), count: isCount },
  bookings_slots: { start_at: isMoment, end_at: isMoment, quantity: isCount, label: atMost(BOOKING_LABEL_MAX) },
  portfolio_programs: { name: isText, starts_on: isIsoDate, ends_on: isIsoDate, envelope: isAmount },
  portfolio_selections: { name: isText, budget: isAmount, load_days: isAmount },
  portfolio_requests: {
    ref: isRef(requestRef),
    seq: isSeq,
    title: isText,
    urgency: among('low', 'normal', 'high'),
    status: among('new', 'qualifying', 'accepted', 'simple', 'rejected', 'postponed', 'converted'),
    desired_date: isIsoDate,
    answer_due: isIsoDate,
    cost: isAmount,
    load_days: isAmount,
  },
  portfolio_request_scores: { score: (v) => Number.isInteger(v) && from(1, 5)(v) },
  portfolio_request_decisions: { outcome: among('accepted', 'simple', 'rejected', 'postponed') },
  portfolio_arbitrations: { ref: isRef(arbitrationRef), seq: isSeq, title: isText, decided_on: isIsoDate },
  portfolio_arbitration_projects: { position: (v) => Number.isInteger(v) && from(0, 1e6)(v) },
  portfolio_goals: { title: isText, kind: among('number', 'fact'), source: among('measures', 'projects'), start_value: isMeasure, target_value: isMeasure, starts_on: isIsoDate, due_on: isIsoDate, gain_planned: isAmount, gain_unit: isText },
  portfolio_goal_measures: { measured_on: isIsoDate, value: isMeasure },
  portfolio_goal_gains: { gained_on: isIsoDate, amount: isMeasure },
  portfolio_freezes: { title: isText, starts_on: isIsoDate, ends_on: isIsoDate, scope: among('all', 'some') },
  portfolio_release_types: { type_key: (v) => isText(v) && atMost(100)(v), counted: (v) => v === 0 || v === 1 },
};

/** Une heure du calendrier, comme l'application les écrit. */
const isInstant: Check = (v) => typeof v === 'string' && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(\.\d+)?Z$/.test(v) && Number.isFinite(Date.parse(v));
const isMinutes = (max: number): Check => (v) => Number.isInteger(v) && from(0, max)(v);
const isSwitch: Check = (v) => v === 0 || v === 1;
/** Un réglage des jours de travail, en JSON, comme l'écran l'écrit : le reste ne se compterait plus (D-1484). */
const isDaysSetting = (key: keyof WorkcalProjectDays): Check => (v) => {
  try {
    return typeof v === 'string' && readProjectDays({ ...NO_PROJECT_DAYS, [key]: JSON.parse(v) }) !== null;
  } catch {
    return false;
  }
};
const isWorkDay: Check = (v) => isIsoDate(v) && v >= MIN_DATE && v <= MAX_DATE;
const dayRow = { from_day: isWorkDay, to_day: isWorkDay };
const rhythmRow = { from_day: isWorkDay, rhythm: isDaysSetting('rhythm') };
/** Vérifications ajoutées depuis, avec l'édition des règles où chacune commence (D-1206, D-1212, D-1484). */
const LATER_CHECKS: ReadonlyMap<number, typeof CHECKS> = new Map<number, typeof CHECKS>([
  [2, {
    runsheets: { start_at: isInstant, started_at: isInstant, back_at: isInstant, ended_at: isInstant },
    runsheet_steps: { offset_min: isMinutes(RUNSHEET_OFFSET_MAX), duration_min: isMinutes(RUNSHEET_DURATION_MAX), started_at: isInstant, ended_at: isInstant },
  }],
  [4, {
    items: { start_half: isSwitch, end_half: isSwitch },
    workcal_project_days: { rhythm: isDaysSetting('rhythm'), closed: isDaysSetting('closed'), worked: isDaysSetting('worked'), open_on_closures: isSwitch, open_on_holidays: isSwitch, everyone: isSwitch },
    workcal_team: { rhythm: isDaysSetting('rhythm'), alsace_moselle: isSwitch },
    workcal_team_days: dayRow,
    workcal_team_rhythms: rhythmRow,
    // Le nom n'est pas jugé ici : il peut venir d'un tableur, sur deux lignes ou très long, et la saisie l'accepte.
    workcal_people: { rhythm: isDaysSetting('rhythm') },
    workcal_person_days: dayRow,
    workcal_person_rhythms: rhythmRow,
  }],
]);
/** Une absence ou une fermeture ne finit pas avant de commencer ; ses deux dates s'écrivent ensemble. */
function endsBeforeItStarts(row: TeamRow): boolean {
  const cell = (column: string): TeamCell | undefined => row.cells.find((c) => c.column === column);
  const [a, b] = [cell('from_day'), cell('to_day')];
  if (row.table !== 'workcal_team_days' && row.table !== 'workcal_person_days') return false;
  if (row.kind === 'update' && (a === undefined) !== (b === undefined)) return true;
  return a !== undefined && b !== undefined && 'value' in a && 'value' in b && typeof a.value === 'string' && typeof b.value === 'string' && a.value > b.value;
}

/** Une valeur absente ou vidée par le ménage n'est pas jugée : la base refuse d'elle-même de montrer une ligne incomplète. */
export function hasSoundValues(row: TeamRow, keyColumns: readonly string[], edition = 1): boolean {
  if (row.kind !== 'insert' && row.kind !== 'update') return true;
  for (const [since, all] of LATER_CHECKS) if (edition >= since && !row.cells.every((c) => isSound(checksOf(all, row.table)?.[c.column], c))) return false;
  if (edition >= 4 && endsBeforeItStarts(row)) return false;
  const checks = checksOf(CHECKS, row.table);
  if (!checks) return true;
  if (!keyColumns.every((column, i) => checks[column]?.(row.key[i] ?? null) ?? true)) return false;
  return row.cells.every((c) => isSound(checks[c.column], c));
}
const checksOf = (all: typeof CHECKS, table: string): Readonly<Record<string, Check>> | null => (Object.hasOwn(all, table) ? all[table]! : null);
export function isSoundCell(table: string, c: TeamCell): boolean {
  return [CHECKS, ...LATER_CHECKS.values()].every((all) => isSound(checksOf(all, table)?.[c.column], c));
}
function isSound(check: Check | undefined, c: TeamCell): boolean {
  if (!check || (!('large' in c) && c.value === null)) return true;
  return c.key === undefined && 'value' in c && check(c.value);
}
