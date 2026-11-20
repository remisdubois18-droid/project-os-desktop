/**
 * BAO-4 relance D-264, étape R-d (UC-18) — alerte « à replanifier » et propositions de date de fin calculées par le produit, sans IA
 * (`src/core/timesheets/replan.ts`, pur : ni base, ni horloge). Réponse du propriétaire (D-264, question 4) : le reste d'une tâche dont la
 * fin est passée reste « non planifié », avec une alerte qui dit de la replanifier, et des propositions qu'une personne valide ou non.
 * Valeurs écrites à la main ; jour du serveur : jeudi 8 octobre 2026 (rythme lundi à vendredi, aucun férié en octobre 2026).
 * Mutations visées : départ au lendemain, jours non travaillés comptés, alerte sur un élément terminé.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createWorkCalendar } from '../../src/core/domain/workdays';
import { resolveFinanceConfig, withRecommendedFinance } from '../../src/core/finance';
import { simpleMethod_1_3_0 as simpleMethod } from '../../src/core/methods/builtin';
import { itemDates, lateItems, lateItemsText, proposeEnd, type ReplanCandidate } from '../../src/core/timesheets/replan';

const WEEK = createWorkCalendar({ weekdays: [1, 2, 3, 4, 5] });
const TODAY = '2026-10-08';
const base = { remaining: 6, planned: 10, start: '2026-09-24', end: '2026-10-07', asOf: TODAY, unit: 'j', calendar: WEEK, daysLabel: 'jours de Claire', owner: 'Claire', shared: false, capacity: null };
const cand = (over: Partial<ReplanCandidate>): ReplanCandidate => ({ itemId: 'x', ref: 'A-1', title: 'Migration', status: 'open', remaining: 6, start: '2026-09-24', end: '2026-10-07', ...over });

afterEach(() => vi.useRealTimers());

describe('R-d — éléments à replanifier', () => {
  it('ouvert, fin avant aujourd’hui, reste positif : listé ; reste nul, terminé, annulé, fin aujourd’hui, sans date : non', () => {
    const rows = [
      cand({ itemId: 'late' }),
      cand({ itemId: 'zero', remaining: 0 }),
      cand({ itemId: 'none', remaining: null }),
      cand({ itemId: 'done', status: 'done' }),
      cand({ itemId: 'cancelled', status: 'cancelled', remaining: null }),
      cand({ itemId: 'today', end: TODAY }),
      cand({ itemId: 'undated', start: null, end: null }),
      cand({ itemId: 'start-only', start: '2026-10-07', end: null }),
    ];
    expect(lateItems(rows, TODAY).map((r) => r.itemId)).toEqual(['late', 'start-only']);
  });

  it('phrase de l’alerte : sur des éléments, jamais sur une personne', () => {
    expect(lateItemsText(0)).toBeNull();
    expect(lateItemsText(1)).toBe('1 élément à replanifier : sa fin est passée et il lui reste du travail ; mettez sa date à jour pour réduire l’écart.');
    expect(lateItemsText(3)).toBe('3 éléments à replanifier : leur fin est passée et il leur reste du travail ; mettez leur date à jour pour réduire l’écart.');
  });

  it('dates d’un élément : les champs de la charge (`workloadDateKeys`), une valeur qui n’est pas une date est ignorée', () => {
    const def = withRecommendedFinance({ ...simpleMethod, key: 'test.bao4.rd', version: '1.0.0' });
    const workload = resolveFinanceConfig(def).config!.workload!;
    expect(itemDates(def, workload, { typeKey: 'action', fields: { debut: '2026-09-24', echeance: '2026-10-07' } })).toEqual({ start: '2026-09-24', end: '2026-10-07' });
    expect(itemDates(def, workload, { typeKey: 'action', fields: { debut: 'demain', echeance: '2026-10-07' } })).toEqual({ start: null, end: '2026-10-07' });
    expect(itemDates(def, workload, { typeKey: 'inconnu', fields: { debut: '2026-09-24' } })).toEqual({ start: null, end: null });
  });
});

describe('R-d — P1 « au rythme prévu »', () => {
  it('10 j prévus sur 10 jours de travail (1 j par jour), 6 j restants : le 6e jour de travail à partir d’aujourd’hui inclus, week-end sauté', () => {
    // Jeudi 8 (1), vendredi 9 (2), lundi 12 (3), mardi 13 (4), mercredi 14 (5), jeudi 15 (6).
    const p = proposeEnd(base).pace;
    expect(p).toMatchObject({ date: '2026-10-15', rhythm: 1 });
    expect(p.text).toBe(
      'Au rythme prévu : 10 j sur 10 jours de travail du 24/09/2026 au 07/10/2026 (jours de Claire), soit 1 j par jour de travail ; les 6 j restants, comptés à partir du 08/10/2026 inclus, finissent le 15/10/2026.',
    );
  });

  it('jours du calendrier (jours de travail non lus) : chaque jour compte, et c’est dit', () => {
    // 10 j sur 14 jours (24/09 → 07/10) : 0,71 j par jour ; 6 j → 8,4 jours : le 9e jour, vendredi 16.
    const p = proposeEnd({ ...base, calendar: null, daysLabel: 'jours du calendrier (jours de travail non lus)' }).pace;
    expect(p.date).toBe('2026-10-16');
    expect(p.text).toContain('(jours du calendrier (jours de travail non lus))');
  });

  it('non calculable : sans prévu, sans début, ou aucun jour de travail sur la période prévue — une phrase, jamais une date', () => {
    expect(proposeEnd({ ...base, planned: null }).pace).toEqual({ date: null, text: 'Au rythme prévu : pas de proposition, l’élément n’a pas de charge prévue.' });
    expect(proposeEnd({ ...base, start: null }).pace).toEqual({ date: null, text: 'Au rythme prévu : pas de proposition, l’élément n’a pas de date de début (le rythme prévu ne se calcule pas).' });
    const closed = createWorkCalendar({ weekdays: [1, 2, 3, 4, 5], closed: [{ from: '2026-09-24', to: '2026-10-07' }] });
    expect(proposeEnd({ ...base, calendar: closed }).pace).toEqual({
      date: null,
      text: 'Au rythme prévu : pas de proposition, aucun jour de travail du 24/09/2026 au 07/10/2026 (jours de Claire).',
    });
  });

  it('demi-journées : un jour à 0,5 compte pour une demi-journée de travail', () => {
    // 10 j sur 10 jours, 1,5 j restant ; jeudi 8 en demi-journée (0,5) → il faut encore vendredi 9 (1) : fin le 9.
    const half = createWorkCalendar({ weekdays: [1, 2, 3, 4, 5], closed: [{ from: TODAY, to: TODAY, part: 'pm' }] });
    expect(proposeEnd({ ...base, remaining: 1.5, calendar: half }).pace.date).toBe('2026-10-09');
  });
});

describe('R-d — P2 « selon la capacité »', () => {
  it('capacité 2 j par semaine de 5 jours de travail (0,4 j par jour), 6 j restants : 15 jours de travail → mercredi 28 octobre', () => {
    // Octobre : 8, 9 (2) ; 12-16 (7) ; 19-23 (12) ; 26, 27, 28 (15).
    const r = proposeEnd({ ...base, capacity: { value: 2, period: 'week' } });
    expect(r.capacity).toMatchObject({ date: '2026-10-28', rhythm: 0.4 });
    expect(r.capacity.text).toBe(
      'Selon la capacité : 2 j par semaine pour Claire, sur 5 jours de travail de la semaine du 05/10/2026 (jours de Claire), soit 0,4 j par jour de travail ; les 6 j restants, comptés à partir du 08/10/2026 inclus, finissent le 28/10/2026. Cette capacité ne tient pas compte des autres charges de Claire.',
    );
  });

  it('sans capacité, ou sans personne en charge : pas de proposition, la phrase dit pourquoi', () => {
    expect(proposeEnd(base).capacity).toEqual({ date: null, text: 'Selon la capacité : pas de proposition, aucune capacité saisie pour Claire dans l’unité et la période de la méthode (onglet « Charge »).' });
    expect(proposeEnd({ ...base, owner: null }).capacity).toEqual({ date: null, text: 'Selon la capacité : pas de proposition, l’élément n’a pas de personne en charge.' });
  });
});

describe('R-d — règles communes', () => {
  it('élément à plusieurs affectés : calendrier et capacité de la personne en charge, et c’est dit', () => {
    expect(proposeEnd(base).note).toBeNull();
    expect(proposeEnd({ ...base, shared: true }).note).toBe('L’élément est affecté à plusieurs personnes : les propositions emploient les jours et la capacité de la personne en charge (Claire).');
  });

  it('jour de référence : `asOf` du serveur, jamais l’horloge de l’écran', () => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2027-03-01T12:00:00Z') });
    expect(proposeEnd(base).pace.date).toBe('2026-10-15');
    expect(lateItems([cand({})], TODAY).length).toBe(1);
  });
});
