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
 * Ce que l'essai ne joue pas : les phases et jalons, les modules, les références entre éléments, les conditions « objets liés »
 * (dites non essayées : elles échouent avec la raison du moteur, `linkedNotTried` le signale), les droits, les rappels, les crochets
 * de transition, les vues Planning et Calendrier. Voir « Limites » de la fiche.
 */
import type { FieldValues, Item } from '../contracts/entities';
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
import { transitionOptions } from '../domain/workflow';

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

export function newTrialProject(def: MethodDefinition): TrialProject {
  return { def, cards: [], counters: {}, columns: {}, placements: {}, next: 1 };
}

export type TrialFailure = { ok: false; message: string; issues?: Issue[]; reasons?: string[]; derogable?: boolean; linkedNotTried?: boolean };

/** Vrai si l'une des conditions (à tous les niveaux) porte sur les objets liés, que l'essai ne peut pas juger. */
function hasLinked(conditions: readonly Condition[] | undefined): boolean {
  return (conditions ?? []).some((c) => {
    if (c.op === 'linked') return true;
    if (c.op === 'all' || c.op === 'any') return hasLinked(c.conditions);
    if (c.op === 'not') return hasLinked([c.condition]);
    return false;
  });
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
  opts: { comment?: string | undefined; derogation?: { reason: string } | undefined } = {},
): TrialMoveResult {
  const refused = (message: string): TrialMoveResult => ({ ok: false, message, reasons: [message], derogable: false, linkedNotTried: false });
  const card = p.cards.find((c) => c.id === cardId);
  if (!card) return refused('Cette carte n’existe pas dans l’essai.');
  const type = findType(p.def, card.typeKey);
  const workflow = type ? findWorkflow(p.def, type.key) : undefined;
  if (!type || !workflow) return refused('Ce type d’élément n’a pas d’étapes : une carte se place dans une colonne.');
  const linkedNotTried = linkedOnTransition(workflow, type, card.state, to);
  const decision = decideTransition({ workflow, type, item: card, to, comment: opts.comment, derogation: opts.derogation });
  if (!decision.allowed) return { ok: false, message: decision.message, reasons: decision.reasons, derogable: decision.derogable, linkedNotTried };
  const moved: TrialCard = { ...card, state: to };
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
  if (!board || board.mode !== 'free') return { ok: false, message: 'On ne crée des colonnes que dans un tableau libre : ici, les colonnes sont les étapes de la méthode.' };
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
  if (!board || board.mode !== 'free') return { ok: false, message: 'Ce tableau suit les étapes de la méthode : une carte change de colonne en changeant d’étape.' };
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
}

export interface ScenarioItem {
  id: string;
  label: string;
  required: boolean;
  /** Où il se contrôle : `point` (point cité), `exit` (sortie de l'étape), `closure` (clôture), `reminder` (simple rappel, étape sans point). */
  where: { kind: 'point' | 'exit' | 'closure' | 'reminder'; label: string | null };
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
}

/** Vrai si l'essai par scénarios a de quoi montrer : des étapes, ou des questions que les règles lisent. */
export function scenarioMaterial(_def: MethodDefinition): boolean {
  return false;
}
/** Vrai si les scénarios s'ouvrent d'abord : la méthode a des règles, des documents, des réunions attendus ou des points d'étape. Sinon l'essai des cartes (comportement d'avant). */
export function scenarioFirst(_def: MethodDefinition): boolean {
  return false;
}
/** Questions de la fiche du projet qu'un scénario peut répondre (les champs calculés n'en sont pas). */
export function scenarioQuestions(_def: MethodDefinition): FieldDef[] {
  return [];
}
/** Réponses de départ : le premier choix d'une liste, « Non » d'une case, rien pour le reste. */
export function defaultAnswers(_def: MethodDefinition): FieldValues {
  return {};
}
export function newScenario(_def: MethodDefinition, id: string, label: string, _from?: TrialScenario): TrialScenario {
  return { id, label, answers: {} };
}
export function setScenarioAnswer(s: TrialScenario, _key: string, _value: unknown): TrialScenario {
  return s;
}
/** Étapes, points, documents, réunions, obligations et blocages d'un scénario : calcul pur, rien n'est écrit. */
export function evaluateScenario(_def: MethodDefinition, _answers: FieldValues): ScenarioOutcome {
  return { steps: [], contradictions: [], unevaluable: [] };
}
/** Écarts entre deux scénarios : seulement ce qui change. */
export function compareScenarios(_a: ScenarioOutcome, _b: ScenarioOutcome): ScenarioDiffLine[] {
  return [];
}
