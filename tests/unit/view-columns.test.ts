/**
 * Colonnes calculées par un module dans les vues génériques (écarts EC-09, EC-16) : catalogue déduit de la méthode,
 * validation des vues, niveau de risque identique à celui du registre, signal « à examiner » unique pour l'encart et
 * la colonne, conservation des colonnes à l'édition dans le Studio.
 */
import { describe, expect, it } from 'vitest';
import type { Item } from '../../src/core/contracts/entities';
import { MethodDefinitionSchema, type MethodDefinition, type ViewDef } from '../../src/core/contracts/method';
import { DOCUMENT_REVIEW_COLUMN, documentReviewCell, documentReviewSignal } from '../../src/core/documents/columns';
import { withRecommendedDocuments } from '../../src/core/documents/recommended';
import { applyFormulas } from '../../src/core/domain/expressions';
import { validateMethodDefinition } from '../../src/core/domain/method-validation';
import { isModuleColumn, moduleColumns, moduleColumnsFor } from '../../src/core/domain/view-columns';
import { simpleMethod_1_3_0 as simpleMethod } from '../../src/core/methods/builtin';
import { computeRiskRegister, resolveRisksConfig, withRecommendedRisks } from '../../src/core/risks';
import { RISK_LEVEL_COLUMN, riskLevelCells } from '../../src/core/risks/columns';
import { removeTypeField } from '../../src/core/studio/editing';

const base: MethodDefinition = { ...simpleMethod, key: 'test.colonnes', version: '1.0.0' };
const withRisks = withRecommendedRisks(base);
const riskType = withRisks.objectTypes.find((t) => t.key === 'risque')!;

const view = (v: Partial<ViewDef>): ViewDef => ({ key: 'registre', label: 'Registre', kind: 'list', typeKeys: ['risque'], ...v });
const withView = (def: MethodDefinition, v: ViewDef): MethodDefinition => ({ ...def, views: [...def.views, v] });

let seq = 0;
function risk(fields: Record<string, string>, state = 'identifie'): Item {
  seq++;
  return {
    id: `id-${seq}`,
    projectId: 'p',
    typeKey: 'risque',
    ref: `RQ-${seq}`,
    title: `Risque ${seq}`,
    state,
    fields: applyFormulas(riskType.fields, fields),
    phase: null,
    origin: { kind: 'manual' },
    rev: 1,
    createdAt: '2026-01-01T00:00:00Z',
    createdBy: 't',
    updatedAt: '2026-01-01T00:00:00Z',
    updatedBy: 't',
    deletedAt: null,
  } as Item;
}

describe('catalogue des colonnes calculées', () => {
  it('rien sans module configuré ; « Niveau de risque » pour les types de risque configurés ; « À examiner » pour les types documentaires', () => {
    expect(moduleColumns(base)).toEqual([]);
    expect(moduleColumns(withRisks)).toEqual([expect.objectContaining({ key: RISK_LEVEL_COLUMN, module: 'risks', label: 'Niveau de risque', typeKeys: ['risque'] })]);
    const both = withRecommendedDocuments(withRisks);
    const docTypes = both.objectTypes.filter((t) => t.traits?.includes('document')).map((t) => t.key);
    expect(docTypes.length).toBeGreaterThan(0);
    expect(moduleColumns(both).map((c) => [c.key, c.typeKeys])).toEqual([
      [RISK_LEVEL_COLUMN, ['risque']],
      [DOCUMENT_REVIEW_COLUMN, docTypes],
    ]);
    expect(moduleColumnsFor(both, ['action'])).toEqual([]);
    expect(moduleColumnsFor(both, ['action', 'risque']).map((c) => c.key)).toEqual([RISK_LEVEL_COLUMN]);
  });

  it('bloc Risques invalide : aucune colonne proposée (pas de niveau inventé)', () => {
    const broken: MethodDefinition = { ...withRisks, modules: { risks: { types: [], levels: [] } } };
    expect(resolveRisksConfig(broken).config).toBeNull();
    expect(moduleColumns(broken)).toEqual([]);
  });

  it('clés : `module.colonne` reconnue, formes invalides refusées par le contrat', () => {
    expect(isModuleColumn('risks.level')).toBe(true);
    expect(isModuleColumn('titre')).toBe(false);
    expect(isModuleColumn('a.b.c')).toBe(false);
    const parse = (columns: string[]) => MethodDefinitionSchema.safeParse(withView(withRisks, view({ columns }))).success;
    expect(parse(['ref', 'title', 'risks.level'])).toBe(true);
    expect(parse(['Risks.Level'])).toBe(false);
    expect(parse(['risks.level.x'])).toBe(false);
    expect(parse(['.level'])).toBe(false);
  });
});

describe('validation d’une vue qui affiche une colonne calculée', () => {
  it('acceptée pour un type concerné ; refusée pour un type non concerné, un module non configuré ou inconnu', () => {
    expect(validateMethodDefinition(withView(withRisks, view({ columns: ['ref', 'title', 'risks.level', 'probabilite'] }))).ok).toBe(true);
    const messages = (def: MethodDefinition) => {
      const r = validateMethodDefinition(def);
      return r.ok ? [] : r.issues.map((i) => i.message);
    };
    expect(messages(withView(withRisks, view({ key: 'actions', label: 'Actions', typeKeys: ['action'], columns: ['title', 'risks.level'] })))).toContain(
      'La colonne « Niveau de risque » ne concerne aucun type affiché par la vue « Actions ».',
    );
    expect(messages(withView(base, view({ typeKeys: ['action'], columns: ['title', 'risks.level'] })))).toEqual([
      expect.stringContaining('Colonne calculée indisponible : risks.level'),
    ]);
    expect(messages(withView(withRisks, view({ columns: ['title', 'inconnu.valeur'] })))).toEqual([expect.stringContaining('Colonne calculée indisponible : inconnu.valeur')]);
  });

  it('Studio : retirer un champ conserve les colonnes calculées et la colonne « phase »', () => {
    const def = withView(withRisks, view({ columns: ['ref', 'phase', 'risks.level', 'description'] }));
    const next = removeTypeField(def, 'risque', 'description');
    expect(next.views.find((v) => v.key === 'registre')!.columns).toEqual(['ref', 'phase', 'risks.level']);
  });
});

describe('valeurs : règle du module, sans copie', () => {
  it('niveau identique à celui du registre (tous états), « Non coté » sans cotation, couleur de la méthode', () => {
    const items = [
      risk({ probabilite: 'probable', impact: 'fort' }),
      risk({ probabilite: 'possible', impact: 'modere' }, 'clos'),
      risk({ probabilite: 'quasi_certain', impact: 'critique' }),
      risk({ probabilite: 'rare' }),
    ];
    const cells = riskLevelCells(withRisks, items);
    const register = computeRiskRegister(withRisks, resolveRisksConfig(withRisks), items, { typeKey: 'risque', scope: 'all' });
    for (const row of register.rows) {
      if (row.level) expect(cells[row.id]).toMatchObject({ text: row.level.label, sort: row.score, color: row.level.color });
    }
    expect(Object.keys(cells).sort()).toEqual(items.map((i) => i.id).sort());
    expect(cells[items[0]!.id]).toMatchObject({ text: 'Élevé', sort: 9, detail: 'Criticité 9' });
    expect(cells[items[1]!.id]).toMatchObject({ text: 'Moyen', sort: 4 });
    expect(cells[items[2]!.id]).toMatchObject({ text: 'Critique', sort: 16 });
    expect(cells[items[3]!.id]).toMatchObject({ text: 'Non coté', sort: null, color: null });
    // Méthode sans module Risques : aucune valeur.
    expect(riskLevelCells(base, items)).toEqual({});
  });

  it('signal « à examiner » : version postérieure à la version validée, fichier modifié hors application, sinon rien', () => {
    const awaiting = { awaitingReview: true, workingCopy: 'unchanged' as const, currentVersion: 2, stateLabel: 'Validée' };
    expect(documentReviewSignal(awaiting)).toEqual({ text: 'Version 2 à examiner', detail: 'version 2 postérieure à la version au statut « Validée »' });
    expect(documentReviewCell(awaiting)).toEqual({
      text: 'Version 2 à examiner',
      sort: 'Version 2 à examiner',
      tone: 'warning',
      color: null,
      detail: 'Version 2 postérieure à la version au statut « Validée ».',
    });
    expect(documentReviewCell({ awaitingReview: false, workingCopy: 'modified', currentVersion: 1, stateLabel: 'Brouillon' })).toMatchObject({
      text: 'Modifié hors application',
      tone: 'warning',
    });
    expect(documentReviewCell({ awaitingReview: false, workingCopy: 'unchanged', currentVersion: 1, stateLabel: 'Brouillon' })).toBeNull();
    expect(documentReviewCell({ awaitingReview: false, workingCopy: 'missing', currentVersion: 1, stateLabel: 'Brouillon' })).toBeNull();
  });
});
