/**
 * Règles automatiques « Quand… alors… » du Kanban (T12a, UC-37, UC-42) : modèle, validation, correspondance et garde-fous, en fonctions
 * pures. Le mot « règle » est déjà pris (`domain/rules.ts` : contrôles de cohérence ; règles de passage d'une méthode) : ce fichier ne
 * les touche pas. À l'écran : « Règles des cartes sans statut ».
 *
 * Décisions du propriétaire (D-112), toutes essayées :
 * - une règle ne déclenche **jamais** une autre règle (seul le geste de la personne réveille les règles : `triggersAutomation`) ;
 * - une règle déplace, pose ou retire une étiquette, coche « Terminé », ajoute un commentaire fixe, archive — **jamais** l'échéance,
 *   le responsable ni l'étape ; jamais sur une carte à étapes ;
 * - 100 actions par heure et par projet au plus (réglable au lot T12b, de 10 à 500).
 *
 * Les colonnes et les étiquettes sont citées par leur identifiant ; leur existence dans le projet est jugée par l'appelant (jamais ici).
 * Ce fichier n'importe que le noyau.
 */
import { cutColumnName } from './board';
import { dayNumber, isIsoDate, toIsoDate } from './dates';
import { MAX_DATE, workdaysLeft, type WorkCalendar } from './workdays';
import { triggersAutomation, type CardEventKind, type EventOrigin } from './automation-events';
import { hasInvisibleChar, rejectsText, stripInvisibleChars } from './text';

const ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/* ------------------------------------------------------------------------------------------------ Bornes */

export const RULE_NAME_MAX = 60;
export const RULE_CONDITIONS_MAX = 2;
export const RULE_ACTIONS_MAX = 3;
export const RULE_COMMENT_MAX = 2000;
/** Règles actives ou non au plus par tableau (les mises de côté ne comptent pas). */
export const RULES_PER_BOARD_MAX = 30;
/** Actions de règles au plus par heure et par projet, tant que le projet n'a rien réglé (D-112). */
export const RULE_CAP_DEFAULT = 100;
export const RULE_CAP_MIN = 10;
export const RULE_CAP_MAX = 500;
/** Taille du texte d'une règle (octets). */
export const RULE_SPEC_MAX_BYTES = 8 * 1024;
/** Exécutions rendues par `rule.list`. */
export const RULE_RUNS_LISTED_MAX = 50;
/** Une heure glissante, en millisecondes. */
export const RULE_HOUR_MS = 60 * 60 * 1000;
/** Règle d'échéance « dans N jours ou moins » : N de 1 à 30 (T12c). */
export const RULE_DUE_DAYS_MIN = 1;
export const RULE_DUE_DAYS_MAX = 30;
/** Marques d'échéance : au plus rendues par `rule.listFired` (la clé d'unicité protège au-delà). */
export const RULE_FIRED_LISTED_MAX = 5000;
/** Écart toléré entre le jour envoyé par l'écran et l'horloge du poste qui écrit : un jour civil (T12c). */
export const RULE_TODAY_SKEW_DAYS = 1;
/** Jours acceptés comme « aujourd'hui » : une date réelle entre ces bornes (refuse `9999-12-31` dès la forme). */
export const RULE_DAY_MIN = '2000-01-01';
export const RULE_DAY_MAX = '2999-12-31';

/* ------------------------------------------------------------------------------------------------ Modèle */

/** Événements qui réveillent une règle (parmi ceux du socle de T11). */
export const RULE_EVENT_KINDS: readonly CardEventKind[] = ['card.created', 'card.moved', 'card.labelAdded', 'card.done'];

export type RuleTrigger =
  /** Une carte arrive dans la colonne (créée dans X ou rangée dans X). */
  | { kind: 'arrives'; column: string }
  /** L'étiquette est posée sur une carte. */
  | { kind: 'labelAdded'; label: string }
  /** Une carte est cochée « Terminé ». */
  | { kind: 'done' }
  /** T12c — l'échéance de la carte tombe dans les N jours qui viennent (de demain à dans N jours) : à l'ouverture de l'application, une fois par carte et par échéance. */
  | { kind: 'dueIn'; days: number }
  /** T12c — l'échéance de la carte est aujourd'hui. */
  | { kind: 'dueToday' }
  /** T12c — l'échéance de la carte est dépassée (avant aujourd'hui). */
  | { kind: 'overdue' };

export type RuleCondition =
  | { kind: 'column'; column: string; is: boolean }
  | { kind: 'label'; label: string; has: boolean }
  | { kind: 'notDone' };

export type RuleAction =
  | { kind: 'move'; column: string }
  | { kind: 'label'; mode: 'add' | 'remove'; label: string }
  | { kind: 'done'; done: boolean }
  | { kind: 'comment'; text: string }
  | { kind: 'archive' };

export interface RuleSpec {
  when: RuleTrigger;
  only: RuleCondition[];
  then: RuleAction[];
}

export const ACTION_KINDS = ['move', 'label', 'done', 'comment', 'archive'] as const;
export type RuleActionKind = (typeof ACTION_KINDS)[number];

/** Droit nécessaire à chaque geste (mêmes verbes que les boutons de T11). */
export const ACTION_RIGHT: Record<RuleActionKind, 'place' | 'setDone' | 'labels' | 'archive' | 'comment'> = {
  move: 'place',
  done: 'setDone',
  label: 'labels',
  archive: 'archive',
  comment: 'comment',
};

export type Check<T> = { ok: true; value: T } | { ok: false; message: string };
const bad = (message: string): { ok: false; message: string } => ({ ok: false, message });
const onlyKeys = (o: Record<string, unknown>, keys: readonly string[]): boolean => Object.keys(o).every((k) => keys.includes(k));
const isId = (v: unknown): v is string => typeof v === 'string' && ID.test(v);

export const SPEC_ILLEGIBLE = 'Cette règle est illisible : mettez-la de côté et recréez-la.';
export const NO_ACTION_MESSAGE = 'Choisissez au moins une action.';
export const tooManyActionsMessage = (): string => `Une règle fait ${RULE_ACTIONS_MAX} actions au plus.`;
export const dueDaysMessage = (): string => `Le nombre de jours va de ${RULE_DUE_DAYS_MIN} à ${RULE_DUE_DAYS_MAX}.`;
export const tooManyConditionsMessage = (): string => `Une règle pose ${RULE_CONDITIONS_MAX} conditions au plus.`;

/* ------------------------------------------------------------------------------------------------ Nom */

/**
 * Nom d'une règle (facultatif) : blancs réduits, **coupé** à 60 signes par la seule coupe du noyau (`cutColumnName`, idempotente, jamais au
 * milieu d'une paire de substitution ni d'un accent décomposé). Un nom saisi qui porte un caractère invisible ou trompeur est **refusé**
 * (`rejectsText`, composition unique de `text.ts`, CH-12 ; emoji composés admis, D-267, réponse 1), sauf s'il est, après `trim()`, le nom
 * déjà gardé (`kept` : l'éditeur le renvoie avec la règle). Après la coupe,
 * un nom sans invisible est nettoyé encore (B5 : un ZWJ final ou un sélecteur orphelin laissé par la coupe) ; un nom gardé ou reçu qui en
 * porte reste tel quel. Rend `''` pour « sans nom ».
 */
export function cleanRuleName(raw: unknown, { kept = null }: { kept?: string | null } = {}): Check<string> {
  if (raw === undefined || raw === null) return { ok: true, value: '' };
  if (typeof raw !== 'string') return bad('Le nom d’une règle est un texte.');
  const refused = rejectsText(raw, { kept });
  if (refused) return bad('Le nom d’une règle ne peut pas contenir de caractère de commande, de marque de direction ou de signe invisible.');
  const text = raw.replace(/\s+/g, ' ').trim();
  const cut = cutColumnName(text);
  return { ok: true, value: hasInvisibleChar(text) ? cut : stripInvisibleChars(cut).trim() };
}

/* ------------------------------------------------------------------------------------------------ Lecture / validation */

function parseTrigger(v: unknown): Check<RuleTrigger> {
  if (typeof v !== 'object' || v === null || Array.isArray(v)) return bad(SPEC_ILLEGIBLE);
  const o = v as Record<string, unknown>;
  if (o.kind === 'arrives') return onlyKeys(o, ['kind', 'column']) && isId(o.column) ? { ok: true, value: { kind: 'arrives', column: o.column } } : bad('Choisissez la colonne.');
  if (o.kind === 'labelAdded') return onlyKeys(o, ['kind', 'label']) && isId(o.label) ? { ok: true, value: { kind: 'labelAdded', label: o.label } } : bad('Choisissez l’étiquette.');
  if (o.kind === 'done') return onlyKeys(o, ['kind']) ? { ok: true, value: { kind: 'done' } } : bad(SPEC_ILLEGIBLE);
  if (o.kind === 'dueIn') {
    if (!onlyKeys(o, ['kind', 'days'])) return bad(SPEC_ILLEGIBLE);
    return typeof o.days === 'number' && Number.isInteger(o.days) && o.days >= RULE_DUE_DAYS_MIN && o.days <= RULE_DUE_DAYS_MAX ? { ok: true, value: { kind: 'dueIn', days: o.days } } : bad(dueDaysMessage());
  }
  if (o.kind === 'dueToday') return onlyKeys(o, ['kind']) ? { ok: true, value: { kind: 'dueToday' } } : bad(SPEC_ILLEGIBLE);
  if (o.kind === 'overdue') return onlyKeys(o, ['kind']) ? { ok: true, value: { kind: 'overdue' } } : bad(SPEC_ILLEGIBLE);
  return bad(SPEC_ILLEGIBLE);
}

function parseCondition(v: unknown): Check<RuleCondition> {
  if (typeof v !== 'object' || v === null || Array.isArray(v)) return bad(SPEC_ILLEGIBLE);
  const o = v as Record<string, unknown>;
  if (o.kind === 'column') return onlyKeys(o, ['kind', 'column', 'is']) && isId(o.column) && typeof o.is === 'boolean' ? { ok: true, value: { kind: 'column', column: o.column, is: o.is } } : bad('Choisissez la colonne.');
  if (o.kind === 'label') return onlyKeys(o, ['kind', 'label', 'has']) && isId(o.label) && typeof o.has === 'boolean' ? { ok: true, value: { kind: 'label', label: o.label, has: o.has } } : bad('Choisissez l’étiquette.');
  if (o.kind === 'notDone') return onlyKeys(o, ['kind']) ? { ok: true, value: { kind: 'notDone' } } : bad(SPEC_ILLEGIBLE);
  return bad(SPEC_ILLEGIBLE);
}

function parseAction(v: unknown): Check<RuleAction> {
  if (typeof v !== 'object' || v === null || Array.isArray(v)) return bad(SPEC_ILLEGIBLE);
  const o = v as Record<string, unknown>;
  switch (o.kind) {
    case 'move':
      return onlyKeys(o, ['kind', 'column']) && isId(o.column) ? { ok: true, value: { kind: 'move', column: o.column } } : bad('Choisissez la colonne où ranger la carte.');
    case 'label':
      return onlyKeys(o, ['kind', 'mode', 'label']) && (o.mode === 'add' || o.mode === 'remove') && isId(o.label) ? { ok: true, value: { kind: 'label', mode: o.mode, label: o.label } } : bad('Choisissez l’étiquette.');
    case 'done':
      return onlyKeys(o, ['kind', 'done']) && typeof o.done === 'boolean' ? { ok: true, value: { kind: 'done', done: o.done } } : bad(SPEC_ILLEGIBLE);
    case 'archive':
      return onlyKeys(o, ['kind']) ? { ok: true, value: { kind: 'archive' } } : bad(SPEC_ILLEGIBLE);
    case 'comment': {
      if (!onlyKeys(o, ['kind', 'text']) || typeof o.text !== 'string') return bad(SPEC_ILLEGIBLE);
      const text = o.text.replace(/\r\n?/g, '\n').trim();
      if (text === '') return bad('Écrivez le texte du commentaire.');
      if (Array.from(text).length > RULE_COMMENT_MAX) return bad(`Le commentaire est trop long : ${RULE_COMMENT_MAX.toLocaleString('fr-FR')} signes au plus.`);
      return { ok: true, value: { kind: 'comment', text } };
    }
    default:
      // « échéance », « responsable », « étape » et toute action inconnue : refusés (D-66, D-69, D-112).
      return bad('Cette action n’existe pas : une règle ne change jamais l’échéance, le responsable ni le statut.');
  }
}

/** Règle reçue (objet) : forme exacte (clé inconnue refusée), bornes tenues. Idempotente. */
export function validateRuleSpec(value: unknown): Check<RuleSpec> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return bad(SPEC_ILLEGIBLE);
  const o = value as Record<string, unknown>;
  if (!onlyKeys(o, ['when', 'only', 'then']) || !Array.isArray(o.only) || !Array.isArray(o.then)) return bad(SPEC_ILLEGIBLE);
  const when = parseTrigger(o.when);
  if (!when.ok) return when;
  if (o.only.length > RULE_CONDITIONS_MAX) return bad(tooManyConditionsMessage());
  if (o.then.length > RULE_ACTIONS_MAX) return bad(tooManyActionsMessage());
  if (o.then.length === 0) return bad(NO_ACTION_MESSAGE);
  const only: RuleCondition[] = [];
  for (const raw of o.only) {
    const c = parseCondition(raw);
    if (!c.ok) return c;
    only.push(c.value);
  }
  const then: RuleAction[] = [];
  for (const raw of o.then) {
    const a = parseAction(raw);
    if (!a.ok) return a;
    then.push(a.value);
  }
  if (then.filter((a) => a.kind === 'move').length > 1) return bad('Une règle range la carte une seule fois.');
  return { ok: true, value: { when: when.value, only, then } };
}

/** Texte stocké → règle ; contenu invalide ou trop long = `null` (règle « illisible », jamais d'exception à la lecture). */
export function readRuleSpec(text: unknown): RuleSpec | null {
  if (typeof text !== 'string' || text.length > RULE_SPEC_MAX_BYTES) return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return null;
  }
  const r = validateRuleSpec(parsed);
  return r.ok ? r.value : null;
}

/** Texte à stocker : forme canonique (même règle = même texte). */
export function serializeRuleSpec(spec: RuleSpec): string {
  return JSON.stringify({ when: spec.when, only: spec.only, then: spec.then });
}

/** Colonnes et étiquettes citées par une règle (pour les vérifier dans le projet). */
export function referencesOf(spec: RuleSpec): { columns: string[]; labels: string[] } {
  const columns = new Set<string>();
  const labels = new Set<string>();
  if (spec.when.kind === 'arrives') columns.add(spec.when.column);
  if (spec.when.kind === 'labelAdded') labels.add(spec.when.label);
  for (const c of spec.only) {
    if (c.kind === 'column') columns.add(c.column);
    if (c.kind === 'label') labels.add(c.label);
  }
  for (const a of spec.then) {
    if (a.kind === 'move') columns.add(a.column);
    if (a.kind === 'label') labels.add(a.label);
  }
  return { columns: [...columns], labels: [...labels] };
}

/* ------------------------------------------------------------------------------------------------ Correspondance */

/** Ce que la règle sait de la carte au moment du geste (lu par l'écran, jamais ici). */
export interface RuleCardView {
  /** Colonne où la carte s'affiche, `null` si inconnue. */
  columnId: string | null;
  done: boolean;
  labelIds: ReadonlySet<string>;
}

/** Ce que la règle sait de l'événement : genre, et l'étiquette posée si c'est une pose d'étiquette. */
export interface RuleEventView {
  kind: CardEventKind;
  labelId?: string | undefined;
}

/** Le déclencheur correspond-il à l'événement (et à la carte, pour une arrivée dans une colonne) ? */
export function triggerMatches(trigger: RuleTrigger, event: RuleEventView, card: RuleCardView): boolean {
  switch (trigger.kind) {
    case 'arrives':
      return (event.kind === 'card.created' || event.kind === 'card.moved') && card.columnId === trigger.column;
    case 'labelAdded':
      return event.kind === 'card.labelAdded' && event.labelId === trigger.label;
    case 'done':
      return event.kind === 'card.done';
    case 'dueIn':
    case 'dueToday':
    case 'overdue':
      return false; // une règle d'échéance ne se réveille jamais sur un geste : elle agit à l'ouverture de l'application (`dueMatches`)
  }
}

export function conditionHolds(c: RuleCondition, card: RuleCardView): boolean {
  switch (c.kind) {
    case 'column':
      return (card.columnId === c.column) === c.is;
    case 'label':
      return card.labelIds.has(c.label) === c.has;
    case 'notDone':
      return !card.done;
  }
}

/** Vrai si l'événement réveille la règle sur cette carte : déclencheur ET toutes les conditions. */
export function matches(spec: RuleSpec, event: RuleEventView, card: RuleCardView): boolean {
  return triggerMatches(spec.when, event, card) && spec.only.every((c) => conditionHolds(c, card));
}

/**
 * Cartes d'un tableau que ses règles peuvent toucher : jamais une carte à statuts (`guard`, D-66, D-69). `none` : toutes en ont, aucune
 * règle n'y agira jamais ; `some` : une partie. L'écran le dit au lieu de proposer une règle sans effet.
 */
export type RulesReach = 'all' | 'some' | 'none';
export function rulesReach(types: readonly { key: string; workflow?: string | null | undefined }[], typeKeys: readonly string[]): RulesReach {
  const shown = types.filter((t) => typeKeys.includes(t.key));
  const steps = shown.filter((t) => t.workflow).length;
  return steps === 0 ? 'all' : steps === shown.length ? 'none' : 'some';
}

/* ------------------------------------------------------------------------------------------------ Garde-fous */

/** Raisons fermées d'une règle qui n'a pas agi (aucune ne cite un titre, un nom ni un nombre). */
export const SKIP_REASONS = ['rights', 'cardGone', 'columnGone', 'labelGone', 'steps', 'cap', 'lent'] as const;
export type SkipReason = (typeof SKIP_REASONS)[number];

export type GuardVerdict = { run: true } | { run: false; why: 'origin' | 'paused' | 'disabled' | 'archived' | 'unreadable' | 'steps' | 'cap' };

export interface GuardInput {
  origin: EventOrigin | string;
  paused: boolean;
  enabled: boolean;
  archived: boolean;
  /** `false` : la règle cite une colonne ou une étiquette absente du projet, ou son contenu est illisible. */
  readable: boolean;
  /** `true` : la carte suit les étapes de la méthode (jamais touchée : D-66, D-69). */
  cardOnSteps: boolean;
  /** Actions déjà comptées dans l'heure écoulée. */
  usedInHour: number;
  cap: number;
}

/**
 * Décision de garde-fous, fonction pure. L'ordre est celui de la phrase de l'écran : seule la personne réveille une règle (une origine
 * autre — bouton, répétition, ou une règle — ne déclenche rien : boucle impossible), la pause arrête tout, une règle désactivée, mise
 * de côté ou à corriger ne tourne pas, une carte à étapes est sautée, le plafond de l'heure coupe.
 */
export function guard(g: GuardInput): GuardVerdict {
  if (!triggersAutomation({ origin: g.origin as EventOrigin })) return { run: false, why: 'origin' };
  if (g.paused) return { run: false, why: 'paused' };
  if (g.archived) return { run: false, why: 'archived' };
  if (!g.enabled) return { run: false, why: 'disabled' };
  if (!g.readable) return { run: false, why: 'unreadable' };
  if (g.cardOnSteps) return { run: false, why: 'steps' };
  if (g.usedInHour >= g.cap) return { run: false, why: 'cap' };
  return { run: true };
}

/** Exécutions comptées pour le plafond : celles qui ont commencé dans l'heure glissante (`now` toujours passé, jamais l'horloge ici). */
export function inLastHour(startedAtIso: string, nowIso: string): boolean {
  const t = Date.parse(startedAtIso);
  const n = Date.parse(nowIso);
  if (!Number.isFinite(t) || !Number.isFinite(n)) return false;
  return t > n - RULE_HOUR_MS && t <= n;
}

/** Plafond reçu : entier de 10 à 500. */
export function validateCap(v: unknown): Check<number> {
  if (typeof v !== 'number' || !Number.isInteger(v) || v < RULE_CAP_MIN || v > RULE_CAP_MAX) return bad(`Le plafond va de ${RULE_CAP_MIN} à ${RULE_CAP_MAX} actions par heure.`);
  return { ok: true, value: v };
}

/** Ordre d'exécution : rang, puis identifiant — déterministe. */
export function byRuleOrder<T extends { position: number; id: string }>(rules: readonly T[]): T[] {
  return [...rules].sort((a, b) => a.position - b.position || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
}

/* ------------------------------------------------------------------------------------------------ Échéances (T12c) */

export type DueTrigger = Extract<RuleTrigger, { kind: 'dueIn' | 'dueToday' | 'overdue' }>;

/** Règle d'échéance (agit à l'ouverture de l'application) ou règle d'événement (agit à l'occasion d'un geste) : deux familles qui ne se mêlent jamais. */
export function isDueTrigger(t: RuleTrigger): t is DueTrigger {
  return t.kind === 'dueIn' || t.kind === 'dueToday' || t.kind === 'overdue';
}

/** Jours de `today` à `due` (positif : l'échéance est à venir). `null` : une des deux dates n'est pas une date réelle. */
export function daysUntil(due: unknown, today: unknown): number | null {
  if (!isIsoDate(due) || !isIsoDate(today)) return null;
  return dayNumber(due) - dayNumber(today);
}

/** Ce qui sert à juger « dans N jours » (CAL-d) : le calendrier de travail de la personne responsable (ou de l'équipe) et le jour où la règle existe. */
export interface DueCalendar {
  /** Calendrier résolu **par le serveur** (jamais celui de l'écran à la marque). `null` ou absent : « dans N jours » n'agit pas, au lieu de deviner (PD-4). */
  cal?: WorkCalendar | null;
  /**
   * Jour (AAAA-MM-JJ) où la règle a été créée. Après l'échéance, « dans N jours » n'agit que si la règle existait déjà avant (PD-2) ; `undefined` :
   * ce jugement est fait ailleurs (l'écran ne connaît pas ce jour, le serveur le juge).
   */
  ruleFrom?: string | undefined;
}

/**
 * L'échéance de la carte correspond-elle au déclencheur ce jour-là ? Une carte sans échéance (ou à échéance illisible) ne correspond jamais.
 * « Dans N jours ou moins » (D-132 (1), PD-1 à PD-3) : jours de travail de `today` à l'échéance, **les deux compris** ; la règle agit dès que ce
 * nombre vaut N ou moins (0 compris : échéance un jour non travaillé), et après l'échéance tant qu'elle n'a jamais agi (marque) pour une règle
 * déjà créée à ce moment. « Aujourd'hui » et « dépassée » restent des comparaisons de dates.
 */
export function dueMatches(t: DueTrigger, due: unknown, today: unknown, calendar: DueCalendar = {}): boolean {
  const d = daysUntil(due, today);
  if (d === null) return false;
  switch (t.kind) {
    case 'dueIn': {
      if (!calendar.cal) return false;
      // Une échéance hors de la plage du calendrier (après 2999, faute de frappe sur l'année) est loin : jamais une erreur qui arrêterait le tour.
      if (d >= 0) return (due as string) <= MAX_DATE && workdaysLeft(calendar.cal, today as string, due as string) <= t.days;
      return calendar.ruleFrom === undefined || calendar.ruleFrom <= (due as string);
    }
    case 'dueToday':
      return d === 0;
    case 'overdue':
      return d < 0;
  }
}

/**
 * Jour de création d'une règle **au jour local du poste** (PD-2), le même repère que le jour de la carte et l'échéance : jamais le préfixe UTC
 * de l'horodatage (une règle créée à 00:30 à Paris est du jour même, pas de la veille ; intégration de CAL-d, D-160).
 */
export function ruleDayOf(createdAt: string): string | undefined {
  const t = Date.parse(createdAt);
  return Number.isFinite(t) ? toIsoDate(new Date(t)) : undefined;
}

/** Clé de la marque « cette règle a agi sur cette carte pour cette échéance » : l'échéance de la carte + le seuil. Échéance changée (ou seuil changé) = clé neuve. */
export function dueFireKey(t: DueTrigger, due: string): string | null {
  if (!isIsoDate(due)) return null;
  return `${due}:${t.kind === 'dueIn' ? `in${t.days}` : t.kind === 'dueToday' ? 'today' : 'overdue'}`;
}

const FIRE_KEY = /^(\d{4}-\d{2}-\d{2}):(?:in([1-9]|[12][0-9]|30)|today|overdue)$/;

/** Clé reçue : forme stricte et **date réelle** (`2026-02-30` refusée). */
export function validateFireKey(v: unknown): Check<string> {
  if (typeof v !== 'string' || v.length > 24) return bad('Cette marque d’échéance est mal formée.');
  const m = FIRE_KEY.exec(v);
  if (!m || !isIsoDate(m[1])) return bad('Cette marque d’échéance est mal formée.');
  return { ok: true, value: v };
}

/** Jour reçu de l'écran : `AAAA-MM-JJ`, date réelle, entre 2000 et 2999. Jamais lu sur une horloge ici. */
export function validateDay(v: unknown): Check<string> {
  if (!isIsoDate(v) || v < RULE_DAY_MIN || v > RULE_DAY_MAX) return bad('Le jour du poste est invalide : vérifiez la date de l’ordinateur.');
  return { ok: true, value: v };
}

/** Le jour envoyé est-il à moins de `skew` jours civils du jour de référence (celui de l'horloge qui écrit) ? */
export function isNearDay(day: string, reference: string, skew: number = RULE_TODAY_SKEW_DAYS): boolean {
  const d = daysUntil(day, reference);
  return d !== null && Math.abs(d) <= skew;
}

export type DueGuardWhy = 'paused' | 'disabled' | 'archived' | 'unreadable' | 'steps' | 'cap';
export interface DueGuardInput {
  paused: boolean;
  enabled: boolean;
  archived: boolean;
  readable: boolean;
  cardOnSteps: boolean;
  usedInHour: number;
  cap: number;
}

/** Garde-fous d'une règle d'échéance (mêmes que `guard`, sans « origine » : la règle n'est pas réveillée par un geste). */
export function dueGuard(g: DueGuardInput): { run: true } | { run: false; why: DueGuardWhy } {
  if (g.paused) return { run: false, why: 'paused' };
  if (g.archived) return { run: false, why: 'archived' };
  if (!g.enabled) return { run: false, why: 'disabled' };
  if (!g.readable) return { run: false, why: 'unreadable' };
  if (g.cardOnSteps) return { run: false, why: 'steps' };
  if (g.usedInHour >= g.cap) return { run: false, why: 'cap' };
  return { run: true };
}
