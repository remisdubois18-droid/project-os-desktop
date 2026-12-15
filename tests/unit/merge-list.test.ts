/** D-345 (US-052) : règles pures de la génération depuis une liste (`core/documents/merge-list.ts`). */
import { describe, expect, it } from 'vitest';
import type { Binding } from '../../src/core/contracts/api/documents';
import { documentsMergeParams } from '../../src/core/contracts/api/documents-merge';
import { applyMergedValues, MERGE_EMPTY_REASON, MERGE_REPORT_KEY, mergeRowValues, mergeTitle, planMerge, storedMerge } from '../../src/core/documents/merge-list';
import { autoBind } from '../../src/core/documents/auto-bindings';
import { LIST_COLUMN_LABEL, LIST_COLUMN_SOURCE, type BuiltModel } from '../../src/core/documents/sources';

const slots = [
  { slot: 'Nom', kind: 'scalar' },
  { slot: 'Code_postal', kind: 'scalar' },
  { slot: 'projet', kind: 'scalar' },
  { slot: 'Ville', kind: 'scalar' },
  { slot: 'actions', kind: 'list' },
] as const;
const bindings = [
  { slot: 'Nom', kind: 'scalar', source: LIST_COLUMN_SOURCE, label: LIST_COLUMN_LABEL },
  { slot: 'projet', kind: 'scalar', source: 'project.name', label: 'Projet — Nom' },
] as Binding[];

describe('planMerge', () => {
  it('relie par le nom (casse, accents, espaces), dans l’ordre des colonnes ; une liste du modèle n’est jamais remplie', () => {
    const plan = planMerge(['VILLE', 'nom', 'Code postal', 'Téléphone', 'actions', 'Nom'], slots, bindings);
    expect(plan.matches).toEqual([
      { column: 'VILLE', index: 0, slot: 'Ville', replaces: null },
      { column: 'nom', index: 1, slot: 'Nom', replaces: null },
      { column: 'Code postal', index: 2, slot: 'Code_postal', replaces: null },
    ]);
    expect(plan.ignoredColumns).toEqual(['Téléphone', 'actions', 'Nom']);
    expect(plan.slotsLeft).toEqual([{ slot: 'projet', bound: 'Projet — Nom' }]);
  });
  it('colonne du nom d’un emplacement relié à une donnée : dite « à la place de »', () => {
    expect(planMerge(['Projet'], slots, bindings).matches).toEqual([{ column: 'Projet', index: 0, slot: 'projet', replaces: 'Projet — Nom' }]);
  });
});

describe('valeurs et titre d’une ligne', () => {
  const plan = planMerge(['Nom', 'Ville'], slots, bindings);
  it('cellules manquantes → texte vide', () => {
    expect(mergeRowValues(['Durand'], plan)).toEqual({ Nom: 'Durand', Ville: '' });
  });
  it('titre : nom du modèle et valeur choisie, numéro de ligne si vide, 500 signes au plus', () => {
    expect(mergeTitle('Courrier', ['  Jean   Durand '], 0, 2)).toBe('Courrier — Jean Durand');
    expect(mergeTitle('Courrier', [''], 0, 7)).toBe('Courrier — ligne 7');
    expect(mergeTitle('C', ['x'.repeat(600)], 0, 2)).toHaveLength(500);
  });
});

describe('applyMergedValues', () => {
  const built: BuiltModel = {
    model: { scalars: { Nom: { text: null, label: LIST_COLUMN_LABEL }, projet: { text: 'Refonte', label: 'Projet — Nom' } }, lists: {} },
    values: { projet: { text: 'Refonte', raw: 'Refonte', source: 'project.name', provenance: 'p', itemId: null, label: 'Projet — Nom', reason: null } },
    rows: {},
    missing: [{ slot: 'Nom', rowKey: null, column: null, label: 'Nom', reason: 'Remplie par « Générer depuis une liste »' }],
  };
  it('remplit les emplacements simples nommés (reliés ou non), retire la valeur de référence remplacée, signale la cellule vide', () => {
    const out = applyMergedValues(built, slots, { list: 'l.xlsx', line: 3, values: { Nom: 'Durand', projet: 'Autre', Ville: ' ', inconnu: 'x' } });
    expect(out.model.scalars.Nom!.text).toBe('Durand');
    expect(out.model.scalars.projet!.text).toBe('Autre');
    expect(out.model.scalars.Ville).toEqual({ text: null, label: 'Ville (liste « l.xlsx », ligne 3)' });
    expect(out.model.scalars.inconnu).toBeUndefined();
    expect(out.values).toEqual({});
    expect(out.missing).toEqual([{ slot: 'Ville', rowKey: null, column: null, label: 'Ville (liste « l.xlsx », ligne 3)', reason: MERGE_EMPTY_REASON }]);
    // Cellule vide d'une colonne qui remplace une donnée reliée : la donnée du projet est gardée.
    const kept = applyMergedValues(built, slots, { list: 'l.xlsx', line: 4, values: { projet: '' } }, bindings);
    expect(kept.model.scalars.projet!.text).toBe('Refonte');
    expect(kept.values.projet).toBeDefined();
    // Le modèle d'origine n'est pas modifié.
    expect(built.model.scalars.Nom!.text).toBeNull();
  });
});

describe('valeurs rangées', () => {
  it('relues telles quelles ; forme inattendue → aucune', () => {
    const v = { list: 'l.csv', line: 2, values: { Nom: 'A' } };
    expect(storedMerge({ [MERGE_REPORT_KEY]: v })).toEqual(v);
    expect(storedMerge(null)).toBeNull();
    expect(storedMerge({ [MERGE_REPORT_KEY]: { list: 'l', line: 2, values: { Nom: 3 } } })).toBeNull();
    expect(storedMerge({ [MERGE_REPORT_KEY]: { list: 'l', line: '2', values: {} } })).toBeNull();
  });
});

describe('source « Colonne de la liste »', () => {
  it('jamais reliée par le nom', () => {
    const r = autoBind([{ slot: 'Colonne', kind: 'scalar' }], [], [{ source: LIST_COLUMN_SOURCE, label: LIST_COLUMN_LABEL }]);
    expect(r.linked).toEqual([]);
  });
});

describe('contrat', () => {
  const ok = { projectId: 'p1', templateId: 't1', title: 'T', merge: { list: 'l.xlsx', line: 2, values: { Nom: 'x' } } };
  it('nom de fichier seulement, nom d’emplacement valide', () => {
    expect(documentsMergeParams['documents.generateMerged'].safeParse(ok).success).toBe(true);
    expect(documentsMergeParams['documents.generateMerged'].safeParse({ ...ok, merge: { ...ok.merge, list: '/tmp/l.xlsx' } }).success).toBe(false);
    expect(documentsMergeParams['documents.generateMerged'].safeParse({ ...ok, merge: { ...ok.merge, values: { '1abc': 'x' } } }).success).toBe(false);
  });
});
