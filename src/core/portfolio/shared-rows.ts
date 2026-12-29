/**
 * Ce que les administrateurs d'une équipe s'échangent du portefeuille (D-543) — logique pure : référence d'une ligne, forme des contenus détaillés
 * que les écrans relisent sans se défier d'eux, et retrait d'un projet effacé pour de bon.
 */
import type { ArbitrationInputs } from '../contracts/api/portfolio-demand';
import { outcomeOf, SELECTION_REASON_LABELS } from './selection';

export type PortfolioValue = string | number | null;
export type PortfolioRow = Readonly<Record<string, PortfolioValue>>;

export const requestRef = (seq: number): string => `DEM-${String(seq).padStart(3, '0')}`;
export const arbitrationRef = (seq: number): string => `ARB-${String(seq).padStart(3, '0')}`;

/* ------------------------------------------------------------------ Formes relues */

type Test = (v: unknown) => boolean;
const isObject = (v: unknown): v is Record<string, unknown> => v !== null && typeof v === 'object' && !Array.isArray(v);
const text: Test = (v) => typeof v === 'string';
const number: Test = (v) => typeof v === 'number' && Number.isFinite(v);
const flag: Test = (v) => typeof v === 'boolean';
const orNull = (t: Test): Test => (v) => v === null || t(v);
const optional = (t: Test): Test => (v) => v === undefined || v === null || t(v);
const among = (...all: readonly string[]): Test => (v) => typeof v === 'string' && all.includes(v);
const list = (t: Test): Test => (v) => Array.isArray(v) && v.every(t);
const shape = (fields: Readonly<Record<string, Test>>): Test => (v) => isObject(v) && Object.entries(fields).every(([k, t]) => t(v[k]));
const numbers: Test = (v) => isObject(v) && Object.values(v).every(number);

const KIND = among('project', 'request');
const MODE = among('auto', 'in', 'out');

/** Choix gardés d'un essai (`portfolio_selections.entries`). */
export const isSelectionEntries = list(shape({ kind: KIND, id: text, mode: MODE, cost: orNull(number), loadDays: orNull(number) }));

const isFrozenSelection = shape({
  name: text,
  budget: orNull(number),
  currency: text,
  loadDays: orNull(number),
  outcome: shape({
    rows: list(
      shape({ kind: KIND, id: text, name: text, kept: flag, reason: among(...Object.keys(SELECTION_REASON_LABELS)), score: orNull(number), cost: orNull(number), foreign: orNull(shape({ cost: number, currency: text })), loadDays: orNull(number) }),
    ),
    kept: number,
    cost: number,
    loadDays: number,
    keptWithoutCost: number,
    keptWithoutLoad: number,
    score: number,
    scoreAll: number,
    overBudget: flag,
    overLoad: flag,
    exact: flag,
  }),
});

/** Données d'entrée figées d'un arbitrage (`portfolio_arbitrations.inputs`). */
export const isArbitrationInputs = shape({
  at: text,
  criteria: list(shape({ id: text, name: text, weight: number })),
  priorities: list(shape({ projectId: text, name: text, program: orNull(text), direction: orNull(text), score: orNull(number), rank: orNull(number), scores: numbers })),
  workload: optional(
    shape({
      period: among('week', 'month'),
      result: shape({ resource: text, unit: text, alerts: number, options: list(shape({ alerts: number, applied: list(shape({ text })) })) }),
    }),
  ),
  selection: optional(isFrozenSelection),
});

const parse = (value: unknown): unknown => {
  try {
    return typeof value === 'string' ? (JSON.parse(value) as unknown) : undefined;
  } catch {
    return undefined;
  }
};

/** Vrai : les écrans du portefeuille savent lire cette ligne. */
export function isReadablePortfolioRow(table: string, row: PortfolioRow): boolean {
  switch (table) {
    case 'portfolio_requests':
      return row.ref === requestRef(Number(row.seq));
    case 'portfolio_arbitrations':
      return row.ref === arbitrationRef(Number(row.seq)) && isArbitrationInputs(parse(row.inputs));
    case 'portfolio_selections':
      return isSelectionEntries(parse(row.entries));
    default:
      return true;
  }
}

/* ------------------------------------------------------------------ Projet effacé pour de bon */

/** Lignes « ce projet en fait partie », de clé (parent, projet) : elles partent avec le projet. */
const PROJECT_PARTS: ReadonlySet<string> = new Set(['portfolio_arbitration_projects', 'portfolio_goal_projects', 'portfolio_freeze_projects']);
export const isProjectPart = (table: string): boolean => PROJECT_PARTS.has(table);

/** Retire, à toute profondeur, les entrées de liste (objets) dont une propriété vaut l'identifiant d'un de ces projets. */
function withoutEntries(value: unknown, ids: ReadonlySet<string>): unknown {
  if (Array.isArray(value)) {
    return value.filter((v) => !(isObject(v) && Object.values(v).some((x) => typeof x === 'string' && ids.has(x)))).map((v) => withoutEntries(v, ids));
  }
  if (!isObject(value)) return value;
  return Object.fromEntries(Object.entries(value).filter(([k]) => !ids.has(k)).map(([k, v]) => [k, withoutEntries(v, ids)]));
}

/** Contenu détaillé sans ces projets. Les totaux d'un essai figé sont refaits : le coût du projet effacé ne se retrouve pas par différence. */
export function detailWithoutProjects(table: string, column: string, content: string, ids: ReadonlySet<string>): string {
  const detailed = (table === 'portfolio_arbitrations' && column === 'inputs') || (table === 'portfolio_selections' && column === 'entries');
  if (!detailed || ![...ids].some((id) => content.includes(id))) return content;
  const parsed = parse(content);
  if (parsed === undefined) return content;
  const clean = withoutEntries(parsed, ids);
  const selection = isObject(clean) ? (clean as Partial<ArbitrationInputs>).selection : null;
  if (selection && isFrozenSelection(selection)) selection.outcome = outcomeOf(selection, selection.outcome.rows, selection.outcome.exact);
  return JSON.stringify(clean);
}

/**
 * Une ligne du portefeuille une fois ces projets effacés pour de bon ; `null` : elle part avec eux. La demande devenue l'un d'eux redevient
 * « acceptée », sans projet.
 */
export function rowWithoutProjects<R extends PortfolioRow>(table: string, row: R, ids: ReadonlySet<string>): R | null {
  if (ids.size === 0) return row;
  if (isProjectPart(table)) return ids.has(String(row.project_id)) ? null : row;
  if (table === 'portfolio_requests') return ids.has(String(row.project_id)) ? { ...row, status: 'accepted', project_id: null, converted_at: null } : row;
  const column = table === 'portfolio_arbitrations' ? 'inputs' : table === 'portfolio_selections' ? 'entries' : null;
  const content = column === null ? null : row[column];
  return column === null || typeof content !== 'string' ? row : { ...row, [column]: detailWithoutProjects(table, column, content, ids) };
}
