/**
 * BAO-3, relance 1 — dépose à la souris alignée sur les jours de travail de la personne en charge (question 5 de la fiche) et `rev` frais gardé après
 * une écriture (I1 : deux Alt + → rapides). Valeurs comptées à la main (lundi 13 octobre 2031).
 */
import { describe, expect, it } from 'vitest';
import { createWorkCalendar } from '../../src/core/domain/workdays';
import { dropShift } from '../../src/renderer/features/projects/gantt/gantt-dates';
import { undoChange, writeDates, type GanttCall } from '../../src/renderer/features/projects/gantt/gantt-write';

const vendrediChome = createWorkCalendar({ weekdays: [1, 2, 3, 4] });

describe('dépose à la souris sur les jours de travail de la personne', () => {
  it('une case vers la droite depuis le jeudi : le vendredi chômé est sauté, la barre va au lundi', () => {
    const shift = dropShift(vendrediChome, '2031-10-16', 1);
    // Écart d'un jour de travail appliqué à chaque date écrite : début jeudi 16 → lundi 20 ; fin lundi 20 → mardi 21.
    expect(shift('2031-10-16')).toBe('2031-10-20');
    expect(shift('2031-10-20')).toBe('2031-10-21');
  });

  it('vers la gauche : la case visée non travaillée ramène au jour de travail précédent', () => {
    // Depuis le lundi 20, trois cases à gauche : vendredi 17 (chômé) → jeudi 16 ; écart : ]16, 20] ne compte que le lundi 20 → −1 jour de travail.
    const shift = dropShift(vendrediChome, '2031-10-20', -3);
    expect(shift('2031-10-20')).toBe('2031-10-16');
    expect(shift('2031-10-21')).toBe('2031-10-20');
  });

  it('deux cases sur des jours travaillés : deux jours de travail', () => {
    expect(dropShift(vendrediChome, '2031-10-13', 2)('2031-10-13')).toBe('2031-10-15');
  });

  it('sans calendrier : jours du calendrier, comme avant', () => {
    expect(dropShift(null, '2031-10-16', 1)('2031-10-16')).toBe('2031-10-17');
  });
});

describe('écriture : l’élément rendu par items.update est transmis (rev neuf)', () => {
  it('writeDates puis undoChange appellent onSaved avec l’élément rendu', async () => {
    let rev = 4;
    const call = (async (method: string, params: { id: string; fields?: Record<string, unknown> }) => {
      if (method === 'items.get') return { id: params.id, rev, fields: { echeance: '2031-10-20' }, deletedAt: null };
      rev += 1;
      return { id: params.id, rev, fields: params.fields };
    }) as unknown as GanttCall;
    const seen: number[] = [];
    const w = await writeDates(call, { id: 'a', rev: 4 }, { echeance: '2031-10-20' }, { echeance: '2031-10-17' }, (it) => seen.push(it.rev));
    expect(w.ok).toBe(true);
    expect(seen).toEqual([5]);
    if (w.ok) await undoChange(call, w.value, (it) => seen.push(it.rev));
    expect(seen).toEqual([5, 6]);
  });
});
