/** BAO-4 étape 1 — modèle d'écran de la grille de la semaine : saisie, cases à enregistrer, totaux, écart dit en toutes lettres. */
import { describe, expect, it } from 'vitest';
import type { TimesheetWeekRow } from '../../src/core/contracts/api/timesheets';
import { formatAmount } from '../../src/core/finance/format';
import { cellKey, cellText, dayTotal, draftChanges, entryAccess, nextEnabledRow, parseQuantity, quantityText, rowTotal, varianceText } from '../../src/renderer/features/timesheets/model';

const days = ['2026-11-16', '2026-11-17', '2026-11-18'];
const row = (itemId: string, cells: [string, number][]): TimesheetWeekRow => ({ itemId, ref: itemId.toUpperCase(), title: itemId, typeKey: 'action', status: 'open', cells: cells.map(([day, quantity]) => ({ day, quantity })) });
const week = { days, rows: [row('a', [[days[0]!, 1.5]]), row('b', [[days[1]!, 2]])] };

describe('BAO-4 : grille de la semaine (modèle d’écran)', () => {
  it('une case : virgule ou point, vide = aucun temps ; texte, négatif ou nombre hors borne refusés', () => {
    expect(parseQuantity('1,5')).toBe(1.5);
    expect(parseQuantity(' 0.25 ')).toBe(0.25);
    expect(parseQuantity('')).toBeNull();
    expect(parseQuantity('  ')).toBeNull();
    for (const bad of ['abc', '-1', '1,2,3', '1e3', '100001']) expect(parseQuantity(bad), bad).toBe('invalid');
    expect(quantityText(1.5)).toBe('1,5');
    expect(quantityText(null)).toBe('');
  });

  it('seules les cases qui changent sont envoyées ; 0 ou vide retire le temps ; une case jamais saisie laissée vide n’envoie rien', () => {
    const draft = new Map([
      [cellKey('a', days[0]!), '1,5'], // inchangée
      [cellKey('a', days[1]!), '2'], // nouvelle
      [cellKey('b', days[1]!), ''], // retirée
      [cellKey('b', days[2]!), '0'], // vide avant, 0 : rien
    ]);
    expect(draftChanges(week, draft)).toEqual({
      entries: [
        { itemId: 'a', day: days[1], quantity: 2 },
        { itemId: 'b', day: days[1], quantity: null },
      ],
      invalid: [],
      invalidNotes: [],
      noteWithoutTime: [],
    });
    expect(draftChanges(week, new Map())).toEqual({ entries: [], invalid: [], invalidNotes: [], noteWithoutTime: [] });
    expect(draftChanges(week, new Map([[cellKey('a', days[2]!), 'x']]))).toEqual({ entries: [], invalid: [cellKey('a', days[2]!)], invalidNotes: [], noteWithoutTime: [] });
  });

  it('totaux par jour et par élément : la saisie en cours compte, une saisie invalide ne compte pas', () => {
    const draft = new Map([[cellKey('a', days[1]!), '0,5'], [cellKey('b', days[1]!), 'x']]);
    expect(cellText(week.rows[0]!, days[0]!, draft)).toBe('1,5');
    expect(cellText(week.rows[0]!, days[1]!, draft)).toBe('0,5');
    expect(rowTotal(week.rows[0]!, days, draft)).toBe(2);
    expect(dayTotal(week.rows, days[1]!, draft)).toBe(0.5);
    expect(dayTotal(week.rows, days[1]!, new Map())).toBe(2);
  });

  it('écart dit en toutes lettres, jamais par la seule couleur', () => {
    expect(varianceText(1.5, formatAmount)).toBe('+ 1,5 (au-delà du prévu)');
    expect(varianceText(-6, formatAmount)).toBe('− 6 (en deçà du prévu)');
    expect(varianceText(0, formatAmount)).toBe('0');
    expect(varianceText(null, formatAmount)).toBe('—');
  });

  it('relance 2 (D-260) : la saisie n’est offerte qu’au compte qui écrit dans le projet ; sinon lecture seule, avec sa raison dite', () => {
    expect(entryAccess({ projectWritable: true, permission: 'yes' })).toEqual({ editable: true, reason: null });
    // Observateur (ou tout compte sans l'écriture des éléments du projet) : lecture seule, raison sur le droit.
    for (const permission of ['no', 'partial'] as const) {
      const r = entryAccess({ projectWritable: true, permission });
      expect(r.editable, permission).toBe(false);
      expect(r.reason, permission).toContain('se consultent ici, ils ne se saisissent pas') // sans « votre rôle » (audit du 18/12/2026, C3);
      // D-261 : la saisie tient à un droit nommé, qu'un Valideur porte sans modifier les éléments ; la raison nomme ce droit.
      expect(r.reason, permission).toContain('« Saisir ses propres temps passés »');
      expect(r.reason, permission).not.toContain('modifier les éléments');
    }
    // Projet clôturé, archivé ou prêté : lecture seule pour tous, raison sur le projet (elle passe avant celle du droit).
    for (const permission of ['yes', 'no'] as const) {
      const r = entryAccess({ projectWritable: false, permission });
      expect(r.editable).toBe(false);
      expect(r.reason).toContain('Ce projet ne se modifie plus');
    }
  });

  it('relance 2 : flèches haut et bas — la case active la plus proche de la colonne, les cases désactivées sont sautées', () => {
    const on = [true, false, false, true, true];
    expect(nextEnabledRow(on, 0, 1)).toBe(3);
    expect(nextEnabledRow(on, 3, -1)).toBe(0);
    expect(nextEnabledRow(on, 3, 1)).toBe(4);
    // Bord de la grille, ou plus aucune case active dans ce sens : on reste où l'on est.
    expect(nextEnabledRow(on, 4, 1)).toBeNull();
    expect(nextEnabledRow(on, 0, -1)).toBeNull();
    expect(nextEnabledRow([true, false, false], 0, 1)).toBeNull();
    expect(nextEnabledRow([false, false, true], 2, -1)).toBeNull();
  });
});
