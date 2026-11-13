/**
 * Gestes fermés d'un bouton du Kanban (T11a, UC-16, UC-37, UC-42) : règles pures, sans état. Lu par le service (validation à l'origine
 * et au rejeu), par la suite d'exécution de l'écran, par l'aperçu et par les essais. Aucun geste n'est un texte qui s'exécute : un
 * bouton est une liste de gestes choisis dans un menu, jamais de script (D-112). Les gestes d'une automatisation ne changent
 * **jamais** l'étape d'une carte, ne clôturent pas, ne supprime rien, ne touchent aucun nombre du projet (D-66, D-69).
 *
 * Ce fichier n'importe que le noyau (`dates`, `automation-limits`).
 */
import { DEPARTURE_DAYS } from './workday-words';
import { addDays, formatDateFr, isIsoDate } from './dates';
import { addWorkdays, isWorkday, type WorkCalendar } from './workdays';
import { isBlankText } from './text';
import {
  BUTTON_COMMENT_MAX,
  BUTTON_DUE_DAYS_MAX,
  BUTTON_LABEL_NAME_MAX,
  BUTTON_MAX_CARDS_CREATED,
  BUTTON_MAX_CARDS_TOUCHED,
  BUTTON_MAX_STEPS,
  BUTTON_NAME_MAX,
  BUTTON_PERSON_NAME_MAX,
  BUTTON_SPEC_MAX_BYTES,
  RUN_EFFECTS_MAX_BYTES,
} from './automation-limits';

const ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const CONTROL = /[\u0000-\u001f\u007f]/;
const count = (s: string): number => Array.from(s).length;

/* ------------------------------------------------------------------------------------------------ Gestes */

export const STEP_KINDS = ['move', 'done', 'label', 'due', 'assignee', 'archive', 'comment'] as const;
export type StepKind = (typeof STEP_KINDS)[number];

export type Step =
  | { kind: 'move'; column: string }
  | { kind: 'done'; done: boolean }
  | { kind: 'label'; mode: 'add' | 'remove'; name: string }
  /** `days` : « dans N jours de travail » (aujourd'hui exclu, CAL-f) ; `null` : retirer l'échéance. */
  | { kind: 'due'; days: number | null }
  | { kind: 'assignee'; who: 'me' | 'none' | 'person'; name?: string }
  | { kind: 'archive' }
  | { kind: 'comment'; text: string };

/** Sur quoi un bouton agit : la carte où il est pressé, les cartes d'une colonne, ou une carte neuve faite d'un modèle. */
export type Target =
  | { kind: 'card' }
  | { kind: 'column'; column: string; doneOnly: boolean }
  | { kind: 'new'; template: string; column: string };

export interface ButtonSpec {
  target: Target;
  steps: Step[];
}

export type ButtonScope = 'card' | 'board';

export const SPEC_ILLEGIBLE = 'Ce bouton est illisible : mettez-le de côté et recréez-le.';
export const NAME_EMPTY_MESSAGE = 'Donnez un nom au bouton.';
export const nameTooLongMessage = (): string => `Le nom d’un bouton tient en ${BUTTON_NAME_MAX} signes au plus.`;
export const tooManyStepsMessage = (): string => `Un bouton fait ${BUTTON_MAX_STEPS} gestes au plus.`;
export const NO_STEP_MESSAGE = 'Choisissez au moins un geste.';

export type Check<T> = { ok: true; value: T } | { ok: false; message: string };
const bad = (message: string): { ok: false; message: string } => ({ ok: false, message });

/** Nom nettoyé d'un bouton : blancs de bord retirés, **refusé s'il est trop long, jamais coupé**. Idempotent. */
export function validateButtonName(raw: unknown): Check<string> {
  if (typeof raw !== 'string') return bad(NAME_EMPTY_MESSAGE);
  const name = raw.replace(/\s+/g, ' ').trim();
  if (isBlankText(name)) return bad(NAME_EMPTY_MESSAGE);
  if (CONTROL.test(name)) return bad('Le nom d’un bouton ne peut pas contenir de caractère de commande.');
  if (count(name) > BUTTON_NAME_MAX) return bad(nameTooLongMessage());
  return { ok: true, value: name };
}

function cleanLine(raw: unknown, max: number, what: string): Check<string> {
  if (typeof raw !== 'string') return bad(`${what} : texte attendu.`);
  const v = raw.replace(/\s+/g, ' ').trim();
  if (isBlankText(v)) return bad(`${what} : ce champ est vide.`);
  if (CONTROL.test(v)) return bad(`${what} : caractère non permis.`);
  if (count(v) > max) return bad(`${what} : ${max} signes au plus.`);
  return { ok: true, value: v };
}

const onlyKeys = (o: Record<string, unknown>, keys: readonly string[]): boolean => Object.keys(o).every((k) => keys.includes(k));

/** Un geste reçu : forme exacte (clé inconnue refusée), bornes tenues, texte refusé s'il est trop long. Idempotent. */
export function parseStep(value: unknown): Check<Step> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return bad(SPEC_ILLEGIBLE);
  const o = value as Record<string, unknown>;
  switch (o.kind) {
    case 'move': {
      if (!onlyKeys(o, ['kind', 'column']) || typeof o.column !== 'string' || !ID.test(o.column)) return bad('Choisissez la colonne où déplacer.');
      return { ok: true, value: { kind: 'move', column: o.column } };
    }
    case 'done': {
      if (!onlyKeys(o, ['kind', 'done']) || typeof o.done !== 'boolean') return bad(SPEC_ILLEGIBLE);
      return { ok: true, value: { kind: 'done', done: o.done } };
    }
    case 'label': {
      if (!onlyKeys(o, ['kind', 'mode', 'name']) || (o.mode !== 'add' && o.mode !== 'remove')) return bad(SPEC_ILLEGIBLE);
      const name = cleanLine(o.name, BUTTON_LABEL_NAME_MAX, 'Étiquette');
      if (!name.ok) return name;
      return { ok: true, value: { kind: 'label', mode: o.mode, name: name.value } };
    }
    case 'due': {
      if (!onlyKeys(o, ['kind', 'days'])) return bad(SPEC_ILLEGIBLE);
      if (o.days === null) return { ok: true, value: { kind: 'due', days: null } };
      if (typeof o.days !== 'number' || !Number.isInteger(o.days) || o.days < 0 || o.days > BUTTON_DUE_DAYS_MAX) return bad(`Le nombre de jours va de 0 à ${BUTTON_DUE_DAYS_MAX}.`);
      return { ok: true, value: { kind: 'due', days: o.days } };
    }
    case 'assignee': {
      if (!onlyKeys(o, ['kind', 'who', 'name']) || (o.who !== 'me' && o.who !== 'none' && o.who !== 'person')) return bad(SPEC_ILLEGIBLE);
      if (o.who !== 'person') {
        if (o.name !== undefined) return bad(SPEC_ILLEGIBLE);
        return { ok: true, value: { kind: 'assignee', who: o.who } };
      }
      const name = cleanLine(o.name, BUTTON_PERSON_NAME_MAX, 'Responsable');
      if (!name.ok) return name;
      return { ok: true, value: { kind: 'assignee', who: 'person', name: name.value } };
    }
    case 'archive': {
      if (!onlyKeys(o, ['kind'])) return bad(SPEC_ILLEGIBLE);
      return { ok: true, value: { kind: 'archive' } };
    }
    case 'comment': {
      if (!onlyKeys(o, ['kind', 'text']) || typeof o.text !== 'string') return bad(SPEC_ILLEGIBLE);
      const text = o.text.replace(/\r\n?/g, '\n').trim();
      if (text === '') return bad('Écrivez le texte du commentaire.');
      if (count(text) > BUTTON_COMMENT_MAX) return bad(`Le commentaire est trop long : ${BUTTON_COMMENT_MAX.toLocaleString('fr-FR')} signes au plus.`);
      return { ok: true, value: { kind: 'comment', text } };
    }
    default:
      return bad(SPEC_ILLEGIBLE);
  }
}

function parseTarget(value: unknown): Check<Target> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return bad(SPEC_ILLEGIBLE);
  const o = value as Record<string, unknown>;
  if (o.kind === 'card') return onlyKeys(o, ['kind']) ? { ok: true, value: { kind: 'card' } } : bad(SPEC_ILLEGIBLE);
  if (o.kind === 'column') {
    if (!onlyKeys(o, ['kind', 'column', 'doneOnly']) || typeof o.column !== 'string' || !ID.test(o.column) || typeof o.doneOnly !== 'boolean') return bad('Choisissez la colonne visée.');
    return { ok: true, value: { kind: 'column', column: o.column, doneOnly: o.doneOnly } };
  }
  if (o.kind === 'new') {
    if (!onlyKeys(o, ['kind', 'template', 'column']) || typeof o.template !== 'string' || !ID.test(o.template) || typeof o.column !== 'string' || !ID.test(o.column)) return bad('Choisissez le modèle et la colonne.');
    return { ok: true, value: { kind: 'new', template: o.template, column: o.column } };
  }
  return bad(SPEC_ILLEGIBLE);
}

/** Gestes permis sur une carte neuve (rien qui la déplace ou l'archive : elle est rangée par sa création). */
const NEW_CARD_STEPS: readonly StepKind[] = ['done', 'label', 'due', 'assignee', 'comment'];

/** Spec reçue (objet) : cible, gestes (10 au plus), accord entre la portée et la cible. */
export function validateSpec(value: unknown, scope: ButtonScope): Check<ButtonSpec> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return bad(SPEC_ILLEGIBLE);
  const o = value as Record<string, unknown>;
  if (!onlyKeys(o, ['target', 'steps']) || !Array.isArray(o.steps)) return bad(SPEC_ILLEGIBLE);
  const target = parseTarget(o.target);
  if (!target.ok) return target;
  if ((scope === 'card') !== (target.value.kind === 'card')) return bad('Ce bouton ne vise pas ce qu’annonce sa portée : bouton de carte pour la carte, bouton de tableau pour des colonnes.');
  if (o.steps.length > BUTTON_MAX_STEPS) return bad(tooManyStepsMessage());
  const steps: Step[] = [];
  for (const raw of o.steps) {
    const s = parseStep(raw);
    if (!s.ok) return s;
    steps.push(s.value);
  }
  if (steps.length === 0 && target.value.kind !== 'new') return bad(NO_STEP_MESSAGE);
  if (target.value.kind === 'new' && steps.some((s) => !NEW_CARD_STEPS.includes(s.kind))) return bad('Une carte créée est déjà rangée dans sa colonne : on ne la déplace ni ne l’archive.');
  if (target.value.kind === 'card' && steps.some((s) => s.kind === 'move') && steps.filter((s) => s.kind === 'move').length > 1) return bad('Un bouton déplace la carte une seule fois.');
  return { ok: true, value: { target: target.value, steps } };
}

/** Texte stocké → spec ; contenu invalide = `null` (bouton « Illisible », jamais d'exception au chargement). */
export function readSpec(text: unknown, scope: ButtonScope): ButtonSpec | null {
  if (typeof text !== 'string' || text.length > BUTTON_SPEC_MAX_BYTES) return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return null;
  }
  const r = validateSpec(parsed, scope);
  return r.ok ? r.value : null;
}

/** Texte à stocker : forme canonique (même spec = même texte). */
export function serializeSpec(spec: ButtonSpec): string {
  return JSON.stringify({ target: spec.target, steps: spec.steps });
}

/** Gestes qui ont besoin d'un droit chacun, et le verbe qui le dit. */
export const STEP_RIGHT: Record<StepKind, 'place' | 'setDone' | 'labels' | 'edit' | 'archive' | 'comment'> = {
  move: 'place',
  done: 'setDone',
  label: 'labels',
  due: 'edit',
  assignee: 'edit',
  archive: 'archive',
  comment: 'comment',
};
export const STEP_VERB: Record<StepKind, string> = {
  move: 'déplacer des cartes',
  done: 'cocher « Terminé »',
  label: 'poser ou retirer une étiquette',
  due: 'changer l’échéance',
  assignee: 'changer le responsable',
  archive: 'archiver des cartes',
  comment: 'écrire un commentaire',
};

/** Un bouton qui archive passe toujours par l'aperçu (opération sensible, catégorie suppression : cet appui vaut confirmation). */
export const needsPreview = (spec: ButtonSpec): boolean => spec.target.kind !== 'card' || spec.steps.some((s) => s.kind === 'archive');

/* ------------------------------------------------------------------------------------------------ Aperçu */

export interface PlanCard {
  id: string;
  ref: string;
  title: string;
  /** Colonne où la carte est affichée (colonne des cartes nouvelles comprise), `null` si inconnue. */
  columnId: string | null;
  done: boolean;
  /** `true` : la carte a une case « Terminé » (sans étapes, présente sur le tableau). */
  hasDoneBox: boolean;
  /** `true` : carte à étapes de la méthode — jamais touchée par un bouton (D-66, D-69). */
  onSteps: boolean;
  archived: boolean;
  deleted: boolean;
  /** `true` : le compte peut modifier cette carte (droit partiel : carte par carte). */
  canEdit: boolean;
  labelNames: readonly string[];
  due: string | null;
  assignee: string | null;
  /** `false` : le type de la carte n'a ni rôle « échéance » ni rôle « date » (aucun champ où écrire une échéance). Facultatif : absent = oui. */
  hasDue?: boolean;
  /** `false` : le type de la carte n'a pas de rôle « responsable ». Facultatif : absent = oui. */
  hasAssignee?: boolean;
}

export interface PlanState {
  columns: readonly { id: string; label: string; archived: boolean }[];
  labelNames: readonly string[];
  me: string;
  /** `assignee` : responsable inscrit dans le modèle (la carte neuve le reçoit avant les gestes). Facultatif : absent = personne. */
  templates: readonly { id: string; title: string; usable: boolean; archived: boolean; assignee?: string | null; hasDue?: boolean; hasAssignee?: boolean }[];
  /**
   * Jours de travail à compter pour une personne (CAL-f, D-164) : lus par l'écran, jamais par ce fichier. **Absent = jours non lus** : l'échéance
   * d'un geste « dans N jours » n'est pas posée et l'aperçu dit pourquoi (PD-4, « n'agit pas au lieu de deviner »).
   */
  dueDays?: DueDaysOf;
}

export type PlanRights = Record<'place' | 'setDone' | 'labels' | 'edit' | 'archive' | 'comment' | 'create', boolean>;

export interface PlanItem {
  cardId: string | null;
  ref: string;
  title: string;
  lines: string[];
  /** Gestes de ce bouton qui ne s'appliquent pas à cette carte, avec la raison. */
  skippedSteps: string[];
}

export interface Plan {
  willDo: PlanItem[];
  notTouched: { cardId: string; ref: string; title: string; why: string }[];
  /** Cartes de plus que le plafond : non touchées. */
  overflow: number;
  /** Phrase si le compte ne peut pas faire tous les gestes (bouton grisé), sinon `null`. */
  blocked: string | null;
  archives: boolean;
  /** Cartes créées par cet appui. */
  creates: number;
}

export const WHY = {
  deleted: 'la carte est supprimée',
  archived: 'la carte est archivée',
  onSteps: 'la carte suit les statuts de la méthode',
  noRight: 'votre compte ne peut pas la modifier',
  nothing: 'aucun geste ne s’applique',
  alreadyDone: 'déjà dans cet état',
} as const;

export const blockedSentence = (kinds: readonly StepKind[]): string => `Ce bouton fait aussi : ${[...new Set(kinds)].map((k) => STEP_VERB[k]).join(', ')} — que votre compte ne peut pas faire.`;

/** Date « aujourd'hui + N jours » en jours du calendrier (avant CAL-f ; plus employée par les gestes, gardée pour qui veut une date civile). */
export function dueFromToday(today: string, days: number): string {
  if (!isIsoDate(today)) throw new Error('today invalide');
  return addDays(today, days);
}

/* ------------------------------------------------------------------------------------------------ Jours de travail (CAL-f) */

/** Jours à compter pour une personne : son calendrier et d'où il vient (« jours de Paul », « jours de l'équipe »), ou pourquoi ils ne se lisent pas. */
export type DueDaysResult = { ok: true; calendar: WorkCalendar; origin: string } | { ok: false; why: string };
/** `null` : la carte n'a pas de personne nommée responsable, donc les jours de l'équipe. */
export type DueDaysOf = (who: string | null) => DueDaysResult;
/** Une échéance en jours de travail : la date, d'où viennent les jours, et si elle tombe un jour non travaillé (N = 0) ; ou la raison de ne pas la poser. */
export type DueOutcome = { due: string; origin: string; nonWorkday: boolean } | { due: null; why: string };

export const DUE_DAYS_UNREAD = 'les jours de travail n’ont pas pu être lus';
export const DUE_NO_WORKDAY = 'aucun jour de travail trouvé avant l’an 2999';
export const NON_WORKDAY_PHRASE = 'tombe un jour non travaillé';
export const dueUnreadFor = (who: string): string => `les jours de travail de ${who} ne se lisent pas depuis ce compte`;
export const dueCountedNote = (origin: string): string =>
  origin === DEPARTURE_DAYS ? `Échéance comptée en jours de travail (${DEPARTURE_DAYS}).` : `Échéance comptée avec les ${origin}.`;
export const dueNonWorkdayNote = (ref: string, due: string): string => `${ref} : l’échéance du ${formatDateFr(due)} ${NON_WORKDAY_PHRASE}.`;
export const dueUnsetNote = (ref: string, why: string): string => `${ref} : échéance non posée (${why}).`;
/** Le type de la carte n'a pas de champ d'échéance (ni rôle « échéance », ni rôle « date ») : rien n'est écrit, et l'aperçu ne l'annonce jamais. */
export const DUE_NO_FIELD = 'ce type de carte n’a pas d’échéance';
/** Le type de la carte n'a pas de rôle « responsable » : l'étape est un saut dit, et ne change pas la personne dont on compte les jours. */
export const ASSIGNEE_NO_FIELD = 'responsable : ce type de carte n’en a pas';
export const assigneeUnsetNote = (ref: string): string => `${ref} : responsable non posé (ce type de carte n’a pas de responsable).`;
const dueLine = (to: string, origin: string, nonWorkday: boolean): string => `${to} (${origin})${nonWorkday ? ` — ${NON_WORKDAY_PHRASE}` : ''}`;

/**
 * Échéance « `days` jours de travail après `from` » (`from` exclu ; 0 : `from` tel quel) selon les jours de `who` (CAL-f, D-136 Q4 (a)). Ne lève jamais :
 * jours non lus, aucun jour de travail avant la borne ou entrée invalide → `{ due: null, why }`. Une date n'est jamais déplacée.
 */
export function dueInWorkdays(from: string, days: number, who: string | null, daysOf?: DueDaysOf): DueOutcome {
  if (!daysOf) return { due: null, why: DUE_DAYS_UNREAD };
  let found: DueDaysResult;
  try {
    found = daysOf(who);
  } catch {
    return { due: null, why: DUE_DAYS_UNREAD };
  }
  if (!found.ok) return { due: null, why: found.why };
  try {
    const to = addWorkdays(found.calendar, from, days);
    return { due: to, origin: found.origin, nonWorkday: days === 0 && !isWorkday(found.calendar, to) };
  } catch {
    return { due: null, why: DUE_NO_WORKDAY };
  }
}

/** Responsable à l'écran après un geste « responsable » appliqué. */
const assigneeAfter = (step: Extract<Step, { kind: 'assignee' }>, state: PlanState): string | null => (step.who === 'me' ? state.me : step.who === 'none' ? null : (step.name ?? null));

const colLabel = (s: PlanState, id: string): string | null => {
  const c = s.columns.find((x) => x.id === id);
  return c && !c.archived ? c.label : null;
};

/** Ligne d'aperçu d'un geste sur une carte, ou la raison pour laquelle il ne s'applique pas. */
export function stepOnCard(step: Step, card: PlanCard, state: PlanState, today: string): { line: string } | { skip: string } {
  switch (step.kind) {
    case 'move': {
      const label = colLabel(state, step.column);
      if (label === null) return { skip: 'déplacer : la colonne n’existe plus ou est archivée' };
      if (card.columnId === step.column) return { skip: `déplacer : déjà dans « ${label} »` };
      const from = card.columnId ? colLabel(state, card.columnId) : null;
      return { line: from ? `passe de « ${from} » à « ${label} »` : `passe dans « ${label} »` };
    }
    case 'done':
      if (!card.hasDoneBox) return { skip: 'Terminé : cette carte n’a pas de case « Terminé »' };
      if (card.done === step.done) return { skip: `Terminé : déjà ${step.done ? 'cochée' : 'décochée'}` };
      return { line: step.done ? 'est cochée « Terminé »' : 'est décochée' };
    case 'label': {
      if (!state.labelNames.includes(step.name)) return { skip: `étiquette « ${step.name} » : introuvable dans ce projet` };
      const has = card.labelNames.includes(step.name);
      if (step.mode === 'add') return has ? { skip: `étiquette « ${step.name} » : déjà posée` } : { line: `reçoit l’étiquette « ${step.name} »` };
      return has ? { line: `perd l’étiquette « ${step.name} »` } : { skip: `étiquette « ${step.name} » : déjà absente` };
    }
    case 'due': {
      if (card.hasDue === false) return { skip: step.days === null ? `échéance : ${DUE_NO_FIELD}` : `échéance non posée : ${DUE_NO_FIELD}` };
      if (step.days === null) return card.due === null ? { skip: 'échéance : déjà vide' } : { line: 'perd son échéance' };
      // Les jours de la personne nommée responsable de la carte (après un geste « responsable » qui précède), sinon ceux de l'équipe (CAL-f).
      const out = dueInWorkdays(today, step.days, card.assignee, state.dueDays);
      if (out.due === null) return { skip: `échéance non posée : ${out.why}` };
      return card.due === out.due ? { skip: `échéance : déjà au ${out.due}` } : { line: `a pour échéance le ${dueLine(out.due, out.origin, out.nonWorkday)}` };
    }
    case 'assignee': {
      if (card.hasAssignee === false) return { skip: ASSIGNEE_NO_FIELD };
      const to = step.who === 'me' ? state.me : step.who === 'none' ? null : (step.name ?? null);
      if ((card.assignee ?? null) === to) return { skip: 'responsable : inchangé' };
      return { line: to === null ? 'n’a plus de responsable' : `a pour responsable ${to}` };
    }
    case 'archive':
      return { line: 'est archivée (restaurable)' };
    case 'comment':
      return { line: 'reçoit un commentaire (qui ne s’annule pas tout seul)' };
  }
}

/**
 * Ce qu'un bouton va faire, et ce qu'il ne touchera pas, **sans jour courant implicite** (`today` en paramètre). `cards` : les cartes visées
 * dans l'ordre d'affichage. Les plafonds (20 cartes) s'appliquent ici : les cartes en trop sont dites, jamais touchées.
 */
export function planButtonRun(spec: ButtonSpec, cards: readonly PlanCard[], state: PlanState, rights: PlanRights, today: string): Plan {
  const plan: Plan = { willDo: [], notTouched: [], overflow: 0, blocked: null, archives: spec.steps.some((s) => s.kind === 'archive'), creates: 0 };
  const missing = spec.steps.filter((s) => !rights[STEP_RIGHT[s.kind]]).map((s) => s.kind);
  if (spec.target.kind === 'new' && !rights.create) missing.push('move');
  if (missing.length > 0) {
    plan.blocked = blockedSentence(missing);
    return plan;
  }
  if (spec.target.kind === 'new') {
    const t = state.templates.find((x) => x.id === (spec.target as { template: string }).template);
    const col = colLabel(state, spec.target.column);
    if (!t || t.archived || !t.usable) plan.notTouched.push({ cardId: '', ref: '', title: '', why: 'le modèle de carte n’existe plus ou est illisible' });
    else if (col === null) plan.notTouched.push({ cardId: '', ref: '', title: '', why: 'la colonne n’existe plus ou est archivée' });
    else {
      plan.creates = 1;
      // La carte neuve reçoit d'abord les champs du modèle (dont le responsable), puis les gestes dans l'ordre : l'échéance compte les jours du dernier responsable posé.
      const lines = [`une carte « ${t.title} » est créée dans « ${col} »`];
      const skipped: string[] = [];
      let who = t.assignee?.trim() ? t.assignee : null;
      for (const step of spec.steps) {
        if (step.kind === 'assignee') {
          if (t.hasAssignee === false) skipped.push(ASSIGNEE_NO_FIELD);
          else who = assigneeAfter(step, state);
        } else if (step.kind === 'due' && step.days !== null) {
          const out = t.hasDue === false ? ({ due: null, why: DUE_NO_FIELD } as const) : dueInWorkdays(today, step.days, who, state.dueDays);
          lines.push(out.due === null ? `son échéance n’est pas posée : ${out.why}` : `elle a pour échéance le ${dueLine(out.due, out.origin, out.nonWorkday)}`);
        }
      }
      plan.willDo.push({ cardId: null, ref: '', title: t.title, lines, skippedSteps: skipped });
    }
    return plan;
  }
  let touched = 0;
  for (const card of cards) {
    const why = card.deleted ? WHY.deleted : card.archived ? WHY.archived : card.onSteps ? WHY.onSteps : !card.canEdit ? WHY.noRight : null;
    if (why !== null) {
      plan.notTouched.push({ cardId: card.id, ref: card.ref, title: card.title, why });
      continue;
    }
    const lines: string[] = [];
    const skipped: string[] = [];
    let current = card; // les gestes s'appliquent dans l'ordre : l'échéance compte les jours du responsable posé avant elle
    for (const step of spec.steps) {
      const r = stepOnCard(step, current, state, today);
      if ('line' in r) {
        lines.push(r.line);
        if (step.kind === 'assignee') current = { ...current, assignee: assigneeAfter(step, state) };
      } else skipped.push(r.skip);
    }
    if (lines.length === 0) {
      // Toutes les raisons, dans l'ordre des gestes : un geste déjà sans effet ne cache pas celle d'une échéance non posée.
      plan.notTouched.push({ cardId: card.id, ref: card.ref, title: card.title, why: skipped.length > 0 ? skipped.join(' ; ') : WHY.nothing });
      continue;
    }
    if (touched >= BUTTON_MAX_CARDS_TOUCHED) {
      plan.overflow += 1;
      plan.notTouched.push({ cardId: card.id, ref: card.ref, title: card.title, why: `plafond de ${BUTTON_MAX_CARDS_TOUCHED} cartes par appui atteint` });
      continue;
    }
    touched += 1;
    plan.willDo.push({ cardId: card.id, ref: card.ref, title: card.title, lines, skippedSteps: skipped });
  }
  return plan;
}

export const MAX_CREATED = BUTTON_MAX_CARDS_CREATED;

/* ------------------------------------------------------------------------------------------------ Exécutions */

export const RUN_KINDS = ['button', 'repeat', 'due'] as const;
export type RunKind = (typeof RUN_KINDS)[number];
export const RUN_STATUSES = ['started', 'done', 'partial', 'undone', 'partly_undone'] as const;
export type RunStatus = (typeof RUN_STATUSES)[number];

const TRANSITIONS: Record<RunStatus, readonly RunStatus[]> = {
  started: ['done', 'partial'],
  done: ['undone', 'partly_undone'],
  partial: ['undone', 'partly_undone'],
  undone: [],
  partly_undone: [],
};
export const canTransitionRun = (from: RunStatus, to: RunStatus): boolean => TRANSITIONS[from].includes(to);

/**
 * Identifiant **déterministe** d'une exécution, dérivé de sa clé (genre, source, occurrence) : deux postes qui réclament la même clé
 * obtiennent la même ligne, qui converge à la réception (« Choix de forme » 9). De la forme d'un identifiant de l'application (UUID).
 * Pour un bouton, `occurrenceOn` contient l'identifiant de l'appui (chaque appui est une exécution neuve).
 */
export function runIdFor(kind: RunKind, sourceId: string, occurrenceOn: string): string {
  const text = `${kind}\u0000${sourceId}\u0000${occurrenceOn}`;
  const lanes = [0x811c9dc5, 0x01000193, 0xdeadbeef, 0x9e3779b1];
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    for (let j = 0; j < 4; j++) {
      lanes[j] = Math.imul(lanes[j]! ^ (c + j * 31), 0x01000193 + j * 2) >>> 0;
      lanes[j] = (lanes[j]! ^ (lanes[(j + 1) % 4]! >>> 13)) >>> 0;
    }
  }
  const hex = lanes.map((n) => n.toString(16).padStart(8, '0')).join('');
  // Version 7 et variante, comme `newId()`.
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-7${hex.slice(13, 16)}-${((parseInt(hex[16]!, 16) & 0x3) | 0x8).toString(16)}${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
}

/* ------------------------------------------------------------------------------------------------ Bilan (effects) */

export type EffectValue = string | number | boolean | null | { column: string | null; rank: string | null };
export interface EffectChange {
  kind: StepKind;
  before: EffectValue;
  after: EffectValue;
  /** Pour une étiquette : identifiant de l'étiquette posée ou retirée. */
  labelId?: string;
}
export interface EffectCard {
  id: string;
  /** `true` : carte créée par l'exécution (s'annule en l'archivant). */
  created?: boolean;
  changes: EffectChange[];
}
export interface RunEffects {
  cards: EffectCard[];
}

function parseValue(v: unknown): EffectValue | undefined {
  if (v === null || typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean') return typeof v === 'string' && v.length > 500 ? undefined : v;
  if (typeof v === 'object' && !Array.isArray(v)) {
    const o = v as Record<string, unknown>;
    const keys = Object.keys(o);
    if (keys.length !== 2 || !keys.includes('column') || !keys.includes('rank')) return undefined;
    const col = o.column === null || (typeof o.column === 'string' && ID.test(o.column)) ? o.column : undefined;
    const rank = o.rank === null || (typeof o.rank === 'string' && /^[0-9A-Za-z]{1,128}$/.test(o.rank)) ? o.rank : undefined;
    return col === undefined || rank === undefined ? undefined : { column: col as string | null, rank: rank as string | null };
  }
  return undefined;
}

/** Bilan reçu : forme, taille (16 Ko), clés inconnues, valeurs ; `null` si discordant (jamais d'exception). */
export function parseEffects(text: unknown): RunEffects | null {
  if (typeof text !== 'string' || text.length > RUN_EFFECTS_MAX_BYTES * 2 || new TextEncoder().encode(text).length > RUN_EFFECTS_MAX_BYTES) return null;
  let o: unknown;
  try {
    o = JSON.parse(text);
  } catch {
    return null;
  }
  if (typeof o !== 'object' || o === null || Array.isArray(o) || !onlyKeys(o as Record<string, unknown>, ['cards']) || !Array.isArray((o as { cards: unknown }).cards)) return null;
  const cards: EffectCard[] = [];
  for (const c of (o as { cards: unknown[] }).cards) {
    if (typeof c !== 'object' || c === null || Array.isArray(c)) return null;
    const r = c as Record<string, unknown>;
    if (!onlyKeys(r, ['id', 'created', 'changes']) || typeof r.id !== 'string' || !ID.test(r.id) || !Array.isArray(r.changes) || r.changes.length > BUTTON_MAX_STEPS) return null;
    if (r.created !== undefined && r.created !== true) return null;
    const changes: EffectChange[] = [];
    for (const ch of r.changes) {
      if (typeof ch !== 'object' || ch === null || Array.isArray(ch)) return null;
      const x = ch as Record<string, unknown>;
      if (!onlyKeys(x, ['kind', 'before', 'after', 'labelId']) || !(STEP_KINDS as readonly unknown[]).includes(x.kind)) return null;
      const before = parseValue(x.before);
      const after = parseValue(x.after);
      if (before === undefined || after === undefined) return null;
      if (x.labelId !== undefined && (typeof x.labelId !== 'string' || !ID.test(x.labelId))) return null;
      changes.push({ kind: x.kind as StepKind, before, after, ...(x.labelId !== undefined ? { labelId: x.labelId as string } : {}) });
    }
    cards.push({ id: r.id, ...(r.created ? { created: true as const } : {}), changes });
  }
  return { cards };
}

export const serializeEffects = (e: RunEffects): string => JSON.stringify(e);
export const effectsFit = (e: RunEffects): boolean => new TextEncoder().encode(serializeEffects(e)).length <= RUN_EFFECTS_MAX_BYTES;

/** Jour AAAA-MM-JJ à moins de `skew` jours de `reference` (garde contre une date de poste fabriquée). */
export function isNearDay(day: string, reference: string, skew: number): boolean {
  if (!isIsoDate(day) || !isIsoDate(reference)) return false;
  return day >= addDays(reference, -skew) && day <= addDays(reference, skew);
}
