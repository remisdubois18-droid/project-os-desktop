/**
 * RESTES-D281, point 3 (FINITIONS-D280 F2, BAO-15) : un élément concerné dont le début est après la fin (dates inversées) est remis en
 * ordre avant d'être repoussé de n jours de travail (`pushed` de `report-plan.ts`). Essai seul : aucun code changé.
 * Preuve de protection : retirer l'échange `[t.end, t.start]` fait échouer cet essai (mutation locale, jamais commitée).
 */
import { describe, expect, it } from 'vitest';
import { planChangeReport, type ReportInput } from '../../src/core/changes/report-plan';
import type { ShiftTask } from '../../src/core/domain/successor-shift';
import { createWorkCalendar } from '../../src/core/domain/workdays';

const week = createWorkCalendar({ weekdays: [1, 2, 3, 4, 5] });
const task = (id: string, start: string | null, end: string | null): ShiftTask => ({ id, start, end, milestone: false, category: 'todo', calendar: null });
const plan = (tasks: ShiftTask[], days: number) =>
  planChangeReport({ approved: true, delay: { kind: 'value', value: days } as ReportInput['delay'], affected: ['A'], tasks, links: [], calendar: week });

describe('report : dates inversées remises en ordre', () => {
  it('début après la fin : l’élément est repoussé comme si les dates étaient dans l’ordre', () => {
    // 2031-10-13 est un lundi ; début 2031-10-16 (jeudi) et fin 2031-10-13 (lundi) inversés.
    const inverse = plan([task('A', '2031-10-16', '2031-10-13')], 3);
    const droit = plan([task('A', '2031-10-13', '2031-10-16')], 3);
    expect(inverse.status).toBe('ok');
    expect(inverse).toEqual(droit);
    if (inverse.status === 'ok') {
      expect(inverse.steps).toHaveLength(1);
      expect(inverse.steps[0]).toMatchObject({ id: 'A', start: '2031-10-16', end: '2031-10-21' });
      expect(inverse.steps[0]!.start <= inverse.steps[0]!.end).toBe(true);
    }
  });
});
