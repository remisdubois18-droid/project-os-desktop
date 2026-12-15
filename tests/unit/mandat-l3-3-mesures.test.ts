/**
 * Mandat D-288, lot 3, point 7 (tranche l3-3 ; lignes L3.7-a, L3.7-c, L3.7-d, L3.7-e, S11-b) — quatre mesures distinctes de
 * l'avancement d'un projet, calculées par une seule fonction du noyau (`computeProgressMeasures`) :
 *   1. éléments terminés, en nombre (même règle que l'encart « Avancement ») ;
 *   2. part de la charge prévue portée par les éléments terminés (règle des cumuls du découpage, au niveau du projet) ;
 *   3. charge réalisée : la somme des temps saisis (règle du tableau « Temps », `summarize`) ;
 *   4. reste à faire (même règle).
 * Valeurs écrites à la main. Méthode : `simpleMethod` 1.3.0 avec la charge recommandée (`charge`, unité « j »).
 */
import { describe, expect, it } from 'vitest';
import type { FieldValues, Item } from '../../src/core/contracts/entities';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { withRecommendedFinance } from '../../src/core/finance';
import { resolveFinanceConfig } from '../../src/core/finance/config';
import { simpleMethod_1_3_0 as simpleMethod } from '../../src/core/methods/builtin';
import {
  computeProgressMeasures,
  MEASURE_NO_PLANNED_TEXT,
  MEASURE_TIMES_UNREAD_TEXT,
  measureBasisText,
  measureUnitMismatchText,
} from '../../src/core/domain/cockpit';
import { computeWbsRollups, WBS_NO_LOAD_TEXT } from '../../src/core/domain/wbs-rollup';
import { buildWbsTree } from '../../src/core/domain/wbs-tree';
import { otherUnitEstimatesText, otherUnitText, summarize, unknownRemainingText, type RemainingEstimate, type TimeEntry } from '../../src/core/timesheets';

const withLoad: MethodDefinition = withRecommendedFinance({ ...simpleMethod, key: 'test.l3-3', version: '1.0.0' });
const noLoad: MethodDefinition = { ...simpleMethod, key: 'test.l3-3-sans', version: '1.0.0' };
const workload = resolveFinanceConfig(withLoad).config!.workload!;

const item = (id: string, state: string, fields: FieldValues, opts: { parentId?: string; deletedAt?: string } = {}): Item =>
  ({
    id,
    projectId: 'p',
    typeKey: 'action',
    ref: `A-${id}`,
    title: id,
    state,
    fields,
    phase: null,
    origin: { kind: 'manual' },
    createdAt: '',
    createdBy: '',
    updatedAt: '',
    updatedBy: '',
    rev: 1,
    deletedAt: opts.deletedAt ?? null,
    ...(opts.parentId ? { parentId: opts.parentId } : {}),
  }) as Item;

const entry = (itemId: string, day: string, quantity: number, unit = 'j'): TimeEntry => ({ itemId, personId: 'claire', day, quantity, unit });
const times = (items: Item[], entries: TimeEntry[] = [], estimates: RemainingEstimate[] = [], wl = workload) => summarize(withLoad, wl, items, entries, estimates);

/** La recette du mandat : deux actions prévues à 1 j et 9 j, seule la première terminée. */
const recette = (): Item[] => [item('1', 'terminee', { charge: 1 }), item('2', 'a_faire', { charge: 9 })];

describe('mandat-l3-3 — quatre mesures distinctes (L3.7-a, L3.7-c)', () => {
  it('recette 1 j et 9 j, seule la première terminée : 50 % des actions, 10 % de la charge prévue portée par les actions terminées', () => {
    const items = recette();
    const m = computeProgressMeasures(withLoad, items, times(items));
    expect(m.done).toEqual([{ typeKey: 'action', label: 'Actions', total: 2, done: 1, cancelled: 0, open: 1, ratio: 0.5 }]);
    expect(m.unit).toBe('j');
    expect(m.scope).toBe('actions');
    expect(m.loadShare).toEqual({ status: 'ok', ratio: 0.1, doneLoad: 1, plannedLoad: 10 });
    // Aucun temps saisi : la charge réalisée vaut zéro, et l'absence de saisie est dite (jamais un « 0 j » muet).
    expect(m.actual).toEqual({ status: 'ok', value: 0, noTimes: true });
    // Reste : 0 pour la terminée, 9 calculé pour l'autre.
    expect(m.remaining).toEqual({ status: 'ok', value: 9, unknown: 0 });
    expect(m.notes).toEqual([]);
  });

  it('les quatre mesures restent distinctes : la part de la charge n’est pas le nombre, ni le réalisé, ni le reste', () => {
    const items = [...recette(), item('3', 'terminee', { charge: 30 })];
    const m = computeProgressMeasures(withLoad, items, times(items, [entry('2', '2026-11-16', 4)]));
    expect(m.done[0]!.ratio).toBeCloseTo(2 / 3);
    expect(m.loadShare).toEqual({ status: 'ok', ratio: 31 / 40, doneLoad: 31, plannedLoad: 40 });
    expect(m.actual).toEqual({ status: 'ok', value: 4, noTimes: false });
    expect(m.remaining).toEqual({ status: 'ok', value: 5, unknown: 0 });
  });
});

describe('mandat-l3-3 — la charge réalisée vient des saisies (L3.7-d) et n’est pas de l’avancement (S11-b)', () => {
  it('réalisé = somme des temps saisis ; saisir du temps ne fait avancer ni le nombre de terminés ni la part de la charge', () => {
    const items = recette();
    const before = computeProgressMeasures(withLoad, items, times(items));
    const after = computeProgressMeasures(withLoad, items, times(items, [entry('1', '2026-11-16', 1.5), entry('2', '2026-11-16', 2), entry('2', '2026-11-17', 1)]));
    expect(after.actual).toEqual({ status: 'ok', value: 4.5, noTimes: false });
    // 9 − 3 j saisis sur l'action ouverte.
    expect(after.remaining).toEqual({ status: 'ok', value: 6, unknown: 0 });
    expect(after.done).toEqual(before.done);
    expect(after.loadShare).toEqual(before.loadShare);
  });

  it('un temps saisi au-delà du prévu ne fait pas dépasser 100 % : la part ne lit que l’état terminé et la charge prévue', () => {
    const items = [item('1', 'a_faire', { charge: 1 })];
    const m = computeProgressMeasures(withLoad, items, times(items, [entry('1', '2026-11-16', 12)]));
    expect(m.loadShare).toEqual({ status: 'ok', ratio: 0, doneLoad: 0, plannedLoad: 1 });
    expect(m.actual).toEqual({ status: 'ok', value: 12, noTimes: false });
  });
});

describe('mandat-l3-3 — absence de données et unités différentes (L3.7-e)', () => {
  it('méthode qui ne suit pas la charge : le nombre de terminés reste, les trois mesures de charge sont non calculables, dites une fois', () => {
    const items = recette();
    const m = computeProgressMeasures(noLoad, items, { unit: null, configured: false, rows: [], totals: { planned: 0, actual: 0, remaining: 0 }, otherUnitEntries: 0, otherUnitEstimates: 0 });
    expect(m.done[0]).toMatchObject({ done: 1, total: 2, ratio: 0.5 });
    expect(m.unit).toBeNull();
    expect(m.loadShare).toEqual({ status: 'na', reason: WBS_NO_LOAD_TEXT });
    expect(m.actual).toEqual({ status: 'na', reason: WBS_NO_LOAD_TEXT });
    expect(m.remaining).toEqual({ status: 'na', reason: WBS_NO_LOAD_TEXT });
  });

  it('aucune charge prévue : part non calculable (jamais « 0 % »), éléments sans charge comptés à part', () => {
    const items = [item('1', 'terminee', {}), item('2', 'a_faire', {})];
    const m = computeProgressMeasures(withLoad, items, times(items));
    expect(m.loadShare).toEqual({ status: 'na', reason: MEASURE_NO_PLANNED_TEXT });
    expect(m.unloaded).toBe(2);
    // L'action ouverte sans prévu ni réestimation : reste inconnu, compté à part.
    expect(m.remaining).toEqual({ status: 'ok', value: 0, unknown: 1 });
    expect(m.notes).toContain('2 éléments sans charge prévue : hors de la part de la charge.');
    expect(m.notes).toContain(unknownRemainingText(1));
  });

  it('un élément sans charge prévue est hors de la part, et dit ; les autres gardent leur part', () => {
    const items = [...recette(), item('3', 'terminee', {})];
    const m = computeProgressMeasures(withLoad, items, times(items));
    expect(m.loadShare).toEqual({ status: 'ok', ratio: 0.1, doneLoad: 1, plannedLoad: 10 });
    expect(m.done[0]).toMatchObject({ done: 2, total: 3 });
    expect(m.unloaded).toBe(1);
    expect(m.notes).toEqual(['1 élément sans charge prévue : hors de la part de la charge.']);
  });

  it('temps et réestimations d’une autre unité : ni comptés ni convertis, et dits', () => {
    const items = recette();
    const m = computeProgressMeasures(
      withLoad,
      items,
      times(items, [entry('2', '2026-11-16', 2), entry('2', '2026-11-17', 8, 'h')], [{ itemId: '2', remaining: 3, unit: 'h', estimatedAt: '2026-11-18T08:00:00Z', estimatedBy: 'Paul' }]),
    );
    expect(m.actual).toEqual({ status: 'ok', value: 2, noTimes: false });
    // La réestimation en heures n'est pas appliquée : 9 − 2 calculé.
    expect(m.remaining).toEqual({ status: 'ok', value: 7, unknown: 0 });
    expect(m.notes).toEqual([otherUnitText(1, 'j'), otherUnitEstimatesText(1)]);
  });

  it('seuls des temps d’une autre unité : la charge réalisée ne se dit pas « aucun temps saisi »', () => {
    const items = recette();
    const m = computeProgressMeasures(withLoad, items, times(items, [entry('2', '2026-11-17', 8, 'h')]));
    expect(m.actual).toEqual({ status: 'ok', value: 0, noTimes: false });
    expect(m.notes).toEqual([otherUnitText(1, 'j')]);
  });

  it('temps d’une unité différente de la charge prévue : réalisé et reste non comparés, dits', () => {
    const items = recette();
    const m = computeProgressMeasures(withLoad, items, times(items, [entry('2', '2026-11-16', 3, 'h')], [], { ...workload, unit: 'h' }));
    expect(m.loadShare).toMatchObject({ status: 'ok', ratio: 0.1 });
    expect(m.actual).toEqual({ status: 'na', reason: measureUnitMismatchText('h', 'j') });
    expect(m.remaining).toEqual({ status: 'na', reason: measureUnitMismatchText('h', 'j') });
  });

  it('temps non lus (aucun tableau) : réalisé et reste non affichés, dits ; le nombre et la part restent', () => {
    const items = recette();
    const m = computeProgressMeasures(withLoad, items, null);
    expect(m.loadShare).toMatchObject({ status: 'ok', ratio: 0.1 });
    expect(m.actual).toEqual({ status: 'na', reason: MEASURE_TIMES_UNREAD_TEXT });
    expect(m.remaining).toEqual({ status: 'na', reason: MEASURE_TIMES_UNREAD_TEXT });
  });

  it('élément annulé et élément supprimé : hors du nombre et de la part', () => {
    const items = [...recette(), item('3', 'annulee', { charge: 50 }), item('4', 'terminee', { charge: 100 }, { deletedAt: '2026-11-01T00:00:00Z' })];
    const m = computeProgressMeasures(withLoad, items, times(items));
    expect(m.done[0]).toMatchObject({ total: 3, done: 1, cancelled: 1, ratio: 0.5 });
    expect(m.loadShare).toEqual({ status: 'ok', ratio: 0.1, doneLoad: 1, plannedLoad: 10 });
    // L'annulée n'a pas de reste (ni connu, ni inconnu) ; la supprimée n'est plus au tableau : aucune phrase.
    expect(m.remaining).toEqual({ status: 'ok', value: 9, unknown: 0 });
    expect(m.notes).toEqual([]);
  });

  it('projet sans élément suivi : aucune mesure de nombre, part non calculable', () => {
    const m = computeProgressMeasures(withLoad, [], times([]));
    expect(m.done).toEqual([]);
    expect(m.loadShare).toEqual({ status: 'na', reason: MEASURE_NO_PLANNED_TEXT });
    expect(m.actual).toEqual({ status: 'ok', value: 0, noTimes: true });
  });
});

describe('mandat-l3-3 — part de la charge au niveau du projet : règle unique des cumuls du découpage', () => {
  it('un parent qui porte sa propre charge n’est pas compté deux fois : seules les feuilles chargées comptent, et l’écart avec l’onglet « Temps » est dit', () => {
    const items = [item('P', 'en_cours', { charge: 50 }), item('1', 'terminee', { charge: 1 }, { parentId: 'P' }), item('2', 'a_faire', { charge: 9 }, { parentId: 'P' })];
    const m = computeProgressMeasures(withLoad, items, times(items));
    expect(m.loadShare).toEqual({ status: 'ok', ratio: 0.1, doneLoad: 1, plannedLoad: 10 });
    // L'onglet « Temps » additionne tous les éléments : 60 j prévus, reste 50 + 9 = 59 j. Les deux périmètres sont dits côte à côte.
    expect(m.remaining).toEqual({ status: 'ok', value: 59, unknown: 0 });
    expect(m.notes).toEqual([measureBasisText(10, 60, 'j')]);
    expect(measureBasisText(10, 60, 'j')).toBe(
      'La part se compte sur 10 j prévus (un parent dont des sous-éléments sont chargés compte pour eux, sans double compte) ; la rubrique « Temps » additionne les prévus de tous les éléments (60 j), et le reste à faire se lit sur ce total.',
    );
  });

  it('même base que l’onglet « Temps » : aucune phrase d’écart', () => {
    const items = recette();
    expect(computeProgressMeasures(withLoad, items, times(items)).notes).toEqual([]);
    // Temps non lus : rien à comparer, aucune phrase d'écart.
    expect(computeProgressMeasures(withLoad, items, null).notes).toEqual([]);
  });

  it('parent chargé dont les sous-éléments n’ont pas de charge : sa charge propre entre dans la part, comme une feuille (rien n’est perdu)', () => {
    // P (9 j, en cours) découpé en deux sous-actions non chargées ; B (1 j) terminée.
    const items = [
      item('P', 'en_cours', { charge: 9 }),
      item('P1', 'a_faire', {}, { parentId: 'P' }),
      item('P2', 'en_cours', {}, { parentId: 'P' }),
      item('B', 'terminee', { charge: 1 }),
    ];
    const m = computeProgressMeasures(withLoad, items, times(items));
    expect(m.loadShare).toEqual({ status: 'ok', ratio: 0.1, doneLoad: 1, plannedLoad: 10 });
    // Les sous-actions sont couvertes par la charge de leur parent : elles ne sont pas dites « hors de la part ».
    expect(m.unloaded).toBe(0);
    expect(m.remaining).toEqual({ status: 'ok', value: 9, unknown: 2 });
    expect(m.notes).toEqual([unknownRemainingText(2)]);
  });

  it('parent chargé terminé, sous-action ouverte sans charge, action ouverte de 1 j : 9 j sur 10 j', () => {
    const items = [item('P', 'terminee', { charge: 9 }), item('P1', 'a_faire', {}, { parentId: 'P' }), item('A', 'a_faire', { charge: 1 })];
    const m = computeProgressMeasures(withLoad, items, times(items));
    expect(m.loadShare).toEqual({ status: 'ok', ratio: 0.9, doneLoad: 9, plannedLoad: 10 });
    expect(m.unloaded).toBe(0);
    expect(m.remaining).toEqual({ status: 'ok', value: 1, unknown: 1 });
  });

  it('les cumuls par parent du découpage (BAO-2) ne changent pas : seule la base du projet prend la charge propre du parent', () => {
    const items = [
      item('G', 'a_faire', {}),
      item('P', 'en_cours', { charge: 9 }, { parentId: 'G' }),
      item('P1', 'a_faire', {}, { parentId: 'P' }),
      item('B', 'terminee', { charge: 1 }, { parentId: 'G' }),
    ];
    const r = computeWbsRollups(withLoad, buildWbsTree(items).roots);
    expect(r.byId.get('P')).toEqual({ childCount: 1, load: { sum: null, own: 9, differs: false }, dates: null, progress: { done: 0, total: 1, ratio: 0, weighted: null } });
    // Règle BAO-2 inchangée (voir bao2-cumuls) : charge cumulée 10, part pondérée sur les feuilles chargées seulement.
    expect(r.byId.get('G')).toEqual({ childCount: 2, load: { sum: 10, own: null, differs: false }, dates: null, progress: { done: 1, total: 2, ratio: 0.5, weighted: 1 } });
    expect(r.project).toEqual({ done: 1, total: 2, ratio: 0.5, weighted: 0.1, loadDone: 1, loadTotal: 10, unloaded: 0 });
  });

  it('charge prévue nulle : même règle que l’onglet « Temps » (« sans prévu »), comptée hors de la part et dite', () => {
    const items = [item('Z', 'a_faire', { charge: 0 }), item('B', 'terminee', { charge: 1 }), item('N', 'a_faire', { charge: -2 })];
    const m = computeProgressMeasures(withLoad, items, times(items));
    expect(m.loadShare).toEqual({ status: 'ok', ratio: 1, doneLoad: 1, plannedLoad: 1 });
    expect(m.unloaded).toBe(2);
    expect(m.notes).toEqual(['2 éléments sans charge prévue : hors de la part de la charge.', unknownRemainingText(2)]);
  });

  it('cumul du projet rendu par computeWbsRollups (même accumulation que pour un parent)', () => {
    const items = [
      item('L1', 'a_faire', { charge: 50 }),
      item('L2a', 'en_cours', { charge: 7 }, { parentId: 'L1' }),
      item('L3a', 'terminee', { charge: 3 }, { parentId: 'L2a' }),
      item('L3b', 'a_faire', { charge: 5 }, { parentId: 'L2a' }),
      item('L2b', 'a_faire', { charge: 2 }, { parentId: 'L1' }),
      item('L2c', 'en_cours', {}, { parentId: 'L1' }),
      item('R', 'terminee', { charge: 4 }),
    ];
    const r = computeWbsRollups(withLoad, buildWbsTree(items).roots);
    expect(r.project).toEqual({ done: 2, total: 5, ratio: 2 / 5, weighted: 7 / 14, loadDone: 7, loadTotal: 14, unloaded: 1 });
    // Sans configuration de charge : pas de part pondérée, aucun élément « sans charge » compté.
    expect(computeWbsRollups(noLoad, buildWbsTree(items).roots).project).toEqual({ done: 2, total: 5, ratio: 2 / 5, weighted: null, loadDone: 0, loadTotal: 0, unloaded: 0 });
  });
});
