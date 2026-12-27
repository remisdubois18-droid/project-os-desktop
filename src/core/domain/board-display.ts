/**
 * Affichage d'un tableau Kanban (D-551, UC-16) : regroupements, informations montrées sur les cartes, densité, total par colonne. Un choix
 * d'écran, qui ne change aucune carte. Le choix en cours reste sur ce poste ; un affichage gardé sous un nom est enregistré dans le projet.
 */
import type { MethodDefinition } from '../contracts/method';
import { rollupColumn } from './rollups';

/** Informations d'une carte que l'on peut montrer ou cacher ; le titre et le blocage restent toujours. */
export const CARD_DETAILS = ['cover', 'labels', 'ref', 'type', 'due', 'priority', 'person', 'checklist', 'counts', 'since'] as const;
export type CardDetail = (typeof CARD_DETAILS)[number];

/** Cachées au départ : peu de choses par carte. */
export const HIDDEN_BY_DEFAULT: readonly CardDetail[] = ['ref', 'type', 'since'];
export const EXTRA_FIELDS_MAX = 4;
const AXIS_MAX = 120;

export interface BoardDisplay {
  /** Axe des lignes, ou `null`. Une clé d'axe (`board-axes.ts`). */
  lanes: string | null;
  /** Axe qui remplace les colonnes du tableau, ou `null` : les colonnes du tableau. */
  columns: string | null;
  /** Ne pas montrer les groupes sans carte. */
  hideEmpty: boolean;
  hidden: CardDetail[];
  /** Champs de la méthode ajoutés sur la carte. */
  fields: string[];
  compact: boolean;
  /** Champ numérique additionné en tête de chaque colonne, ou `null`. */
  sum: string | null;
}

export const DEFAULT_DISPLAY: BoardDisplay = { lanes: null, columns: null, hideEmpty: false, hidden: [...HIDDEN_BY_DEFAULT], fields: [], compact: false, sum: null };

const axis = (v: unknown): string | null => (typeof v === 'string' && v !== '' && v.length <= AXIS_MAX ? v : null);
const names = (v: unknown, max: number): string[] => (Array.isArray(v) ? [...new Set(v.filter((x): x is string => axis(x) !== null))].slice(0, max) : []);

/** Reconstruit un affichage lu (poste, projet, autre version) : une valeur inconnue est ignorée. */
export function normalizeDisplay(raw: unknown): BoardDisplay {
  const r = raw !== null && typeof raw === 'object' && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {};
  const lanes = axis(r.lanes);
  const columns = axis(r.columns);
  return {
    lanes: lanes === columns ? null : lanes,
    columns,
    hideEmpty: r.hideEmpty === true,
    hidden: Array.isArray(r.hidden) ? CARD_DETAILS.filter((d) => (r.hidden as unknown[]).includes(d)) : [...HIDDEN_BY_DEFAULT],
    fields: names(r.fields, EXTRA_FIELDS_MAX),
    compact: r.compact === true,
    sum: axis(r.sum),
  };
}

export const sameDisplay = (a: BoardDisplay, b: BoardDisplay): boolean => JSON.stringify(normalizeDisplay(a)) === JSON.stringify(normalizeDisplay(b));

export interface FieldChoice {
  key: string;
  label: string;
}

const typesIn = (def: MethodDefinition, typeKeys: readonly string[]) => def.objectTypes.filter((t) => typeKeys.includes(t.key));
const unique = (list: FieldChoice[]): FieldChoice[] => list.filter((f, i) => list.findIndex((x) => x.key === f.key) === i);

/** Champs qui peuvent s'ajouter sur la carte : ceux qu'elle ne montre pas déjà, sans les textes longs ni les liens. */
export function extraFieldChoices(def: MethodDefinition, typeKeys: readonly string[]): FieldChoice[] {
  return unique(
    typesIn(def, typeKeys).flatMap((t) => {
      const shown = new Set([t.roles?.assignee, t.roles?.priority, t.roles?.due, t.roles?.description]);
      return [
        ...t.fields.filter((f) => !shown.has(f.key) && !['longtext', 'reference', 'references', 'url'].includes(f.type)).map((f) => ({ key: f.key, label: f.label })),
        // Totaux de la méthode (D-611) : choisis un par un, pour ne pas charger la carte.
        ...(t.rollups ?? []).map((r) => ({ key: rollupColumn(r.key), label: r.label })),
      ];
    }),
  );
}

/** Champs qui s'additionnent. */
export function sumChoices(def: MethodDefinition, typeKeys: readonly string[]): FieldChoice[] {
  return unique(typesIn(def, typeKeys).flatMap((t) => t.fields.filter((f) => f.type === 'number').map((f) => ({ key: f.key, label: f.label }))));
}

/** Total du champ sur ces cartes ; `null` si aucune ne le renseigne. */
export function sumOf(cards: readonly { fields: Readonly<Record<string, unknown>> }[], field: string): number | null {
  const values = cards.map((c) => c.fields[field]).filter((v): v is number => typeof v === 'number' && Number.isFinite(v));
  return values.length === 0 ? null : Math.round(values.reduce((a, b) => a + b, 0) * 100) / 100;
}
