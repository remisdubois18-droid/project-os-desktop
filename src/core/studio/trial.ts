/**
 * Essai d'une méthode avant publication (E1-METHODE-GUIDEE, essai à l'écran d'UC-12) : un projet d'essai jetable, **en mémoire**.
 * Fonctions pures : rien n'est écrit, aucun projet, aucun élément, aucun événement ; les cartes n'existent que dans la valeur
 * `TrialProject` que l'écran tient, et disparaissent avec elle. Les identifiants (`essai-1`…) sont locaux et ne sortent jamais
 * de la fenêtre.
 *
 * L'essai joue les **vraies règles** et n'en réécrit aucune : la création et le passage passent par `domain/item-decisions.ts`
 * (le service les appelle aussi), les colonnes libres par `validateColumnLabel`, `validateNewColumns` et `rankForColumnMove` de
 * `domain/board.ts`, les compteurs par `computeCockpit`. La parité avec le vrai moteur est prouvée par
 * `tests/integration/e-methode-essai-parite.test.ts`.
 *
 * **Essai par scénarios (SM-23, §21, E10)** : en plus des cartes, `evaluateScenario` montre, pour des réponses choisies à la fiche du
 * projet, les étapes, les points de validation, les documents et réunions attendus, les obligations (règles de la méthode comprises)
 * et ce qui bloquerait le passage ; `compareScenarios` donne les écarts entre deux scénarios. Les attendus viennent de
 * `domain/obligations.ts` (fonction unique, D-195), jamais recalculés ; rien n'est écrit.
 *
 * **Tranche l3-2 du mandat D-288 (L3.5-b, L3.5-c)** : chaque point dit le **rôle qui décide** (`deciderRole` de la méthode, ADR-R7 :
 * une indication, jamais une condition), lu tel quel ; `scenarioIndicators` dit, pour un projet neuf de la méthode, quels indicateurs
 * du portefeuille et quels encarts du tableau de bord sont calculables, ou « non applicables » avec la raison : c'est
 * `computeProjectRow` (`portfolio/indicators.ts`) qui en décide, appelé sur un projet sans élément — aucune règle recopiée ici.
 *
 * Ce que l'essai des cartes ne joue pas : les phases et jalons, les modules, les références entre éléments, les conditions « objets liés »
 * (dites non essayées : elles échouent avec la raison du moteur, `linkedNotTried` le signale), les rappels, les crochets
 * de transition, les vues Planning et Calendrier. Voir « Limites » de la fiche.
 */
import type { FieldValues, Item, TransitionOption } from '../contracts/entities';
import type { Issue } from '../contracts/errors';
import type { Condition, FieldDef, MethodDefinition, ObjectTypeDef, ViewDef, WorkflowDef } from '../contracts/method';
import {
  boardMode,
  compareFreeColumns,
  fixedBoardColumns,
  freeBoardColumns,
  PROVISIONAL_COLUMN_ID,
  rankForColumnMove,
  validateColumnLabel,
  validateNewColumns,
  type FreeColumn,
} from '../domain/board';
import { computeCockpit, type CockpitEntry, type TypeProgress } from '../domain/cockpit';
import { decideCreation, decideTransition } from '../domain/item-decisions';
import { findType, findWorkflow } from '../domain/method-model';
import { holidayDates } from '../domain/public-holidays';
import { dueKey } from '../domain/work-due';
import { createWorkCalendar, workdayFrom } from '../domain/workdays';
import { interpretMethod, type MethodModel, type PointModel } from '../domain/method-reader';
import { applyFormulas } from '../domain/expressions';
import { readsLinked } from '../domain/conditions';
import { initialFieldValues } from '../domain/fields';
import { deliverableObligations, effectivePoint, meetingObligations, resolveRules, type Checkpoint } from '../domain/obligations';
import { transitionOptions } from '../domain/workflow';
import { dashboardCardLabel, projectDefaultDashboard } from '../domain/dashboard';
import { phaseMilestoneLabel } from '../domain/phases';
import { computeProjectRow } from '../portfolio/indicators';
import type { DashboardCardDef } from '../contracts/method';
import type { Indicator, PortfolioProjectRow } from '../contracts/api/portfolio';

/* ------------------------------------------------------------------------------------------------------ Projet */

export interface TrialCard {
  /** Identifiant local (`essai-1`…). */
  id: string;
  typeKey: string;
  ref: string;
  title: string;
  state: string | null;
  fields: FieldValues;
}

export interface TrialProject {
  def: MethodDefinition;
  cards: TrialCard[];
  /** Prochain numéro de référence par préfixe. */
  counters: Record<string, number>;
  /** Colonnes créées, par clé de vue (tableaux libres seulement). */
  columns: Record<string, FreeColumn[]>;
  /** Colonne de chaque carte, par clé de vue puis identifiant de carte (tableaux libres seulement). */
  placements: Record<string, Record<string, string>>;
  /** Prochain numéro des identifiants locaux (cartes et colonnes). */
  next: number;
}

/** L'essai n'a pas d'espace de travail : une échéance y attend un jour du lundi au vendredi, hors jours fériés (D-1424). */
const USUAL_DAYS = createWorkCalendar({ weekdays: [1, 2, 3, 4, 5], holidays: holidayDates });

export function newTrialProject(def: MethodDefinition): TrialProject {
  return { def, cards: [], counters: {}, columns: {}, placements: {}, next: 1 };
}

export type TrialFailure = { ok: false; message: string; issues?: Issue[]; reasons?: string[]; derogable?: boolean; linkedNotTried?: boolean };

/** Vrai si l'une des conditions (à tous les niveaux) porte sur les objets liés, que l'essai ne peut pas juger. */
function hasLinked(conditions: readonly Condition[] | undefined): boolean {
  return (conditions ?? []).some(readsLinked);
}

function linkedOnTransition(workflow: WorkflowDef, type: ObjectTypeDef, from: string | null, to: string): boolean {
  return (workflow.transitions ?? []).some(
    (t) => t.to === to && (t.from === '*' || (from !== null && t.from.includes(from))) && (!t.typeKeys || t.typeKeys.includes(type.key)) && hasLinked(t.conditions),
  );
}

/* ---------------------------------------------------------------------------------------------------- Création */

/**
 * Ajoute une carte : mêmes contrôles qu'une création (champ calculé refusé, valeurs, titre, obligatoires, contrôles du type),
 * mêmes problèmes dans le même ordre. Une création refusée ne consomme pas de référence. Les références à d'autres éléments et
 * les phases ne sont pas jouées.
 */
export function addTrialCard(p: TrialProject, input: { typeKey: string; title: string; fields?: Record<string, unknown> | undefined }): { ok: true; project: TrialProject; card: TrialCard } | TrialFailure {
  const type = findType(p.def, input.typeKey);
  if (!type) return { ok: false, message: `Le type « ${input.typeKey} » n’existe pas dans la méthode.` };
  const decision = decideCreation({ type, workflow: findWorkflow(p.def, type.key), title: input.title, fields: input.fields, references: () => [], phaseIssues: [] });
  if (decision.issues.length > 0) return { ok: false, message: 'Certaines valeurs sont invalides.', issues: decision.issues };
  const seq = p.counters[type.refPrefix] ?? 1;
  const card: TrialCard = { id: `essai-${p.next}`, typeKey: type.key, ref: `${type.refPrefix}-${seq}`, title: decision.title, state: decision.state, fields: decision.values };
  return { ok: true, card, project: { ...p, cards: [...p.cards, card], counters: { ...p.counters, [type.refPrefix]: seq + 1 }, next: p.next + 1 } };
}

/* ----------------------------------------------------------------------------------------------------- Passage */

export interface TrialOption {
  to: string;
  label: string;
  allowed: boolean;
  commentRequired: boolean;
  reasons: string[];
  derogable: boolean;
  /** Champs demandés au passage (D-596). */
  ask?: TransitionOption['ask'];
  /** Une condition « objets liés » de ce passage n'est pas jugée par l'essai. */
  linkedNotTried: boolean;
}

/** Passages proposés pour une carte (sans résolveur d'objets liés : ces conditions échouent avec la raison du moteur). */
export function trialOptions(p: TrialProject, cardId: string): TrialOption[] {
  const card = p.cards.find((c) => c.id === cardId);
  const type = card ? findType(p.def, card.typeKey) : undefined;
  const workflow = type ? findWorkflow(p.def, type.key) : undefined;
  if (!card || !type || !workflow) return [];
  return transitionOptions(workflow, card, type.fields, type.key).map((o) => ({ ...o, linkedNotTried: linkedOnTransition(workflow, type, card.state, o.to) }));
}

/** Jour des mises à jour automatiques quand l'écran n'en donne pas. */
const TRIAL_TODAY = '2026-01-01';

export type TrialMoveResult =
  | { ok: true; project: TrialProject; card: TrialCard; comment: string | null; derogation: { reason: string; unmetConditions: string[] } | null; linkedNotTried: boolean }
  | { ok: false; message: string; reasons: string[]; derogable: boolean; linkedNotTried: boolean };

/**
 * Fait passer une carte à l'étape `to` : mêmes décisions qu'un passage (permis, bloqué avec les raisons du moteur partagé,
 * commentaire obligatoire, exception justifiée, contrôles du type sur l'état d'arrivée).
 */
export function moveTrialCard(
  p: TrialProject,
  cardId: string,
  to: string,
  /** `today` et `me` : pour les mises à jour automatiques (D-596) ; l'écran donne le jour et le nom de la personne. */
  opts: { comment?: string | undefined; derogation?: { reason: string } | undefined; fields?: Record<string, unknown> | undefined; today?: string; me?: string } = {},
): TrialMoveResult {
  const refused = (message: string): TrialMoveResult => ({ ok: false, message, reasons: [message], derogable: false, linkedNotTried: false });
  const card = p.cards.find((c) => c.id === cardId);
  if (!card) return refused('Cette carte n’existe pas dans l’essai.');
  const type = findType(p.def, card.typeKey);
  const workflow = type ? findWorkflow(p.def, type.key) : undefined;
  if (!type || !workflow) return refused('Ce type d’élément n’a pas de statuts : une carte se place dans une colonne.');
  const linkedNotTried = linkedOnTransition(workflow, type, card.state, to);
  const decision = decideTransition({ workflow, type, item: card, to, comment: opts.comment, derogation: opts.derogation, fields: opts.fields, today: opts.today ?? TRIAL_TODAY, me: opts.me ?? 'Vous', due: { key: dueKey(p.def, type.key), on: (day) => workdayFrom(USUAL_DAYS, day) } });
  if (!decision.allowed) return { ok: false, message: decision.message, reasons: decision.reasons, derogable: decision.derogable, linkedNotTried };
  const moved: TrialCard = { ...card, state: to, fields: decision.values ?? card.fields };
  return {
    ok: true,
    card: moved,
    comment: decision.comment,
    derogation: decision.derogation,
    linkedNotTried,
    project: { ...p, cards: p.cards.map((c) => (c.id === cardId ? moved : c)) },
  };
}

/* ---------------------------------------------------------------------------------------------------- Tableaux */

export interface TrialBoard {
  /** Clé d'une vue Kanban de la méthode, ou `type:<clé>` quand elle n'en a pas. */
  key: string;
  label: string;
  typeKeys: string[];
  mode: 'fixed' | 'free' | 'mixed';
  workflow: WorkflowDef | null;
}

/** Tableaux à montrer : les vues Kanban de la méthode ; sans vue Kanban, un tableau par type qui a des étapes. */
export function trialBoards(def: MethodDefinition): TrialBoard[] {
  const kanbans = def.views.filter((v: ViewDef) => v.kind === 'kanban');
  if (kanbans.length > 0) {
    return kanbans.map((v) => {
      const info = boardMode(def, v);
      return { key: v.key, label: v.label, typeKeys: [...v.typeKeys], mode: info.mode, workflow: info.workflow };
    });
  }
  return def.objectTypes
    .map((t) => ({ type: t, workflow: findWorkflow(def, t.key) }))
    .filter((x): x is { type: ObjectTypeDef; workflow: WorkflowDef } => x.workflow !== undefined)
    .map(({ type, workflow }) => ({ key: `type:${type.key}`, label: type.pluralLabel, typeKeys: [type.key], mode: 'fixed' as const, workflow }));
}

export interface TrialBoardColumn {
  /** Clé de l'étape (tableau à étapes), identifiant local de la colonne (tableau libre) ou `''` (colonne provisoire). */
  id: string;
  label: string;
  provisional: boolean;
  cardIds: string[];
}

/** Colonnes d'un tableau et cartes de chacune : étapes de la méthode, ou colonnes libres (provisoire « Cartes » sans colonne). */
export function trialColumns(p: TrialProject, board: TrialBoard): TrialBoardColumn[] {
  const cards = p.cards.filter((c) => board.typeKeys.includes(c.typeKey));
  if (board.mode === 'fixed' && board.workflow) {
    return fixedBoardColumns(board.workflow, []).shown.map((c) => ({
      id: c.key,
      label: c.label,
      provisional: false,
      cardIds: cards.filter((card) => card.state !== null && c.stateKeys.includes(card.state)).map((card) => card.id),
    }));
  }
  if (board.mode === 'free') {
    const placed = Object.entries(p.placements[board.key] ?? {}).map(([itemId, columnId]) => ({ itemId, columnId }));
    return freeBoardColumns(p.columns[board.key] ?? [], cards, placed).columns.map((c) => ({ id: c.id, label: c.label, provisional: c.provisional === true, cardIds: c.cardIds }));
  }
  return [];
}

/** Ajoute des colonnes à un tableau libre (nom, nombre : règles de `board.ts`) ; tout ou rien. */
export function addTrialColumns(p: TrialProject, boardKey: string, labels: readonly string[]): { ok: true; project: TrialProject } | TrialFailure {
  const board = trialBoards(p.def).find((b) => b.key === boardKey);
  if (!board || board.mode !== 'free') return { ok: false, message: 'On ne crée des colonnes que dans un tableau libre : ici, les colonnes sont les statuts de la méthode.' };
  const names: string[] = [];
  for (const label of labels) {
    const check = validateColumnLabel(label);
    if (!check.ok) return { ok: false, message: check.message };
    names.push(check.label);
  }
  const existing = p.columns[boardKey] ?? [];
  const count = validateNewColumns(existing.length, names.length);
  if (count) return { ok: false, message: count };
  const ranks = [...existing].sort(compareFreeColumns).map((c) => c.rank);
  const added: FreeColumn[] = [];
  let next = p.next;
  for (const label of names) {
    const where = rankForColumnMove(ranks, ranks.length);
    if (!where.ok) return { ok: false, message: where.message };
    ranks.push(where.rank);
    added.push({ id: `colonne-${next++}`, label, rank: where.rank });
  }
  return { ok: true, project: { ...p, next, columns: { ...p.columns, [boardKey]: [...existing, ...added] } } };
}

/** Place une carte dans une colonne d'un tableau libre : aucune étape ne change. */
export function placeTrialCard(p: TrialProject, boardKey: string, cardId: string, columnId: string): { ok: true; project: TrialProject } | TrialFailure {
  const board = trialBoards(p.def).find((b) => b.key === boardKey);
  if (!board || board.mode !== 'free') return { ok: false, message: 'Ce tableau suit les statuts de la méthode : une carte change de colonne en changeant de statut.' };
  const card = p.cards.find((c) => c.id === cardId);
  if (!card || !board.typeKeys.includes(card.typeKey)) return { ok: false, message: 'Cette carte n’est pas dans ce tableau.' };
  if (columnId === PROVISIONAL_COLUMN_ID || !(p.columns[boardKey] ?? []).some((c) => c.id === columnId)) return { ok: false, message: 'Cette colonne n’existe pas dans l’essai.' };
  return { ok: true, project: { ...p, placements: { ...p.placements, [boardKey]: { ...(p.placements[boardKey] ?? {}), [cardId]: columnId } } } };
}

/* ---------------------------------------------------------------------------------------------------- Compteurs */

export interface TrialSummary {
  /** Avancement par sorte d'élément **à étapes** (terminées, abandonnées, ouvertes) : `progress` de `computeCockpit`. */
  progress: TypeProgress[];
  /** Cartes ouvertes dont l'échéance est passée, sorte d'élément à étapes seulement : `overdue` de `computeCockpit`. */
  overdue: CockpitEntry[];
  /** Cartes dans une étape marquée « bloquée » : `blocked` de `computeCockpit`. */
  blocked: CockpitEntry[];
  /** Nombre de cartes de chaque colonne de chaque tableau. */
  columns: { boardKey: string; label: string; columns: { id: string; label: string; count: number }[] }[];
  /** Vrai si tous les tableaux sont libres : seul le nombre de cartes par colonne est montré. */
  free: boolean;
}

const asItem = (c: TrialCard): Item => ({
  id: c.id,
  projectId: 'essai',
  typeKey: c.typeKey,
  ref: c.ref,
  title: c.title,
  state: c.state,
  fields: c.fields,
  phase: null,
  origin: { kind: 'manual' },
  createdAt: '1970-01-01T00:00:00.000Z',
  createdBy: 'essai',
  updatedAt: '1970-01-01T00:00:00.000Z',
  updatedBy: 'essai',
  rev: 1,
  deletedAt: null,
});

/**
 * Compteurs de l'essai, chacun d'une source nommée : `progress`, `overdue` et `blocked` de `computeCockpit` pour les genres à
 * étapes, et le nombre de cartes de chaque colonne. Une carte sans étapes (tableau libre) n'est jamais comptée terminée ni en retard.
 */
export function trialSummary(p: TrialProject, today: string): TrialSummary {
  const cockpit = computeCockpit(p.def, p.cards.map(asItem), today);
  const withFlow = new Set(p.def.objectTypes.filter((t) => t.workflow).map((t) => t.key));
  const cardType = new Map(p.cards.map((c) => [c.ref, c.typeKey]));
  const keep = (e: CockpitEntry) => withFlow.has(cardType.get(e.ref) ?? '');
  const boards = trialBoards(p.def);
  return {
    progress: cockpit.progress,
    overdue: cockpit.overdue.filter(keep),
    blocked: cockpit.blocked.filter(keep),
    columns: boards.map((b) => ({ boardKey: b.key, label: b.label, columns: trialColumns(p, b).map((c) => ({ id: c.id, label: c.label, count: c.cardIds.length })) })),
    free: boards.length > 0 && boards.every((b) => b.mode === 'free'),
  };
}

/* ------------------------------------------------------------------------------------------------- Scénarios (SM-23) */

/** Un scénario : un nom court et des réponses à la fiche du projet (clés des questions de la méthode). Rien d'autre, rien n'est écrit. */
export interface TrialScenario {
  id: string;
  label: string;
  answers: FieldValues;
  /** Titre du projet d'essai (proposition réversible) : vide au départ ; une règle de la méthode peut le lire, comme dans le moteur. */
  title: string;
}

/** Présence d'un point, d'un document ou d'une réunion dans un scénario. */
export type ScenarioPresence = 'required' | 'optional' | 'absent';

export interface ScenarioPoint {
  /** Clé stable : identifiant du point, ou `exit:<étape>` / `closure` pour une sortie ou une clôture sans identifiant. */
  key: string;
  label: string;
  kind: 'exit' | 'point' | 'closure';
  presence: Exclude<ScenarioPresence, 'optional'> | 'info';
  /** Une règle de la méthode l'ajoute alors que la méthode ne le demande pas d'office. */
  addedByRule: boolean;
  /** Rôle qui décide (tranche l3-2, L3.5-b) : `deciderRole` de la méthode ; `null` si la méthode n'en précise aucun. */
  decider: ScenarioDecider | null;
}

/**
 * Rôle qui décide d'un point (ADR-R7 : une indication, jamais une condition). `label` : libellé du rôle de projet de la méthode,
 * `null` si le rôle cité n'est plus dans la liste des rôles (l'écran le dit sans montrer la clé).
 */
export interface ScenarioDecider {
  roleKey: string;
  label: string | null;
}

export interface ScenarioItem {
  id: string;
  label: string;
  required: boolean;
  /** Où il se contrôle : `point` (point cité), `exit` (sortie de l'étape), `closure` (clôture), `reminder` (simple rappel, étape sans point). */
  where: { kind: 'point' | 'exit' | 'closure' | 'reminder' | 'uncontrolled'; label: string | null };
  /** Noms des règles de la méthode qui le rendent obligatoire / facultatif (ceux que donne `obligations.ts`). */
  requiredBy: string[];
  optionalBy: string[];
}

export interface ScenarioStep {
  /** Clé de l'étape ; `null` : la clôture du projet. */
  key: string | null;
  label: string;
  points: ScenarioPoint[];
  documents: ScenarioItem[];
  meetings: ScenarioItem[];
  /** Ce qui empêcherait de passer l'étape (rien n'est fourni, tenu ni décidé dans un essai). Vide : rien ne l'arrête. */
  blockers: string[];
}

export interface ScenarioOutcome {
  steps: ScenarioStep[];
  /** Textes de `obligations.ts` : « obligatoire » l'emporte. */
  contradictions: string[];
  /** Règles de la méthode qui ne peuvent pas se juger : elles n'ont aucun effet. */
  unevaluable: { label: string; reason: string }[];
}

export interface ScenarioDiffLine {
  kind: 'point' | 'document' | 'meeting';
  key: string;
  label: string;
  /** Étape où il se trouve (libellé). */
  stepLabel: string;
  /** Présence dans chacun des deux scénarios comparés. */
  a: ScenarioPresence;
  b: ScenarioPresence;
  /** Règles de la méthode qui expliquent l'écart, dans le scénario où il est plus exigeant. */
  because: string[];
  /** Point seulement (tranche l3-2) : rôle qui décide, lu dans la méthode ; absent pour un document ou une réunion. */
  decider?: ScenarioDecider | null;
}

/** Modèle interprété d'une définition, `null` si elle est trop mal formée pour être lue (l'écran le dit, l'essai ne plante pas). */
function modelOf(def: MethodDefinition): MethodModel | null {
  try {
    return interpretMethod(def);
  } catch {
    return null;
  }
}

/** Vrai si l'essai par scénarios a de quoi montrer : des étapes, des documents ou des réunions attendus. */
export function scenarioMaterial(def: MethodDefinition): boolean {
  const m = modelOf(def);
  return m !== null && (m.phases.length > 0 || m.deliverables.length > 0 || m.expectedMeetings.length > 0);
}

/** Vrai si les scénarios s'ouvrent d'abord : règles, documents, réunions attendus ou points d'étape. Sinon l'essai des cartes (comportement d'avant). */
export function scenarioFirst(def: MethodDefinition): boolean {
  const m = modelOf(def);
  return m !== null && (m.conditionalRules.length > 0 || m.deliverables.length > 0 || m.expectedMeetings.length > 0 || m.phases.some((p) => p.points.length > 0));
}

/** Questions de la fiche du projet qu'un scénario peut répondre (les champs calculés n'en sont pas). */
export function scenarioQuestions(def: MethodDefinition): FieldDef[] {
  return def.projectFields.filter((f) => !f.formula);
}

/**
 * Réponses de départ : ce que reçoit un vrai projet à sa création (`initialFieldValues`, comme `projects.create`) : la valeur par
 * défaut de la méthode quand elle en a une, sinon « non renseigné » (une case jamais cochée n'est pas « Non »).
 */
export function defaultAnswers(def: MethodDefinition): FieldValues {
  const { values } = initialFieldValues(def.projectFields, {});
  const out: FieldValues = {};
  for (const q of scenarioQuestions(def)) if (q.key in values) out[q.key] = values[q.key]!;
  return out;
}

export function newScenario(def: MethodDefinition, id: string, label: string, from?: TrialScenario): TrialScenario {
  return { id, label, answers: from ? { ...from.answers } : defaultAnswers(def), title: from?.title ?? '' };
}

const isCleared = (v: unknown): boolean => v === undefined || v === null || v === '' || (Array.isArray(v) && v.length === 0);

/** Un scénario neuf avec une réponse changée ; le scénario d'origine n'est pas touché. Une réponse effacée retire la clé, comme le moteur. */
export function setScenarioAnswer(s: TrialScenario, key: string, value: unknown): TrialScenario {
  const answers: FieldValues = { ...s.answers };
  if (isCleared(value)) delete answers[key];
  else answers[key] = value as FieldValues[string];
  return { ...s, answers };
}

/** Un scénario neuf avec un autre titre de projet. */
export function setScenarioTitle(s: TrialScenario, title: string): TrialScenario {
  return { ...s, title };
}

const exitFallback = (stepLabel: string) => `Sortie de l’étape ${stepLabel}`;

/**
 * Étapes, points, documents, réunions, obligations et blocages d'un scénario. Calcul **pur** : les attendus sont ceux de
 * `obligations.ts` (`resolveRules`, `deliverableStatuses`, `meetingStatuses`), jamais recalculés ici ; un projet sans élément, sans
 * décision et sans date, à sa première étape. Les points ajoutés ou retirés par les règles de la méthode se lisent comme le fait le
 * moteur (`PhaseService.stepPoints`).
 */
export function evaluateScenario(def: MethodDefinition, answers: FieldValues, title = ''): ScenarioOutcome {
  const model = modelOf(def);
  if (!model) return { steps: [], contradictions: [], unevaluable: [] };
  // Comme le moteur : les champs à formule sont calculés (sur les réponses et le titre) avant que les règles de la méthode se jugent.
  const fields = applyFormulas(def.projectFields, answers, title);
  const rules = resolveRules(model, { fieldDefs: def.projectFields, fields, decisions: [], currentPhaseKey: model.phases[0]?.key ?? null, title });
  const documents = deliverableObligations(model, rules);
  const meetings = meetingObligations(model, rules);

  const steps: ScenarioStep[] = model.phases.map((ph) => ({ key: ph.key, label: ph.phase.label, points: [], documents: [], meetings: [], blockers: [] }));
  let closure: ScenarioStep | null = model.closure ? { key: null, label: CLOSURE_LABEL, points: [], documents: [], meetings: [], blockers: [] } : null;
  const closureStep = (): ScenarioStep => (closure ??= { key: null, label: CLOSURE_LABEL, points: [], documents: [], meetings: [], blockers: [] });
  const stepOf = (phaseKey: string | null): ScenarioStep => (phaseKey === null ? closureStep() : (steps.find((s) => s.key === phaseKey) ?? closureStep()));

  // Libellé de chaque point de contrôle, appliqué ou non (pour dire « où » un document est contrôlé).
  const pointLabel = (p: PointModel, stepLabel: string): string => p.label ?? (p.kind === 'closure' ? CLOSURE_LABEL : exitFallback(stepLabel));
  const labelOfCheckpoint = (c: Checkpoint): string | null => {
    if (c.kind === 'closure') return model.closure ? pointLabel(model.closure, CLOSURE_LABEL) : CLOSURE_LABEL;
    if (c.kind === 'reminder') return null;
    const ph = model.phases.find((p) => p.key === c.phaseKey);
    if (!ph) return null;
    const p = c.kind === 'exit' ? ph.exit : ph.points.find((x) => x.id === c.pointId);
    return p ? pointLabel(p, ph.phase.label) : null;
  };

  const deciderOf = (p: PointModel): ScenarioDecider | null =>
    p.deciderRole === null ? null : { roleKey: p.deciderRole, label: def.projectRoles?.find((r) => r.key === p.deciderRole)?.label ?? null };

  // Points de validation qui s'appliquent ici et arrêtent le passage (niveau obligatoire) : seuls eux contrôlent leurs documents et réunions.
  const controlling = new Set<string>();
  const addPoint = (step: ScenarioStep, p: PointModel, fallbackStepLabel: string): void => {
    const applies = effectivePoint(p, rules).appliesByDefault;
    if (!applies) return;
    const label = pointLabel(p, fallbackStepLabel);
    step.points.push({
      key: p.id ?? (p.kind === 'closure' ? 'closure' : `exit:${p.phaseKey}`),
      label,
      kind: p.kind,
      presence: p.level === 'required' ? 'required' : 'info',
      addedByRule: p.id !== null && !p.appliesByDefault,
      decider: deciderOf(p),
    });
    if (p.level === 'required') {
      step.blockers.push(`Valider « ${label} ».`);
      if (p.id !== null) controlling.add(`${p.phaseKey}:${p.id}`);
    }
  };
  model.phases.forEach((ph, i) => {
    const step = steps[i]!;
    if (ph.exit) addPoint(step, ph.exit, ph.phase.label);
    for (const p of ph.points) addPoint(step, p, ph.phase.label);
  });
  if (model.closure) addPoint(closureStep(), model.closure, CLOSURE_LABEL);

  // Comme le moteur : un élément rattaché à un point qui ne s'applique pas dans ce scénario, ou qui n'est que « pour information », n'est pas contrôlé.
  const uncontrolled = (c: Checkpoint): boolean => c.kind === 'point' && !controlling.has(`${c.phaseKey}:${c.pointId}`);
  const item = (id: string, label: string, required: boolean, c: Checkpoint, rule: { requiredBy: { label: string }[]; optionalBy: { label: string }[] } | undefined): ScenarioItem => ({
    id,
    label,
    required,
    where: uncontrolled(c) ? { kind: 'uncontrolled', label: labelOfCheckpoint(c) } : { kind: c.kind, label: labelOfCheckpoint(c) },
    requiredBy: rule?.requiredBy.map((r) => r.label) ?? [],
    optionalBy: rule?.optionalBy.map((r) => r.label) ?? [],
  });
  // Un rappel ne bloque jamais ; un point, une sortie ou la clôture, si.
  for (const o of documents) {
    const step = stepOf(o.checkpoint.phaseKey);
    step.documents.push(item(o.deliverable.id, o.deliverable.label, o.required, o.checkpoint, o.rule));
    if (o.required && o.checkpoint.kind !== 'reminder' && !uncontrolled(o.checkpoint)) step.blockers.push(`Fournir le document « ${o.deliverable.label} ».`);
  }
  for (const o of meetings) {
    const step = stepOf(o.checkpoint.phaseKey);
    step.meetings.push(item(o.meeting.id, o.meeting.label, o.required, o.checkpoint, o.rule));
    if (o.required && o.checkpoint.kind !== 'reminder' && !uncontrolled(o.checkpoint)) step.blockers.push(`Tenir la réunion « ${o.meeting.label} ».`);
  }

  return {
    steps: closure ? [...steps, closure] : steps,
    contradictions: rules.contradictions.map((c) => c.text),
    unevaluable: rules.unevaluable.map((u) => ({ label: u.label, reason: u.reason })),
  };
}

const CLOSURE_LABEL = 'Clôture du projet';

interface Seen {
  kind: ScenarioDiffLine['kind'];
  key: string;
  label: string;
  stepLabel: string;
  presence: ScenarioPresence;
  because: string[];
  decider?: ScenarioDecider | null;
}
function seenIn(o: ScenarioOutcome): Map<string, Seen> {
  const out = new Map<string, Seen>();
  for (const step of o.steps) {
    for (const p of step.points) out.set(`point:${p.key}`, { kind: 'point', key: p.key, label: p.label, stepLabel: step.label, presence: p.presence === 'required' ? 'required' : 'optional', because: [], decider: p.decider });
    for (const d of step.documents) out.set(`document:${d.id}`, { kind: 'document', key: d.id, label: d.label, stepLabel: step.label, presence: d.required ? 'required' : 'optional', because: d.required ? d.requiredBy : d.optionalBy });
    for (const m of step.meetings) out.set(`meeting:${m.id}`, { kind: 'meeting', key: m.id, label: m.label, stepLabel: step.label, presence: m.required ? 'required' : 'optional', because: m.required ? m.requiredBy : m.optionalBy });
  }
  return out;
}

/** Écarts entre deux scénarios : seulement ce qui change (présence, ou « obligatoire » contre « facultatif »), dans l'ordre des étapes. */
export function compareScenarios(a: ScenarioOutcome, b: ScenarioOutcome): ScenarioDiffLine[] {
  const left = seenIn(a);
  const right = seenIn(b);
  const out: ScenarioDiffLine[] = [];
  for (const key of new Set([...left.keys(), ...right.keys()])) {
    const x = left.get(key);
    const y = right.get(key);
    const pa: ScenarioPresence = x?.presence ?? 'absent';
    const pb: ScenarioPresence = y?.presence ?? 'absent';
    if (pa === pb) continue;
    const ref = (x ?? y)!;
    // Les règles de la méthode qui expliquent l'écart sont celles du scénario où l'élément est le plus exigeant.
    const demanding = pa === 'required' || (pb !== 'required' && pa !== 'absent') ? x! : y!;
    out.push({ kind: ref.kind, key: ref.key, label: ref.label, stepLabel: ref.stepLabel, a: pa, b: pb, because: demanding.because, ...(ref.kind === 'point' ? { decider: ref.decider ?? null } : {}) });
  }
  return out;
}

/* ------------------------------------------------------------------ Indicateurs calculables (tranche l3-2, L3.5-c) */

/** Indicateurs du portefeuille (UC-21) montrés par l'essai, dans l'ordre de la ligne d'un projet. */
export const SCENARIO_INDICATOR_KEYS = ['phase', 'nextMilestone', 'progress', 'overdue', 'blocked', 'pendingDecisions', 'risks', 'budget'] as const;
export type ScenarioIndicatorKey = (typeof SCENARIO_INDICATOR_KEYS)[number];

export interface ScenarioIndicator {
  key: ScenarioIndicatorKey;
  calculable: boolean;
  /** Raison donnée par le portefeuille quand l'indicateur est « non applicable » (jamais 0) ; `null` s'il est calculable. */
  reason: string | null;
}

export interface ScenarioDashboardCard {
  /** Libellé de l'encart (`dashboardCardLabel`). */
  label: string;
  /** Indicateur du portefeuille calculé par la même règle que cet encart ; `null` : encart sans pendant (calculé sur les données du projet). */
  indicator: ScenarioIndicatorKey | null;
  calculable: boolean;
  reason: string | null;
}

export interface ScenarioIndicators {
  indicators: ScenarioIndicator[];
  /** Encarts du tableau de bord d'un projet neuf : ceux que compose la méthode, sinon la composition par défaut. */
  dashboard: ScenarioDashboardCard[];
  /** Vrai si la méthode compose son tableau de bord. */
  composedByMethod: boolean;
}

/**
 * Pendant d'un encart dans les indicateurs du portefeuille : l'encart et l'indicateur lisent la même règle (`indicators.ts` reprend
 * celles du tableau de bord, `computeCockpit`). Correspondance d'affichage seulement : aucune règle n'est jugée ici.
 */
const CARD_INDICATOR: Record<string, ScenarioIndicatorKey> = {
  'builtin:avancement': 'progress',
  'builtin:retards': 'overdue',
  // Même règle que « En retard » (`openDue`) : au moins un type avec une échéance.
  'builtin:a-venir': 'overdue',
  'builtin:blocages': 'blocked',
  'builtin:decisions': 'pendingDecisions',
  'builtin:prochain-jalon': 'nextMilestone',
  'module:risks': 'risks',
  'module:finance': 'budget',
};

/** Date sans effet : un projet d'essai n'a aucun élément, ce qui est calculable ne dépend pas du jour. */
const NO_DAY = '1970-01-01';

/**
 * Indicateurs calculables pour un projet **neuf** de cette méthode, avec ces réponses : `computeProjectRow` (portefeuille) décide de
 * chaque « calculable » ou « non applicable » et donne la raison ; les encarts du tableau de bord sont ceux de la méthode ou la
 * composition par défaut d'un projet sans données (`projectDefaultDashboard`). Calcul pur : aucun projet n'est créé, rien n'est écrit.
 */
export function scenarioIndicators(def: MethodDefinition, answers: FieldValues, title = ''): ScenarioIndicators {
  const first = def.phases[0] ?? null;
  const project = {
    id: 'essai',
    code: null,
    name: title,
    description: '',
    methodKey: def.key,
    methodVersion: def.version,
    status: 'active' as const,
    fields: applyFormulas(def.projectFields, answers, title),
    currentPhase: first?.key ?? null,
    createdAt: `${NO_DAY}T00:00:00.000Z`,
    createdBy: 'essai',
    updatedAt: `${NO_DAY}T00:00:00.000Z`,
    updatedBy: 'essai',
    rev: 1,
  };
  // Vue des phases d'un projet neuf : première étape en cours, aucune date prévue (même forme que le service du portefeuille).
  const phases = first
    ? { phases: def.phases.map((p) => ({ key: p.key, label: p.label, plannedEnd: null })), current: first.key, milestoneLabel: phaseMilestoneLabel(first.label, first.exit?.label) }
    : null;
  const row: PortfolioProjectRow = computeProjectRow({ project, methodName: def.name, def, items: [], phases, lastEvent: null, dependencyConflicts: 0 }, NO_DAY);
  const judge = (ind: Indicator<unknown>): { calculable: boolean; reason: string | null } => (ind.applicable ? { calculable: true, reason: null } : { calculable: false, reason: ind.reason });
  const indicators = SCENARIO_INDICATOR_KEYS.map((key) => ({ key, ...judge(row[key] as Indicator<unknown>) }));
  const cards: DashboardCardDef[] = def.dashboard?.cards ?? projectDefaultDashboard(def, {});
  const dashboard = cards.map((card): ScenarioDashboardCard => {
    const indicator = card.kind === 'view' || card.kind === 'chart' ? null : (CARD_INDICATOR[`${card.kind}:${card.key}`] ?? null);
    const judged = indicator ? indicators.find((i) => i.key === indicator)! : { calculable: true, reason: null };
    return { label: dashboardCardLabel(def, card), indicator, calculable: judged.calculable, reason: judged.reason };
  });
  return { indicators, dashboard, composedByMethod: def.dashboard !== undefined };
}
