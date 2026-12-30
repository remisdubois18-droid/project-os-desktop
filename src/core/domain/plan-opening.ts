/** Quand la période montrée d'un planning est vide, où sont les tâches les plus proches (D-1242, UC-16) ? Noyau pur, sans horloge. */

export interface NearestPlanned {
  /** Premier jour de la tâche qui suit la période, ou dernier jour de celle qui la précède. */
  date: string;
  side: 'after' | 'before';
}

/** `null` : une période touche `from`…`to` (jours compris), ou il n'y en a aucune. Ce qui vient l'emporte sur ce qui est passé. */
export function nearestPlanned(spans: readonly { start: string; end: string }[], from: string, to: string): NearestPlanned | null {
  let next = '';
  let last = '';
  for (const s of spans) {
    if (s.start <= to && s.end >= from) return null;
    if (s.start > to) next = next === '' || s.start < next ? s.start : next;
    else if (s.end > last) last = s.end;
  }
  return next !== '' ? { date: next, side: 'after' } : last !== '' ? { date: last, side: 'before' } : null;
}
