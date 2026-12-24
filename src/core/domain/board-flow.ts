/**
 * Mesures du tableau Kanban (D-553, UC-16) : cartes par statut au fil des jours, cartes terminées par semaine, délai et cartes qui n'avancent
 * plus. Fonctions pures, calculées sur les changements de statut du Journal. Aucune note par personne : les mesures portent sur les cartes.
 */
import type { StateCategory } from '../contracts/method';
import { addDays, dayNumber, toIsoDate } from './dates';

/** Un changement de statut, tel qu'écrit au Journal. */
export interface FlowStep {
  at: string;
  from: string | null;
  to: string | null;
  /** Changement de version de la méthode : la carte n'a pas bougé, son statut a changé de nom. */
  renamed?: boolean;
}

export interface FlowCard {
  itemId: string;
  createdAt: string;
  /** Statut d'aujourd'hui. */
  state: string | null;
  steps: FlowStep[];
}

export interface FlowState {
  key: string;
  label: string;
  category: StateCategory;
}

export const FLOW_PERIODS = [30, 90, 180] as const;
export type FlowPeriod = (typeof FLOW_PERIODS)[number];

export interface FlowReport {
  /** Jours de la période, du plus ancien à aujourd'hui. */
  days: string[];
  /** Nombre de cartes dans chaque statut, à la fin de chaque jour. */
  bands: { key: string; label: string; counts: number[] }[];
  /** Cartes terminées par semaine (lundi de la semaine). */
  weeks: { monday: string; done: number }[];
  finished: number;
  /** Du passage « en cours » à la fin, en jours ; `null` sans carte terminée passée par « en cours ». */
  cycle: Spread | null;
  /** De la création à la fin, en jours. */
  lead: Spread | null;
  /** Durée moyenne passée dans chaque statut ouvert, en jours, sur les séjours finis pendant la période. */
  stays: { key: string; label: string; days: number; count: number }[];
}

export interface Spread {
  /** Une carte sur deux est terminée en ce nombre de jours ou moins. */
  median: number;
  /** Huit cartes sur dix. */
  most: number;
  count: number;
}

const DAY_MS = 86_400_000;
/** Jour du poste où tombe une heure enregistrée. */
const localDay = (at: string): string => toIsoDate(new Date(at));
const round = (n: number): number => Math.round(n * 10) / 10;

/** Statuts traversés par une carte : `[statut, début, fin]`, le dernier sans fin. */
export function staysOf(card: FlowCard): { state: string | null; from: string; to: string | null }[] {
  const steps = [...card.steps].sort((a, b) => (a.at < b.at ? -1 : a.at > b.at ? 1 : 0)).filter((s) => s.from !== s.to);
  const out: { state: string | null; from: string; to: string | null }[] = [{ state: steps[0]?.from ?? card.state, from: card.createdAt, to: null }];
  for (const s of steps) {
    if (s.renamed) {
      // Changement de version de la méthode : le statut change de nom, la carte n'a pas bougé.
      for (const stay of out) if (stay.state === s.from) stay.state = s.to;
      continue;
    }
    out[out.length - 1]!.to = s.at;
    out.push({ state: s.to, from: s.at, to: null });
  }
  return out;
}

/** Début du séjour en cours : depuis quand la carte est dans son statut d'aujourd'hui. */
export const sinceOf = (card: FlowCard): string => staysOf(card).at(-1)!.from;

/** Jours entiers écoulés depuis `at`, au calendrier du poste. */
export const daysSince = (at: string, today: string): number => Math.max(0, dayNumber(today) - dayNumber(localDay(at)));

/** Valeur sous laquelle se trouve la part `p` d'une liste (rang le plus proche). */
function percentile(sorted: readonly number[], p: number): number {
  return sorted[Math.max(0, Math.ceil(p * sorted.length) - 1)]!;
}

function spread(values: readonly number[]): Spread | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  return { median: round(percentile(sorted, 0.5)), most: round(percentile(sorted, 0.8)), count: sorted.length };
}

const mondayOf = (iso: string): string => {
  const day = new Date(`${iso}T00:00:00Z`).getUTCDay();
  return addDays(iso, day === 0 ? -6 : 1 - day);
};

/**
 * Mesures sur `period` jours. Une carte terminée puis rouverte ne compte comme terminée que par sa dernière arrivée dans un statut de fin,
 * et seulement si elle y est encore ; une carte annulée n'est pas une carte terminée.
 */
export function flowReport(cards: readonly FlowCard[], states: readonly FlowState[], period: number, today: string): FlowReport {
  const first = addDays(today, 1 - period);
  const days = Array.from({ length: period }, (_, i) => addDays(first, i));
  const category = new Map(states.map((s) => [s.key, s.category]));
  const counts = new Map(states.map((s) => [s.key, days.map(() => 0)]));
  const weeks = new Map<string, number>();
  for (let monday = mondayOf(first); monday <= today; monday = addDays(monday, 7)) weeks.set(monday, 0);
  const cycle: number[] = [];
  const lead: number[] = [];
  const stayed = new Map<string, number[]>();
  const start = dayNumber(first);
  for (const card of cards) {
    const stays = staysOf(card);
    for (const s of stays) {
      if (s.state === null) continue;
      const row = counts.get(s.state);
      // Un jour compte pour le statut où la carte se trouve à la fin de ce jour.
      const from = Math.max(0, dayNumber(localDay(s.from)) - start);
      const to = s.to === null ? period : Math.min(period, dayNumber(localDay(s.to)) - start);
      if (row) for (let d = from; d < to; d++) row[d]! += 1;
      const open = category.get(s.state) === 'todo' || category.get(s.state) === 'active';
      if (open && s.to !== null && localDay(s.to) >= first) stayed.set(s.state, [...(stayed.get(s.state) ?? []), (Date.parse(s.to) - Date.parse(s.from)) / DAY_MS]);
    }
    const isDone = (state: string | null) => state !== null && category.get(state) === 'done';
    if (!isDone(stays.at(-1)!.state)) continue;
    // Début du dernier séjour ininterrompu dans les statuts de fin.
    let end = stays.length - 1;
    while (end > 0 && isDone(stays[end - 1]!.state)) end -= 1;
    const finishedAt = stays[end]!.from;
    const day = localDay(finishedAt);
    if (day < first || day > today) continue;
    weeks.set(mondayOf(day), (weeks.get(mondayOf(day)) ?? 0) + 1);
    lead.push((Date.parse(finishedAt) - Date.parse(card.createdAt)) / DAY_MS);
    const begun = stays.slice(0, end).find((s) => s.state !== null && category.get(s.state) === 'active');
    if (begun) cycle.push((Date.parse(finishedAt) - Date.parse(begun.from)) / DAY_MS);
  }
  return {
    days,
    bands: states.map((s) => ({ key: s.key, label: s.label, counts: counts.get(s.key)! })),
    weeks: [...weeks].sort(([a], [b]) => (a < b ? -1 : 1)).map(([monday, done]) => ({ monday, done })),
    finished: lead.length,
    cycle: spread(cycle),
    lead: spread(lead),
    stays: states.flatMap((s) => {
      const list = stayed.get(s.key);
      return list ? [{ key: s.key, label: s.label, days: round(list.reduce((a, b) => a + b, 0) / list.length), count: list.length }] : [];
    }),
  };
}

/** En dessous, une carte n'est pas dite arrêtée : elle vient de bouger. */
export const STILL_DAYS = 7;

/** Cartes ouvertes qui n'ont pas changé de statut depuis au moins `STILL_DAYS` jours, d'abord les plus anciennes. */
export function stillCards(cards: readonly FlowCard[], states: readonly FlowState[], today: string, max = 10): { itemId: string; state: string; days: number }[] {
  const open = new Set(states.filter((s) => s.category === 'todo' || s.category === 'active').map((s) => s.key));
  return cards
    .flatMap((c) => (c.state !== null && open.has(c.state) ? [{ itemId: c.itemId, state: c.state, days: daysSince(sinceOf(c), today) }] : []))
    .filter((c) => c.days >= STILL_DAYS)
    .sort((a, b) => b.days - a.days || (a.itemId < b.itemId ? -1 : 1))
    .slice(0, max);
}
