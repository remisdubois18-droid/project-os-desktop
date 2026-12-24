/** D-562 — une case d'heures en cours de saisie pendant que le temps enregistré change : elle se dit, se choisit, et n'écrase rien seule. */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { TimesheetWeek, TimesheetWeekRow } from '../../src/core/contracts/api/timesheets';
import { HeldCells } from '../../src/renderer/features/timesheets/HeldCells';
import { cellKey, cellText, draftChanges, heldCells, heldText, keepTyped, takeSaved, typeCell, type Draft } from '../../src/renderer/features/timesheets/model';

const THU = '2026-12-24';
const FRI = '2026-12-25';
const row = (itemId: string, cells: [string, number][] = []): TimesheetWeekRow => ({ itemId, ref: itemId.toUpperCase(), title: itemId, typeKey: 'action', status: 'open', cells: cells.map(([day, quantity]) => ({ day, quantity })) });
const week = (rows: TimesheetWeekRow[], locks: string[] = []): Pick<TimesheetWeek, 'rows' | 'days' | 'review'> => ({
  days: [THU, FRI],
  rows,
  ...(locks.length > 0 ? { review: { mode: 'visa', period: 'week', locks: locks.map((day) => ({ day, approvedAt: '2026-12-24T08:00:00.000Z', approvedBy: 'Rémi' })), refusals: [] } } : {}),
});
const before = week([row('a-1', [[THU, 1]])]);
const typed = (text: string, day = THU, draft: Draft = new Map()) => typeCell(draft, before.rows[0]!, day, text);

describe('le temps enregistré change pendant la saisie', () => {
  const after = week([row('a-1', [[THU, 2.5]])]);

  it('la case est retenue et la phrase dit le temps enregistré ; une saisie intacte ou déjà égale ne l’est pas', () => {
    const [cell] = heldCells(after, typed('3'));
    expect(cell).toMatchObject({ ref: 'A-1', day: THU, saved: 2.5, why: 'changed' });
    expect(heldText(cell!, 'h')).toBe('A-1, jeudi 24 décembre : le temps enregistré est passé à 2,5 h depuis votre saisie. Choisissez avant d’enregistrer.');
    expect(heldText(cell!, 'h', 'Chantier')).toContain('Chantier, A-1, jeudi 24 décembre : ');
    expect(heldCells(before, typed('3'))).toEqual([]);
    expect(heldCells(after, typed('2,5'))).toEqual([]);
    expect(heldCells(after, new Map())).toEqual([]);
  });

  it('continuer à taper ne vaut pas choix : la valeur lue au départ reste, et part avec la saisie', () => {
    const draft = typeCell(typed('3'), after.rows[0]!, THU, '35');
    expect(heldCells(after, draft)).toHaveLength(1);
    expect(draftChanges(after, draft).entries).toEqual([{ itemId: 'a-1', day: THU, quantity: 35, expected: 1 }]);
  });

  it('garder sa saisie remplace en connaissance de cause ; un nouveau changement redemande', () => {
    const kept = keepTyped(typed('3'), heldCells(after, typed('3'))[0]!);
    expect(heldCells(after, kept)).toEqual([]);
    expect(draftChanges(after, kept).entries).toEqual([{ itemId: 'a-1', day: THU, quantity: 3, expected: 2.5 }]);
    expect(heldCells(week([row('a-1', [[THU, 4]])]), kept)).toHaveLength(1);
  });

  it('prendre le temps enregistré vide la saisie de cette case seulement', () => {
    const draft = typed('1', FRI, typed('3'));
    const next = takeSaved(draft, heldCells(after, draft)[0]!);
    expect(cellText(after.rows[0]!, THU, next)).toBe('2,5');
    expect(draftChanges(after, next).entries).toEqual([{ itemId: 'a-1', day: FRI, quantity: 1, expected: null }]);
  });

  it('un temps apparu, un temps retiré et une saisie illisible sont dits aussi', () => {
    expect(heldCells(week([row('a-1', [[THU, 1], [FRI, 2]])]), typed('1', FRI))[0]).toMatchObject({ saved: 2, why: 'changed' });
    expect(heldText(heldCells(week([row('a-1')]), typed('3'))[0]!, 'h')).toContain('le temps enregistré a été retiré depuis votre saisie');
    expect(heldCells(after, typed('deux'))[0]).toMatchObject({ why: 'changed' });
  });

  it('revenir au temps affiché n’est plus une saisie', () => {
    expect(typed('1', THU, typed('3')).size).toBe(0);
  });
});

describe('une case où rien ne s’écrit plus', () => {
  it('élément sorti de la feuille, jour visé entre-temps : dit, et jamais envoyé', () => {
    const gone = heldCells(week([]), typed('3'));
    expect(gone[0]?.why).toBe('gone');
    expect(heldText(gone[0]!, 'h')).toBe('A-1, jeudi 24 décembre : l’élément n’est plus dans cette feuille. Votre saisie (3) ne sera pas enregistrée.');
    const locked = week([row('a-1', [[THU, 1]])], [THU]);
    expect(heldCells(locked, typed('3'))[0]?.why).toBe('locked');
    expect(draftChanges(locked, typed('3')).entries).toEqual([]);
  });

  it('une note tapée un jour visé entre-temps est dite et ne part pas : le reste de la semaine s’enregistre', () => {
    const locked = week([row('a-1', [[THU, 1]])], [THU]);
    const notes = new Map([[cellKey('a-1', THU), 'Relevé'], [cellKey('a-1', FRI), 'Pose']]);
    const draft = typed('2', FRI, typed('3'));
    const cells = heldCells(locked, draft, notes);
    expect(cells).toHaveLength(1);
    expect(heldText(cells[0]!, 'h')).toContain('Votre saisie (3, note « Relevé ») ne sera pas enregistrée.');
    expect(draftChanges(locked, draft, notes).entries).toEqual([expect.objectContaining({ day: FRI, quantity: 2, note: 'Pose' })]);
    const alone = heldCells(locked, new Map(), notes);
    expect(alone.map((c) => heldText(c, 'h')).join()).toContain('Votre saisie (note « Relevé ») ne sera pas enregistrée.');
  });

  it('les deux choix sont nommés par leur case ; aucun choix quand il n’y a rien à choisir', () => {
    const html = (w: ReturnType<typeof week>) =>
      renderToStaticMarkup(createElement(HeldCells, { groups: [{ id: 'p', unit: 'h', draft: typed('3'), cells: heldCells(w, typed('3')) }], table: { current: null }, disabled: false, onDraft: () => undefined }));
    expect(html(week([row('a-1', [[THU, 2.5]])]))).toContain('aria-label="Garder ma saisie : A-1, jeudi 24 décembre"');
    expect(html(week([row('a-1', [[THU, 2.5]])]))).toContain('aria-label="Prendre le temps enregistré : A-1, jeudi 24 décembre"');
    expect(html(week([]))).not.toContain('<button');
    expect(html(before)).toBe('');
  });
});
