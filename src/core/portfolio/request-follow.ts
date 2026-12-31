/**
 * Suivi des demandes (D-575) — logique pure, rien n'est stocké : attente et retard de la réponse, ordre de traitement, colonnes du
 * tableau par statut, demandes qui se ressemblent. Le logiciel montre, la personne décide.
 */
import type { PortfolioRequest, RequestStatus } from '../contracts/api/portfolio-demand';
import { dayNumber } from '../domain/dates';
import { normalizeLabel } from '../domain/text';
import { pushTo } from '../domain/grouping';

/** Statuts où une réponse est encore due : rien n'a été décidé. « Reportée » est une réponse, avec sa justification. */
export const WAITING_STATUSES: ReadonlySet<RequestStatus> = new Set(['new', 'qualifying']);
/** Statuts où la demande se modifie et se décide encore. */
export const OPEN_TO_DECISION: ReadonlySet<RequestStatus> = new Set(['new', 'qualifying', 'postponed']);

/** Jours de retard de la réponse promise ; 0 : à l'heure, déjà décidée, ou sans date promise. */
export function answerLateDays(r: Pick<PortfolioRequest, 'status' | 'answerBy'>, today: string): number {
  if (!r.answerBy || !WAITING_STATUSES.has(r.status)) return 0;
  return Math.max(0, dayNumber(today) - dayNumber(r.answerBy));
}

/** Jours écoulés depuis la réception d'une demande qui attend encore une décision ; `null` : décidée. `receivedOn` : jour civil du poste. */
export function waitingDays(r: Pick<PortfolioRequest, 'status'>, receivedOn: string, today: string): number | null {
  return WAITING_STATUSES.has(r.status) ? Math.max(0, dayNumber(today) - dayNumber(receivedOn)) : null;
}

export type RequestSort = 'todo' | 'score' | 'cost' | 'received';

const URGENCY_RANK = { high: 0, normal: 1, low: 2 } as const;

/**
 * Ordre d'affichage. `todo` (« à traiter d'abord ») : réponses en retard, de la plus en retard à la moins ; puis date promise la plus
 * proche ; puis urgence ; puis la plus ancienne. Une valeur absente passe toujours après les autres, jamais lue comme 0.
 */
export function sortRequests(list: readonly PortfolioRequest[], sort: RequestSort, today: string): PortfolioRequest[] {
  const oldest = (a: PortfolioRequest, b: PortfolioRequest) => a.createdAt.localeCompare(b.createdAt) || a.ref.localeCompare(b.ref);
  const highest = (a: number | null, b: number | null) => (a === null ? (b === null ? 0 : 1) : b === null ? -1 : b - a);
  const promised = (r: PortfolioRequest) => (WAITING_STATUSES.has(r.status) ? r.answerBy : null) ?? '9999-12-31';
  const compare: Record<RequestSort, (a: PortfolioRequest, b: PortfolioRequest) => number> = {
    todo: (a, b) =>
      Number(WAITING_STATUSES.has(b.status)) - Number(WAITING_STATUSES.has(a.status)) ||
      Number(OPEN_TO_DECISION.has(b.status)) - Number(OPEN_TO_DECISION.has(a.status)) ||
      answerLateDays(b, today) - answerLateDays(a, today) ||
      promised(a).localeCompare(promised(b)) ||
      URGENCY_RANK[a.urgency] - URGENCY_RANK[b.urgency] ||
      oldest(a, b),
    score: (a, b) => highest(a.score, b.score) || oldest(a, b),
    // Deux devises ne se comparent pas : les demandes sont d'abord réunies par devise.
    cost: (a, b) => Number(a.cost === null) - Number(b.cost === null) || a.currency.localeCompare(b.currency, 'fr') || highest(a.cost, b.cost) || oldest(a, b),
    received: (a, b) => -oldest(a, b),
  };
  return [...list].sort(compare[sort]);
}

/* ------------------------------------------------------------------ Tableau par statut */

export type RequestColumnKey = 'new' | 'qualifying' | 'postponed' | 'accepted' | 'done';

/** Colonnes, dans l'ordre de lecture ; « Terminées » réunit les suites définitives (devenue projet, traitée sans projet, refusée). */
export const REQUEST_COLUMNS: readonly { key: RequestColumnKey; label: string; statuses: readonly RequestStatus[] }[] = [
  { key: 'new', label: 'Reçues', statuses: ['new'] },
  { key: 'qualifying', label: 'En qualification', statuses: ['qualifying'] },
  { key: 'postponed', label: 'Reportées', statuses: ['postponed'] },
  { key: 'accepted', label: 'Acceptées', statuses: ['accepted'] },
  { key: 'done', label: 'Terminées', statuses: ['converted', 'simple', 'rejected'] },
];

export const columnOf = (status: RequestStatus): RequestColumnKey => REQUEST_COLUMNS.find((c) => c.statuses.includes(status))!.key;

/**
 * Ce que fait le dépôt d'une carte dans une colonne : `start` et `reopen` s'écrivent aussitôt ; `decide` ouvre la fiche, car une
 * décision demande une justification ; `null` : ce déplacement n'a pas de sens (une demande devenue projet ne bouge plus).
 */
export function requestMove(status: RequestStatus, to: RequestColumnKey): 'start' | 'reopen' | 'decide' | null {
  if (status === 'converted' || columnOf(status) === to || to === 'new') return null;
  if (to === 'qualifying') return status === 'new' ? 'start' : 'reopen';
  return OPEN_TO_DECISION.has(status) ? 'decide' : null;
}

/* ------------------------------------------------------------------ Demandes qui se ressemblent */

/** Mots trop courants pour rapprocher deux demandes. */
const COMMON = new Set(
  'avec aux avoir besoin cette ces dans demande des deux doit elle elles entre est etre faire faut les leur leurs lors mais mettre mise nos notre nous nouveau nouvelle nouveaux nouvelles outil par pas plus pour projet que qui sans ses solution son sont sur tous tout toute toutes une utilisateurs vos votre vous'.split(' '),
);

/** Mots qui comptent, au singulier : « Rendez-vous en ligne » donne « rendez », « ligne ». */
function keywords(text: string): Set<string> {
  const words = normalizeLabel(text).split(/[^\p{L}\p{N}]+/u);
  return new Set(words.filter((w) => w.length >= 3 && !COMMON.has(w)).map((w) => (w.length > 4 ? w.replace(/[sx]$/, '') : w)));
}

const shared = (a: ReadonlySet<string>, b: ReadonlySet<string>) => [...a].filter((w) => b.has(w)).length;

/**
 * Demandes proches de la saisie, la plus proche d'abord (3 au plus). Le rapprochement se fait sur les mots de l'intitulé : au moins
 * la moitié des mots du plus court intitulé en commun, et deux mots au moins (titre et besoin réunis). Un seul mot partagé ne suffit
 * que si c'est tout l'intitulé. C'est un signalement : rien n'est fusionné ni refusé.
 */
export function similarRequests<R extends Pick<PortfolioRequest, 'id' | 'title' | 'need'>>(draft: { id?: string; title: string; need: string }, list: readonly R[], max = 3): R[] {
  const title = keywords(draft.title);
  if (title.size === 0) return [];
  const all = keywords(`${draft.title} ${draft.need}`);
  return list
    .filter((r) => r.id !== draft.id)
    .map((r) => {
      const other = keywords(r.title);
      const common = shared(title, other);
      const ratio = other.size === 0 ? 0 : common / Math.min(title.size, other.size);
      const whole = shared(all, keywords(`${r.title} ${r.need}`));
      return { r, whole, keep: ratio >= 0.5 && (whole >= 2 || (title.size === 1 && other.size === 1)), rank: ratio * 100 + whole };
    })
    .filter((x) => x.keep)
    .sort((a, b) => b.rank - a.rank)
    .slice(0, max)
    .map((x) => x.r);
}

/* ------------------------------------------------------------------ Totaux */

export interface RequestTotals {
  count: number;
  /** Total par devise, jamais additionné d'une devise à l'autre. */
  costs: { currency: string; total: number }[];
  uncosted: number;
  loadDays: number;
  unloaded: number;
}

export function requestTotals(list: readonly Pick<PortfolioRequest, 'cost' | 'currency' | 'loadDays'>[], sum: (values: readonly number[]) => number): RequestTotals {
  const byCurrency = new Map<string, number[]>();
  for (const r of list) if (r.cost !== null) pushTo(byCurrency, r.currency, r.cost);
  return {
    count: list.length,
    costs: [...byCurrency].map(([currency, values]) => ({ currency, total: sum(values) })).sort((a, b) => a.currency.localeCompare(b.currency, 'fr')),
    uncosted: list.filter((r) => r.cost === null).length,
    loadDays: sum(list.flatMap((r) => (r.loadDays === null ? [] : [r.loadDays]))),
    unloaded: list.filter((r) => r.loadDays === null).length,
  };
}
