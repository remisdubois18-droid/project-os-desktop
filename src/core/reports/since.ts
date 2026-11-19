/**
 * « Fait depuis le dernier point » (BAO-7, UC-15) : comparaison pure de deux clichés, chacun déjà réduit aux éléments que le
 * lecteur lit. Éléments passés à « terminé », nouveaux, annulés, échéances déplacées ou retirées. Un élément absent du cliché
 * courant (supprimé, ou illisible) n'est pas commenté : rien n'est inventé.
 *
 * Portées (relance 1) : chaque cliché garde la **portée** lue par son créateur (types d'éléments lus, `null` : tout le
 * projet). Deux points pris avec des droits différents ne se comparent que sur l'**intersection** des portées (et de celle du
 * lecteur) : un élément d'un type que le créateur du point précédent ne lisait pas n'est jamais dit « Nouveau ». Aucune
 * portée commune : `lines` vaut `null` (variable « à compléter »), jamais « Aucun changement ».
 */
import type { ReportSnapshotItem } from '../contracts/api/reports';
import { formatDateFr } from '../domain/dates';

export const FIRST_REPORT = 'Premier point : rien à comparer.';

/** Types d'éléments lus lors d'un cliché ou par un lecteur ; `null` : tout le projet. */
export type ReportScope = readonly string[] | null;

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
  previous: { reportDate: string; snapshot: readonly ReportSnapshotItem[]; scope?: ReportScope } | null,
  current: readonly ReportSnapshotItem[],
  scopes: { current?: ReportScope; reader?: ReportScope } = {},
): SinceResult {
  if (!previous) return { lines: [], empty: FIRST_REPORT };
  const prevScope = previous.scope ?? null;
  const curScope = scopes.current ?? null;
  const common = intersectScopes(prevScope, curScope, scopes.reader ?? null);
  if (common !== null && common.length === 0) return { lines: null, empty: '' };
  const inCommon = (s: ReportSnapshotItem) => common === null || common.includes(s.typeKey);
  const before = new Map(previous.snapshot.filter(inCommon).map((s) => [s.id, s]));
  const done: string[] = [];
  const added: string[] = [];
  const cancelled: string[] = [];
  const moved: string[] = [];
  for (const c of current.filter(inCommon)) {
    const b = before.get(c.id);
    if (!b) {
      added.push(`Nouveau : ${label(c)}${c.category === 'done' ? ' (terminé)' : c.category === 'cancelled' ? ' (annulé)' : ''}`);
      continue;
    }
    if (c.category === 'done' && b.category !== 'done') done.push(`Terminé : ${label(c)}`);
    if (c.category === 'cancelled' && b.category !== 'cancelled') cancelled.push(`Annulé : ${label(c)}`);
    if (b.due !== c.due) {
      if (b.due && c.due) moved.push(`Échéance déplacée : ${label(c)} (du ${formatDateFr(b.due)} au ${formatDateFr(c.due)})`);
      else if (c.due) moved.push(`Échéance posée : ${label(c)} (le ${formatDateFr(c.due)})`);
      else if (b.due) moved.push(`Échéance retirée : ${label(c)} (était le ${formatDateFr(b.due)})`);
    }
  }
  const partial = !sameScope(prevScope, curScope);
  const lines = [...done, ...added, ...cancelled, ...moved];
  if (partial && lines.length > 0) lines.push(PARTIAL_NOTE);
  const day = formatDateFr(previous.reportDate);
  return {
    lines,
    empty: partial ? `Aucun changement depuis le point du ${day} parmi les éléments comparables (${PARTIAL_REASON}).` : `Aucun changement depuis le point du ${day}.`,
  };
}

const PARTIAL_REASON = 'les deux points n’ont pas été pris avec les mêmes droits';
/** Ligne ajoutée quand la comparaison ne porte que sur une partie des éléments. */
export const PARTIAL_NOTE = `Comparaison limitée aux éléments comparables : ${PARTIAL_REASON}.`;
