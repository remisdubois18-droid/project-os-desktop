/**
 * « Fait depuis le dernier point » (BAO-7, UC-15) : comparaison pure de deux clichés, chacun déjà réduit aux éléments que le
 * lecteur lit. Éléments passés à « terminé », nouveaux, annulés, échéances déplacées ou retirées. Un élément absent du cliché
 * courant (supprimé, ou illisible) n'est pas commenté : rien n'est inventé.
 */
import type { ReportSnapshotItem } from '../contracts/api/reports';
import { formatDateFr } from '../domain/dates';

export const FIRST_REPORT = 'Premier point : rien à comparer.';

export interface SinceResult {
  lines: string[];
  /** Phrase rendue quand `lines` est vide. */
  empty: string;
}

const label = (s: ReportSnapshotItem) => `${s.ref} — ${s.title.replace(/\s+/g, ' ').trim()}`;

export function sinceLastReport(previous: { reportDate: string; snapshot: readonly ReportSnapshotItem[] } | null, current: readonly ReportSnapshotItem[]): SinceResult {
  if (!previous) return { lines: [], empty: FIRST_REPORT };
  const before = new Map(previous.snapshot.map((s) => [s.id, s]));
  const done: string[] = [];
  const added: string[] = [];
  const cancelled: string[] = [];
  const moved: string[] = [];
  for (const c of current) {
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
  return { lines: [...done, ...added, ...cancelled, ...moved], empty: `Aucun changement depuis le point du ${formatDateFr(previous.reportDate)}.` };
}
