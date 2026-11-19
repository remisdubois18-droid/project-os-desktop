/**
 * BAO-2 (D-259), étape 2 — cumuls du découpage (UC-18, en lecture) : charge, dates, avancement de chaque parent ; annulés et
 * supprimés hors des cumuls ; sans configuration de charge, pas de cumul de charge et une phrase. Valeurs écrites à la main.
 * Méthode : `simpleMethod` 1.3.0 avec la charge recommandée (`charge`, unité « j ») ; dates par les rôles `debut` et
 * `echeance` (`planningSpan`).
 */
import { describe, expect, it } from 'vitest';
import type { FieldValues, Item } from '../../src/core/contracts/entities';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { withRecommendedFinance } from '../../src/core/finance';
import { simpleMethod_1_3_0 as simpleMethod } from '../../src/core/methods/builtin';
import { computeWbsRollups, WBS_NO_LOAD_TEXT } from '../../src/core/domain/wbs-rollup';
import { buildWbsTree } from '../../src/core/domain/wbs-tree';

const withLoad: MethodDefinition = withRecommendedFinance({ ...simpleMethod, key: 'test.bao2', version: '1.0.0' });
const noLoad: MethodDefinition = { ...simpleMethod, key: 'test.bao2-sans', version: '1.0.0' };

const item = (id: string, parentId: string | null, state: string, fields: FieldValues, deletedAt: string | null = null): Item =>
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
    deletedAt,
    ...(parentId ? { parentId } : {}),
  }) as Item;

/**
 * L1 (charge propre 50, du 1er au 10 mars)
 * ├─ L2a (charge propre 7, sans date)
 * │  ├─ L3a terminée, 3 j, 2 → 5 mars
 * │  ├─ L3b à faire, 5 j, 4 → 20 mars
 * │  └─ L3c ANNULÉE, 10 j, toute l'année (hors cumul)
 * ├─ L2b à faire, 2 j, sans date
 * ├─ L2c en cours, sans charge, 20 février → 3 mars
 * └─ L2d SUPPRIMÉE, 100 j (hors cumul)
 */
const items: Item[] = [
  item('L1', null, 'a_faire', { charge: 50, debut: '2026-03-01', echeance: '2026-03-10' }),
  item('L2a', 'L1', 'en_cours', { charge: 7 }),
  item('L3a', 'L2a', 'terminee', { charge: 3, debut: '2026-03-02', echeance: '2026-03-05' }),
  item('L3b', 'L2a', 'a_faire', { charge: 5, debut: '2026-03-04', echeance: '2026-03-20' }),
  item('L3c', 'L2a', 'annulee', { charge: 10, debut: '2026-01-01', echeance: '2026-12-31' }),
  item('L2b', 'L1', 'a_faire', { charge: 2 }),
  item('L2c', 'L1', 'en_cours', { debut: '2026-02-20', echeance: '2026-03-03' }),
  item('L2d', 'L1', 'a_faire', { charge: 100 }, '2026-03-01T00:00:00Z'),
];

describe('BAO-2 — cumuls', () => {
  it('chaîne de trois niveaux, frère annulé, feuille supprimée, feuille sans date, feuille sans charge, valeur propre du parent', () => {
    const r = computeWbsRollups(withLoad, buildWbsTree(items).roots);
    expect(r.loadUnit).toBe('j');
    expect(r.loadNote).toBeNull();
    expect([...r.byId.keys()].sort()).toEqual(['L1', 'L2a']);
    expect(r.byId.get('L2a')).toEqual({
      childCount: 2,
      load: { sum: 8, own: 7, differs: true },
      dates: { start: '2026-03-02', end: '2026-03-20', ownOutside: false },
      progress: { done: 1, total: 2, ratio: 0.5, weighted: 3 / 8 },
    });
    expect(r.byId.get('L1')).toEqual({
      childCount: 3,
      load: { sum: 10, own: 50, differs: true },
      dates: { start: '2026-02-20', end: '2026-03-20', ownOutside: true },
      progress: { done: 1, total: 4, ratio: 0.25, weighted: 3 / 10 },
    });
  });

  it('valeur propre égale à la somme, dates propres qui couvrent : aucun drapeau ; parent sans sous-élément compté', () => {
    const r = computeWbsRollups(
      withLoad,
      buildWbsTree([
        item('P', null, 'a_faire', { charge: 4, debut: '2026-01-01', echeance: '2026-12-31' }),
        item('E', 'P', 'terminee', { charge: 4, debut: '2026-05-01', echeance: '2026-05-02' }),
        item('Q', null, 'a_faire', { charge: 9 }),
        item('X', 'Q', 'annulee', { charge: 1 }),
      ]).roots,
    );
    expect(r.byId.get('P')).toEqual({
      childCount: 1,
      load: { sum: 4, own: 4, differs: false },
      dates: { start: '2026-05-01', end: '2026-05-02', ownOutside: false },
      progress: { done: 1, total: 1, ratio: 1, weighted: 1 },
    });
    expect(r.byId.get('Q')).toEqual({ childCount: 0, load: { sum: null, own: 9, differs: false }, dates: null, progress: { done: 0, total: 0, ratio: null, weighted: null } });
  });

  it('dates propres qui commencent assez tôt mais finissent trop tôt : drapeau', () => {
    const r = computeWbsRollups(
      withLoad,
      buildWbsTree([item('P', null, 'a_faire', { debut: '2026-02-01', echeance: '2026-03-10' }), item('E', 'P', 'a_faire', { debut: '2026-02-20', echeance: '2026-03-20' })]).roots,
    );
    expect(r.byId.get('P')!.dates).toEqual({ start: '2026-02-20', end: '2026-03-20', ownOutside: true });
  });

  it('sous-élément intermédiaire dont les enfants n’ont ni charge ni dates : il apporte sa valeur et ses dates propres', () => {
    const r = computeWbsRollups(
      withLoad,
      buildWbsTree([
        item('T', null, 'a_faire', {}),
        item('I', 'T', 'a_faire', { charge: 3, debut: '2026-03-05', echeance: '2026-03-10' }),
        item('F', 'I', 'a_faire', {}),
        item('S', 'T', 'terminee', { charge: 2, debut: '2026-03-02', echeance: '2026-03-04' }),
      ]).roots,
    );
    expect(r.byId.get('I')).toEqual({ childCount: 1, load: { sum: null, own: 3, differs: false }, dates: null, progress: { done: 0, total: 1, ratio: 0, weighted: null } });
    expect(r.byId.get('T')).toEqual({
      childCount: 2,
      load: { sum: 5, own: null, differs: false },
      dates: { start: '2026-03-02', end: '2026-03-10', ownOutside: false },
      progress: { done: 1, total: 2, ratio: 0.5, weighted: 1 },
    });
  });

  it('un parent annulé reste hors du cumul de son propre parent ; ses sous-éléments vivants comptent pour lui', () => {
    const r = computeWbsRollups(
      withLoad,
      buildWbsTree([item('R', null, 'a_faire', {}), item('M', 'R', 'annulee', {}), item('F', 'M', 'terminee', { charge: 6 }), item('G', 'R', 'a_faire', { charge: 1 })]).roots,
    );
    expect(r.byId.get('M')!.progress).toEqual({ done: 1, total: 1, ratio: 1, weighted: 1 });
    expect(r.byId.get('R')).toMatchObject({ childCount: 1, load: { sum: 1 }, progress: { done: 0, total: 1, ratio: 0 } });
  });

  it('sans configuration de charge : pas de cumul de charge, une phrase ; dates et avancement inchangés', () => {
    const r = computeWbsRollups(noLoad, buildWbsTree(items).roots);
    expect(r.loadUnit).toBeNull();
    expect(r.loadNote).toBe(WBS_NO_LOAD_TEXT);
    expect(WBS_NO_LOAD_TEXT).toBe('La méthode ne suit pas la charge : pas de cumul de charge.');
    expect(r.byId.get('L1')).toEqual({
      childCount: 3,
      load: null,
      dates: { start: '2026-02-20', end: '2026-03-20', ownOutside: true },
      progress: { done: 1, total: 4, ratio: 0.25, weighted: null },
    });
  });
});
