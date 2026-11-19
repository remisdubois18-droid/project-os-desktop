/**
 * BAO-22 (D-259), étape 2 — calcul pur de Pareto et comptage depuis les éléments. Valeurs attendues **écrites à la main**
 * (jamais recalculées par la fonction essayée).
 */
import { describe, expect, it } from 'vitest';
import { computePareto, countableFields, countParetoFromItems, paretoCountProblem } from '../../src/core/analyses/pareto';
import { parseAnalysisData } from '../../src/core/analyses/model';
import type { Item } from '../../src/core/contracts/entities';
import type { MethodDefinition } from '../../src/core/contracts/method';

describe('computePareto', () => {
  it('tri décroissant, part, part cumulée, repère des 80 %', () => {
    const r = computePareto([
      { label: 'Livraison', count: 10 },
      { label: 'Qualité', count: 50 },
      { label: 'Délais', count: 25 },
      { label: 'Prix', count: 15 },
    ]);
    expect(r.total).toBe(100);
    expect(r.rows.map((x) => [x.rank, x.label, x.count, x.share, x.cumulative, x.sharePercent, x.cumulativePercent, x.vital])).toEqual([
      [1, 'Qualité', 50, 0.5, 0.5, 50, 50, true],
      [2, 'Délais', 25, 0.25, 0.75, 25, 75, true],
      [3, 'Prix', 15, 0.15, 0.9, 15, 90, true],
      [4, 'Livraison', 10, 0.1, 1, 10, 100, false],
    ]);
    expect(r.vitalCount).toBe(3);
  });

  it('80 % atteint exactement : la ligne qui l’atteint est la dernière du repère', () => {
    const r = computePareto([
      { label: 'A', count: 60 },
      { label: 'B', count: 20 },
      { label: 'C', count: 20 },
    ]);
    expect(r.rows.map((x) => x.vital)).toEqual([true, true, false]);
    expect(r.vitalCount).toBe(2);
    // B et C à égalité : ordre de saisie gardé, les deux le disent ; A ne l'est pas.
    expect(r.rows.map((x) => [x.label, x.tied])).toEqual([
      ['A', false],
      ['B', true],
      ['C', true],
    ]);
  });

  it('égalité en tête : ordre de saisie gardé ; arrondi au dixième', () => {
    const r = computePareto([
      { label: 'Y', count: 1 },
      { label: 'X', count: 1 },
      { label: 'Z', count: 1 },
    ]);
    expect(r.rows.map((x) => x.label)).toEqual(['Y', 'X', 'Z']);
    expect(r.rows.map((x) => x.tied)).toEqual([true, true, true]);
    expect(r.rows.map((x) => x.sharePercent)).toEqual([33.3, 33.3, 33.3]);
    expect(r.rows.map((x) => x.cumulativePercent)).toEqual([33.3, 66.7, 100]);
    // 1/3 < 4/5, 2/3 < 4/5, 3/3 ≥ 4/5 : les trois lignes forment le repère.
    expect(r.vitalCount).toBe(3);
  });

  it('total nul : aucune part, aucun repère ; liste vide : rien', () => {
    const r = computePareto([
      { label: 'A', count: 0 },
      { label: 'B', count: 0 },
    ]);
    expect(r.total).toBe(0);
    expect(r.rows.map((x) => [x.share, x.cumulative, x.sharePercent, x.cumulativePercent, x.vital])).toEqual([
      [null, null, null, null, false],
      [null, null, null, null, false],
    ]);
    expect(r.vitalCount).toBe(0);
    expect(computePareto([])).toEqual({ rows: [], total: 0, vitalCount: 0 });
  });

  it('une seule catégorie : 100 %, dans le repère', () => {
    expect(computePareto([{ label: 'Seule', count: 7 }]).rows[0]).toMatchObject({ share: 1, cumulativePercent: 100, vital: true, tied: false });
  });
});

const METHOD = {
  objectTypes: [
    {
      key: 'action',
      label: 'Action',
      pluralLabel: 'Actions',
      refPrefix: 'A',
      traits: ['action'],
      fields: [
        { key: 'titre_libre', label: 'Note', type: 'text' },
        { key: 'priorite', label: 'Priorité', type: 'enum', options: [{ key: 'haute', label: 'Haute' }, { key: 'normale', label: 'Normale' }, { key: 'basse', label: 'Basse' }] },
      ],
    },
    { key: 'risque', label: 'Risque', pluralLabel: 'Risques', refPrefix: 'R', traits: ['risk'], fields: [{ key: 'gravite', label: 'Gravité', type: 'enum', options: [{ key: 'g', label: 'Grave' }] }] },
  ],
} as unknown as MethodDefinition;

let n = 0;
const item = (typeKey: string, fields: Record<string, unknown>, extra: Partial<Item> = {}): Item =>
  ({ id: `i${++n}`, projectId: 'p', typeKey, ref: `A-${n}`, title: `T${n}`, state: null, fields, phase: null, deletedAt: null, ...extra }) as Item;

describe('countParetoFromItems', () => {
  it('compte par option dans l’ordre de la méthode ; « Sans valeur » à part ; corbeille et archivées écartées ; autre type ignoré', () => {
    const archived = item('action', { priorite: 'haute' });
    const items = [
      item('action', { priorite: 'normale' }),
      item('action', { priorite: 'haute' }),
      item('action', { priorite: 'normale' }),
      item('action', { priorite: 'normale' }),
      item('action', {}),
      item('action', { priorite: null }),
      item('action', { priorite: 'ancienne' }),
      item('action', { priorite: 'haute' }, { deletedAt: '2026-11-19T08:00:00.000Z' }),
      archived,
      item('risque', { gravite: 'g' }),
    ];
    const r = countParetoFromItems(METHOD, items, 'action', 'priorite', new Set([archived.id]), '2026-11-19T10:00:00.000Z')!;
    expect(r.categories).toEqual([
      { label: 'Haute', count: 1 },
      { label: 'Normale', count: 3 },
      { label: 'ancienne', count: 1 },
      { label: 'Sans valeur', count: 2 },
    ]);
    expect([r.counted, r.ignored, r.withoutValue]).toEqual([7, 2, 2]);
    expect(r.source).toEqual({ typeKey: 'action', typeLabel: 'Actions', fieldKey: 'priorite', fieldLabel: 'Priorité', countedAt: '2026-11-19T10:00:00.000Z' });
    // Le résultat est accepté tel quel par le schéma strict de la Pareto.
    expect(parseAnalysisData('pareto', { source: r.source, categories: r.categories }).ok).toBe(true);
  });

  it('relance 1 : une valeur hors méthode écrite « Sans valeur » reste distincte des champs vides', () => {
    const items = [item('action', { priorite: 'Sans valeur' }), item('action', { priorite: 'sans valeur' }), item('action', {}), item('action', { priorite: 'haute' })];
    const r = countParetoFromItems(METHOD, items, 'action', 'priorite', new Set(), 'x')!;
    expect(r.categories).toEqual([
      { label: 'Haute', count: 1 },
      { label: 'Sans valeur', count: 2 },
      { label: 'Sans valeur (champ vide)', count: 1 },
    ]);
    expect(r.withoutValue).toBe(1);
    expect(parseAnalysisData('pareto', { source: r.source, categories: r.categories }).ok).toBe(true);
  });

  it('relance 1 : plus de 50 catégories comptées : dit tout de suite, rien n’est regroupé', () => {
    const options = Array.from({ length: 60 }, (_, i) => ({ key: `o${i}`, label: `Option ${i}` }));
    const big = { objectTypes: [{ ...METHOD.objectTypes[0]!, fields: [{ key: 'f', label: 'Champ', type: 'enum', options }] }] } as unknown as MethodDefinition;
    const many = countParetoFromItems(big, options.map((o) => item('action', { f: o.key })), 'action', 'f', new Set(), 'x')!;
    expect(many.categories).toHaveLength(60);
    expect(paretoCountProblem(many)).toBe(
      'Ce champ donne 60 catégories ; une Pareto en garde 50 au plus. Le comptage n’est pas recopié : choisissez un autre champ, ou saisissez les catégories à la main.',
    );
    // 60 options, dont 50 seulement ont un élément : catégories à zéro non rendues, comptage accepté.
    const fifty = countParetoFromItems(big, options.slice(0, 50).map((o) => item('action', { f: o.key })), 'action', 'f', new Set(), 'x')!;
    expect(fifty.categories).toHaveLength(50);
    expect(paretoCountProblem(fifty)).toBeNull();
    expect(parseAnalysisData('pareto', { source: fifty.source, categories: fifty.categories }).ok).toBe(true);
  });

  it('type ou champ inconnu, ou champ sans options : rien', () => {
    expect(countParetoFromItems(METHOD, [], 'inconnu', 'priorite', new Set(), 'x')).toBeNull();
    expect(countParetoFromItems(METHOD, [], 'action', 'inconnu', new Set(), 'x')).toBeNull();
    expect(countParetoFromItems(METHOD, [], 'action', 'titre_libre', new Set(), 'x')).toBeNull();
  });

  it('champs comptables : les champs à options seulement, dans l’ordre de la méthode', () => {
    expect(countableFields(METHOD)).toEqual([
      { typeKey: 'action', typeLabel: 'Actions', fieldKey: 'priorite', fieldLabel: 'Priorité' },
      { typeKey: 'risque', typeLabel: 'Risques', fieldKey: 'gravite', fieldLabel: 'Gravité' },
    ]);
  });
});

describe('schémas stricts de l’étape 2', () => {
  const refused = (kind: 'pareto' | 'ishikawa', data: unknown) => {
    const v = parseAnalysisData(kind, data);
    expect(v.ok).toBe(false);
    return v.ok ? '' : v.message;
  };
  it('Pareto : nombre entier positif, libellés distincts, 50 catégories au plus', () => {
    expect(refused('pareto', { source: null, categories: [{ label: 'A', count: -1 }] })).toBe('Pareto : un nombre est un entier de 0 à 1 000 000 000.');
    expect(refused('pareto', { source: null, categories: [{ label: 'A', count: 1.5 }] })).toBe('Pareto : un nombre est un entier de 0 à 1 000 000 000.');
    expect(refused('pareto', { source: null, categories: [{ label: 'Retard', count: 1 }, { label: ' retard ', count: 2 }] })).toBe(
      'Pareto : la catégorie « retard » est écrite deux fois ; regroupez-la en une seule ligne.',
    );
    expect(refused('pareto', { source: null, categories: Array.from({ length: 51 }, (_, i) => ({ label: `C${i}`, count: 1 })) })).toBe('Pareto : 50 catégories au plus.');
    // Relance 1 : l'origine d'un comptage partiel porte `partial: true`, jamais `false`.
    const src = { typeKey: 'action', typeLabel: 'Actions', fieldKey: 'priorite', fieldLabel: 'Priorité', countedAt: '2026-11-19T10:00:00.000Z' };
    expect(parseAnalysisData('pareto', { source: { ...src, partial: true }, categories: [] }).ok).toBe(true);
    expect(refused('pareto', { source: { ...src, partial: false }, categories: [] })).toBe('Pareto : origine du comptage illisible.');
    expect(refused('pareto', { source: null, categories: [{ label: '  ', count: 1 }] })).toBe('Pareto, catégorie : une ligne vide n’est pas gardée ; écrivez un texte ou retirez la ligne.');
  });
  it('Ishikawa : familles distinctes, 12 au plus, 50 causes au plus par famille ; effet borné', () => {
    expect(refused('ishikawa', { effect: 'E', families: [{ label: 'Milieu', causes: [] }, { label: 'MILIEU', causes: [] }] })).toBe('Ishikawa : la famille « MILIEU » est écrite deux fois.');
    expect(refused('ishikawa', { effect: 'E', families: Array.from({ length: 13 }, (_, i) => ({ label: `F${i}`, causes: [] })) })).toBe('Ishikawa : 12 familles au plus.');
    expect(refused('ishikawa', { effect: 'E', families: [{ label: 'F', causes: Array.from({ length: 51 }, (_, i) => `c${i}`) }] })).toBe('Ishikawa : 50 causes au plus par famille.');
    expect(refused('ishikawa', { effect: 'x'.repeat(501), families: [] })).toBe('Ishikawa : l’effet compte 500 signes au plus.');
  });
});
