/**
 * « Fait depuis le dernier point » (UC-15) : comparaison pure de deux clichés, sans les éléments supprimés depuis. Ceux qui ont quitté le projet
 * entre les deux points sont comptés, jamais nommés (D-1383) : un élément supprimé n'est plus cité.
 * Un point ancien peut garder une portée limitée à des types : la comparaison ne porte que sur les types communs aux deux points.
 * Aucun type commun : `lines` vaut `null` (« à compléter »), jamais « Aucun changement ».
 */
import type { ReportSnapshotItem } from '../contracts/api/reports';
import { formatDateFr } from '../domain/dates';
import { plural } from '../domain/text';

export const FIRST_REPORT = 'Premier point : rien à comparer.';

/** Types d’éléments pris dans un cliché ; `null` : tout le projet (toujours le cas d’un point neuf). */
export type ReportScope = readonly string[] | null;

export interface PreviousPoint {
  reportDate: string;
  snapshot: readonly ReportSnapshotItem[];
  scope?: ReportScope;
  /** Éléments de ce point absents du suivant : supprimés, fusionnés ou déplacés dans un autre projet. */
  gone?: readonly Pick<ReportSnapshotItem, 'typeKey'>[];
}

export interface SinceResult {
  /** `null` : rien de comparable (aucune portée commune) ; la variable est alors « à compléter ». */
  lines: string[] | null;
  /** Phrase rendue quand `lines` est vide. */
  empty: string;
}

const label = (s: ReportSnapshotItem) => `${s.ref} — ${s.title.replace(/\s+/g, ' ').trim()}`;

/** Intersection de portées (`null` : tout). */
export function intersectScopes(...scopes: ReportScope[]): ReportScope {
  const limited = scopes.filter((s): s is readonly string[] => s !== null);
  if (limited.length === 0) return null;
  const [first, ...rest] = limited;
  return [...new Set(first)].filter((k) => rest.every((s) => s.includes(k))).sort();
}

const sameScope = (a: ReportScope, b: ReportScope) => (a === null || b === null ? a === b : a.length === b.length && a.every((k) => b.includes(k)));

export function sinceLastReport(
  previous: PreviousPoint | null,
  current: readonly ReportSnapshotItem[],
  currentScope: ReportScope = null,
): SinceResult {
  if (!previous) return { lines: [], empty: FIRST_REPORT };
  const prevScope = previous.scope ?? null;
  const common = intersectScopes(prevScope, currentScope);
  if (common !== null && common.length === 0) return { lines: null, empty: '' };
  const inCommon = (s: Pick<ReportSnapshotItem, 'typeKey'>) => common === null || common.includes(s.typeKey);
  const before = new Map(previous.snapshot.filter(inCommon).map((s) => [s.id, s]));
  const done: string[] = [];
  const added: string[] = [];
  const started: string[] = [];
  const reopened: string[] = [];
  const cancelled: string[] = [];
  const moved: string[] = [];
  for (const c of current.filter(inCommon)) {
    const b = before.get(c.id);
    if (!b) {
      added.push(`Nouveau : ${label(c)}${c.category === 'done' ? ' (terminé)' : c.category === 'cancelled' ? ' (annulé)' : c.category === 'active' ? ' (commencé)' : ''}`);
      continue;
    }
    if (c.category === 'done' && b.category !== 'done') done.push(`Terminé : ${label(c)}`);
    if (c.category === 'active' && b.category === 'todo') started.push(`Commencé : ${label(c)}`);
    if ((c.category === 'todo' || c.category === 'active') && (b.category === 'done' || b.category === 'cancelled')) reopened.push(`Rouvert : ${label(c)}`);
    if (c.category === 'cancelled' && b.category !== 'cancelled') cancelled.push(`Annulé : ${label(c)}`);
    if (b.due !== c.due) {
      if (b.due && c.due) moved.push(`Échéance déplacée : ${label(c)} (du ${formatDateFr(b.due)} au ${formatDateFr(c.due)})`);
      else if (c.due) moved.push(`Échéance posée : ${label(c)} (le ${formatDateFr(c.due)})`);
      else if (b.due) moved.push(`Échéance retirée : ${label(c)} (était le ${formatDateFr(b.due)})`);
    }
  }
  const partial = !sameScope(prevScope, currentScope);
  const gone = (previous.gone ?? []).filter(inCommon).length;
  const left = gone > 0 ? [`${plural(gone, 'élément n’est plus dans le projet : supprimé, fusionné ou déplacé', 'éléments ne sont plus dans le projet : supprimés, fusionnés ou déplacés')}.`] : [];
  const lines = [...done, ...added, ...started, ...reopened, ...cancelled, ...moved, ...left];
  if (partial && lines.length > 0) lines.push(PARTIAL_NOTE);
  const day = formatDateFr(previous.reportDate);
  return {
    lines,
    empty: partial ? `Aucun changement depuis le point du ${day} parmi les éléments comparables (${PARTIAL_REASON}).` : `Aucun changement depuis le point du ${day}.`,
  };
}

const PARTIAL_REASON = 'les deux points ne portent pas sur les mêmes types d’éléments';
/** Ligne ajoutée quand la comparaison ne porte que sur une partie des éléments. */
export const PARTIAL_NOTE = `Comparaison limitée aux éléments comparables : ${PARTIAL_REASON}.`;
