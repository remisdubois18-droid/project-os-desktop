/**
 * BAO-24 étape 2a — conversion du calcul pur vers le contrat `EarnedValueSummary` (UC-18 ; D-274) : états sans chiffre, phrases
 * fixes, décision « lit tout le projet » lue dans l'aperçu des permissions. Aucune base : fonctions pures du noyau.
 */
import { describe, expect, it } from 'vitest';
import {
  computeEarnedValue,
  EARNED_VALUE_TEXT,
  earnedValueHidden,
  earnedValueShown,
  earnedValueUnratedText,
  wholeProjectReadable,
} from '../../src/core/finance';

// 1b-R1-D1 (D-274, intégration) : la lecture de tout le projet exige `items.list` et `items.get` entiers ; l'aperçu d'essai porte les deux, même décision.
const mine = (decision: string | null, account: unknown = { id: 'a' }) => ({ account, capabilities: decision === null ? [] : [{ method: 'items.list', decision }, { method: 'items.get', decision }] });

describe('BAO-24 étape 2a — `wholeProjectReadable`', () => {
  it('mode individuel : oui ; en équipe : seulement une décision entière', () => {
    expect(wholeProjectReadable(mine(null, null))).toBe(true);
    expect(wholeProjectReadable(mine('always'))).toBe(true);
    expect(wholeProjectReadable(mine('granted'))).toBe(true);
    expect(wholeProjectReadable(mine('partial'))).toBe(false);
    expect(wholeProjectReadable(mine('denied'))).toBe(false);
    expect(wholeProjectReadable(mine(null))).toBe(false);
  });
});

describe('BAO-24 étape 2a — états sans chiffre', () => {
  it.each([
    ['partial_read', 'partial_read', null, 'Valeur acquise non calculée : lecture partielle du projet.'],
    ['no_right', 'shown', 'no_right', 'Valeur acquise non calculée : votre compte ne lit pas le coût des personnes.'],
    ['not_configured', 'not_configured', null, 'Valeur acquise non calculée : la méthode de ce projet ne configure pas à la fois le budget et la charge.'],
    ['unavailable', 'unavailable', null, 'Valeur acquise non calculée : une lecture a échoué (ni un droit manquant, ni un montant nul).'],
  ] as const)('%s : tout à `null`, listes vides, phrase fixe', (state, status, peopleReason, message) => {
    expect(earnedValueHidden(state, '2026-03-31')).toEqual({
      status,
      peopleReason,
      linesCounted: false,
      currency: '',
      asOf: '2026-03-31',
      periodKind: 'month',
      calendarDays: false,
      plannedValue: null,
      earnedValue: null,
      actualCost: null,
      costVariance: null,
      scheduleVariance: null,
      cpi: null,
      spi: null,
      budgetAtCompletion: null,
      estimateAtCompletion: null,
      periods: [],
      excluded: [],
      explanations: [],
      message,
    });
  });
});

describe('BAO-24 étape 2a — état montré', () => {
  const result = computeEarnedValue({
    asOf: '2026-03-31',
    periodKind: 'month',
    calendar: null,
    tasks: [{ cost: 2000, shares: { '2026-03': 1000, '2026-04': 1000 }, done: false, spent: 1, remaining: 3, actuals: [{ date: '2026-03-05', amount: 600 }] }],
    lines: [],
  });

  it('`counted` : les chiffres du calcul, la devise, les notes après les explications, aucune phrase', () => {
    const s = earnedValueShown(result, { peopleReason: 'counted', linesCounted: true, currency: 'CHF', notes: [{ key: 'note.progress', text: 'Note.' }] });
    expect(s).toMatchObject({ status: 'shown', peopleReason: 'counted', linesCounted: true, currency: 'CHF', asOf: '2026-03-31', periodKind: 'month', calendarDays: true, message: null });
    expect([s.plannedValue, s.earnedValue, s.actualCost, s.cpi, s.spi, s.budgetAtCompletion]).toEqual([1000, 500, 600, 0.83, 0.5, 2000]);
    expect(s.periods).toEqual(result.periods);
    expect(s.explanations.slice(0, result.explanations.length)).toEqual(result.explanations);
    expect(s.explanations.at(-1)).toEqual({ key: 'note.progress', text: 'Note.' });
  });

  it('`no_rate` et `no_load` : chiffres gardés, phrase qui dit que seules les lignes entrent', () => {
    expect(earnedValueShown(result, { peopleReason: 'no_rate', linesCounted: true, currency: '€', notes: [] }).message).toBe(EARNED_VALUE_TEXT.noRate);
    expect(earnedValueShown(result, { peopleReason: 'no_load', linesCounted: true, currency: '€', notes: [] }).message).toBe(EARNED_VALUE_TEXT.noLoad);
    expect(EARNED_VALUE_TEXT.noRate).toBe('Coût des personnes non compté : aucun taux appliqué. Seules les lignes du budget entrent dans ces chiffres.');
    expect(EARNED_VALUE_TEXT.noLoad).toBe('Coût des personnes non compté : aucune charge ni aucun temps passé. Seules les lignes du budget entrent dans ces chiffres.');
  });
});

describe('BAO-24 étape 2a — temps et charge sans taux : dits, jamais un montant', () => {
  it('rien à dire : `null`', () => {
    expect(earnedValueUnratedText({ unit: 'j', unratedQuantity: 0, otherUnitEntries: 0, unratedLoad: 0 })).toBeNull();
  });
  it('chaque partie a sa phrase', () => {
    expect(earnedValueUnratedText({ unit: 'j', unratedQuantity: 1, otherUnitEntries: 0, unratedLoad: 0 })).toBe('Temps passés sans taux appliqué : 1 j, comptés dans aucun coût.');
    expect(earnedValueUnratedText({ unit: 'h', unratedQuantity: 2.5, otherUnitEntries: 1, unratedLoad: 3 })).toBe(
      'Temps passés sans taux appliqué : 2,5 h, comptés dans aucun coût. 1 temps saisi dans une autre unité : ni compté ni converti. Charge sans taux appliqué : 3 h, hors du coût budgété.',
    );
    expect(earnedValueUnratedText({ unit: 'j', unratedQuantity: 0, otherUnitEntries: 2, unratedLoad: 0 })).toBe('2 temps saisis dans une autre unité : ni comptés ni convertis.');
  });
});
