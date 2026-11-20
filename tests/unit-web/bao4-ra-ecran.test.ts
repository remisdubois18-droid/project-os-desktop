/**
 * BAO-4 relance D-264, étape R-a — modèle d'écran de l'onglet « Temps » (fonctions pures) : groupe « Terminés et annulés » de la grille
 * (replié par défaut, ouvert s'il porte un temps de la semaine), prévu d'un élément annulé dit « retiré du prévu », trois mots du pied
 * du tableau. Plus aucune case désactivée pour un élément fermé (D-264, question 9 : « Autorisé »).
 */
import { describe, expect, it } from 'vitest';
import type { TimesheetWeekRow } from '../../src/core/contracts/api/timesheets';
import { formatAmount } from '../../src/core/finance/format';
import * as model from '../../src/renderer/features/timesheets/model';

const row = (itemId: string, status: TimesheetWeekRow['status'], cells: TimesheetWeekRow['cells'] = []): TimesheetWeekRow => ({ itemId, ref: itemId, title: itemId, typeKey: 'action', status, cells });

describe('R-a — grille : groupe « Terminés et annulés »', () => {
  it('les lignes fermées vont dans le groupe, dans l’ordre rendu par le serveur ; les ouvertes restent en tête', () => {
    const rows = [row('A', 'done'), row('B', 'open'), row('C', 'cancelled'), row('D', 'open')];
    const g = model.splitRows(rows);
    expect(g.open.map((r) => r.itemId)).toEqual(['B', 'D']);
    expect(g.closed.map((r) => r.itemId)).toEqual(['A', 'C']);
  });

  it('replié par défaut ; ouvert d’office s’il porte un temps de la semaine (sinon les totaux du jour compteraient une ligne cachée)', () => {
    expect(model.closedGroupOpenByDefault([row('A', 'done'), row('C', 'cancelled')])).toBe(false);
    expect(model.closedGroupOpenByDefault([row('A', 'done'), row('C', 'cancelled', [{ day: '2026-11-16', quantity: 1 }])])).toBe(true);
    expect(model.closedGroupOpenByDefault([])).toBe(false);
  });

  it('plus aucune raison de case fermée : le texte « aucun temps nouveau ne s’y saisit » a disparu du modèle', () => {
    expect('CLOSED_CELL_REASON' in model).toBe(false);
  });
});

describe('R-a — tableau : prévu de l’annulé et pied', () => {
  it('annulé : « 10 — retiré du prévu (élément annulé) » ; autre ligne : le nombre ; sans prévu : « — »', () => {
    expect(model.plannedText({ planned: 10, status: 'cancelled', plannedCounted: false }, formatAmount)).toBe('10 — retiré du prévu (élément annulé)');
    expect(model.plannedText({ planned: 8, status: 'done', plannedCounted: true }, formatAmount)).toBe('8');
    expect(model.plannedText({ planned: 2.5, status: 'open' }, formatAmount)).toBe('2,5');
    expect(model.plannedText({ planned: null, status: 'open', plannedCounted: false }, formatAmount)).toBe('—');
  });

  it('les trois mots du pied : charge totale, charge réalisée, charge restante', () => {
    expect(model.FOOTER_WORDS).toEqual({ planned: 'charge totale', actual: 'charge réalisée', remaining: 'charge restante' });
  });
});
