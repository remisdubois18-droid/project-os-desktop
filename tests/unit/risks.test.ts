/** Module Risques (UC-17) : configuration, cotation, niveaux, cases de la matrice, cohérence registre/matrice. */
import { describe, expect, it } from 'vitest';
import type { Item } from '../../src/core/contracts/entities';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { applyFormulas } from '../../src/core/domain/expressions';
import { validateMethodDefinition } from '../../src/core/domain/method-validation';
// Base sans module configuré : la méthode simple 1.3.0 (la 1.4.0 intègre la configuration recommandée).
import { simpleMethod_1_3_0 as simpleMethod } from '../../src/core/methods/builtin';
import {
  RECOMMENDED_RISKS_BLOCK,
  computeRiskRegister,
  levelOf,
  resolveRisksConfig,
  validateRisksConfig,
  withRecommendedRisks,
} from '../../src/core/risks';

const def: MethodDefinition = withRecommendedRisks({ ...simpleMethod, key: 'test.risques', version: '1.0.0' });
const riskType = def.objectTypes.find((t) => t.key === 'risque')!;

let seq = 0;
function risk(fields: Record<string, string | null>, state = 'identifie', extra: Partial<Item> = {}): Item {
  seq++;
  const values = applyFormulas(riskType.fields, Object.fromEntries(Object.entries(fields).filter(([, v]) => v !== null)) as Record<string, string>);
  return {
    id: `id-${seq}`,
    projectId: 'p',
    typeKey: 'risque',
    ref: `RQ-${seq}`,
    title: `Risque ${seq}`,
    state,
    fields: values,
    provenance: { kind: 'manual' },
    rev: 1,
    createdAt: '2026-01-01T00:00:00Z',
    createdBy: 't',
    updatedAt: '2026-01-01T00:00:00Z',
    updatedBy: 't',
    deletedAt: null,
    ...extra,
  } as Item;
}

describe('configuration recommandée', () => {
  it('produit une méthode valide et un bloc cohérent', () => {
    const v = validateMethodDefinition(def);
    expect(v.issues).toEqual([]);
    expect(resolveRisksConfig(def)).toEqual({ config: RECOMMENDED_RISKS_BLOCK, source: 'method', issues: [] });
  });

  it('ne remplace pas un élément existant', () => {
    const again = withRecommendedRisks(def);
    expect(again.objectTypes.filter((t) => t.key === 'risque')).toHaveLength(1);
    expect(again.workflows.filter((w) => w.key === 'risque')).toHaveLength(1);
  });

  it('calcule la criticité par la formule du noyau', () => {
    expect(risk({ probabilite: 'probable', impact: 'critique' }).fields.criticite).toBe(12);
    expect(risk({ probabilite: 'probable' }).fields.criticite).toBeUndefined();
  });
});

describe('validation du bloc modules.risks', () => {
  it('sans bloc : module non configuré, sans problème', () => {
    expect(resolveRisksConfig(simpleMethod)).toEqual({ config: null, source: 'none', issues: [] });
  });

  it('refuse un bloc mal formé avec des chemins précis', () => {
    const r = validateRisksConfig({ types: [], levels: [{ key: 'X', label: '', min: 'a' }] });
    expect(r.config).toBeNull();
    expect(r.issues.map((i) => i.path)).toEqual(expect.arrayContaining(['modules.risks.types', 'modules.risks.levels.0.key', 'modules.risks.levels.0.min']));
  });

  it('refuse seuils non croissants, doublons et champs identiques', () => {
    const r = validateRisksConfig({
      types: [
        { typeKey: 'risque', probabilityField: 'impact', impactField: 'impact' },
        { typeKey: 'risque', probabilityField: 'probabilite', impactField: 'impact' },
      ],
      levels: [
        { key: 'a', label: 'A', min: 5 },
        { key: 'a', label: 'B', min: 5 },
      ],
    });
    expect(r.issues.map((i) => i.message)).toEqual([
      'La probabilité et l’impact doivent être deux champs distincts.',
      'Type de risque configuré deux fois : risque.',
      'Niveau en double : a.',
      'Les seuils doivent être strictement croissants (« B » : 5 ≤ 5).',
    ]);
  });

  it('vérifie les types et champs désignés dans la méthode', () => {
    const r = validateRisksConfig(
      {
        types: [
          { typeKey: 'action', probabilityField: 'priorite', impactField: 'description', scoreField: 'priorite', treatmentFields: ['inconnu'] },
          { typeKey: 'absent', probabilityField: 'a', impactField: 'b' },
        ],
        levels: [{ key: 'n', label: 'N', min: 0 }],
      },
      def,
    );
    expect(r.issues.map((i) => i.message)).toEqual([
      'Le type « Action » doit porter l’usage « Risque (module Risques : matrice et registre) ».',
      'Impact : le champ « Description » doit être de type enum (actuellement longtext).',
      'Criticité : le champ « Priorité » doit être de type number (actuellement enum).',
      'Traitement : champ « inconnu » inconnu dans le type « Action ».',
      'Type d’élément inconnu : absent.',
    ]);
    // Un bloc invalide est signalé par la configuration résolue.
    const broken = { ...def, modules: { risks: { types: [{ typeKey: 'absent', probabilityField: 'a', impactField: 'b' }], levels: [{ key: 'n', label: 'N', min: 0 }] } } };
    const state = resolveRisksConfig(broken);
    expect(state.config).toBeNull();
    expect(state.source).toBe('method');
    expect(state.issues).toHaveLength(1);
  });
});

describe('niveaux', () => {
  const levels = RECOMMENDED_RISKS_BLOCK.levels;
  it('prend le niveau le plus élevé atteint', () => {
    expect(levelOf(levels, 1)?.key).toBe('faible');
    expect(levelOf(levels, 3)?.key).toBe('faible');
    expect(levelOf(levels, 4)?.key).toBe('moyen');
    expect(levelOf(levels, 12)?.key).toBe('critique');
    expect(levelOf(levels, 16)?.key).toBe('critique');
  });
  it('aucun niveau sous le premier seuil ou sans criticité', () => {
    expect(levelOf(levels, 0)).toBeNull();
    expect(levelOf(levels, null)).toBeNull();
  });
});

describe('registre et matrice', () => {
  const state = resolveRisksConfig(def);
  const items = [
    risk({ probabilite: 'probable', impact: 'critique', strategie: 'reduire', proprietaire: 'Alice' }, 'en_traitement'), // 12
    risk({ probabilite: 'rare', impact: 'faible' }), // 1
    risk({ probabilite: 'probable', impact: 'critique' }), // 12, même case que le premier
    risk({ probabilite: 'possible' }), // non coté
    risk({ probabilite: 'quasi_certain', impact: 'critique' }, 'clos'), // fermé
    risk({ probabilite: 'quasi_certain', impact: 'fort' }, 'identifie', { deletedAt: '2026-01-02T00:00:00Z' }), // supprimé
    { ...risk({}), typeKey: 'action', ref: 'A-1' }, // autre type
  ];

  it('le registre liste les risques ouverts triés par criticité, avec niveau, traitement et propriétaire', () => {
    const r = computeRiskRegister(def, state, items);
    expect(r.configured).toBe(true);
    expect(r.rows.map((x) => [x.ref, x.score, x.level?.label ?? null])).toEqual([
      ['RQ-1', 12, 'Critique'],
      ['RQ-3', 12, 'Critique'],
      ['RQ-2', 1, 'Faible'],
      ['RQ-4', null, null],
    ]);
    expect(r.rows[0]).toMatchObject({ owner: 'Alice', stateLabel: 'En traitement', probability: { label: 'Probable', rank: 3 }, impact: { label: 'Critique', rank: 4 } });
    expect(r.rows[0]!.treatment).toEqual([
      { key: 'strategie', label: 'Stratégie de traitement', value: 'Réduire' },
      { key: 'plan_traitement', label: 'Plan de traitement', value: '' },
      { key: 'echeance_traitement', label: 'Échéance du traitement', value: '' },
    ]);
    expect(r.scoreLabel).toBe('Criticité');
    expect(r.ownerLabel).toBe('Propriétaire');
  });

  it('la matrice a une case par combinaison, colorée et étiquetée par la formule', () => {
    const m = computeRiskRegister(def, state, items).matrix!;
    expect(m.probabilities.map((p) => p.key)).toEqual(['rare', 'possible', 'probable', 'quasi_certain']);
    expect(m.cells).toHaveLength(16);
    const cell = (p: string, i: string) => m.cells.find((c) => c.probability === p && c.impact === i)!;
    expect(cell('probable', 'critique')).toMatchObject({ score: 12, level: { label: 'Critique', color: '#b91c1c' }, itemIds: ['id-1', 'id-3'] });
    expect(cell('rare', 'faible')).toMatchObject({ score: 1, level: { key: 'faible' }, itemIds: ['id-2'] });
    expect(cell('possible', 'modere')).toMatchObject({ score: 4, level: { key: 'moyen' }, itemIds: [] });
    expect(m.unratedIds).toEqual(['id-4']);
  });

  it('registre et matrice portent sur les mêmes risques (même sélection, mêmes identifiants)', () => {
    for (const scope of ['open', 'all'] as const) {
      const r = computeRiskRegister(def, state, items, { scope });
      const inMatrix = [...r.matrix!.cells.flatMap((c) => c.itemIds), ...r.matrix!.unratedIds].sort();
      expect(inMatrix).toEqual(r.rows.map((x) => x.id).sort());
    }
    expect(computeRiskRegister(def, state, items, { scope: 'all' }).rows.map((x) => x.ref)).toContain('RQ-5');
  });

  it('sans formule de criticité : produit des rangs ; avec champ saisi sans formule : cases non colorées', () => {
    const noScore = { ...state, config: { ...state.config!, types: [{ ...state.config!.types[0]!, scoreField: undefined }] } };
    const r = computeRiskRegister(def, noScore, items);
    expect(r.rows.find((x) => x.ref === 'RQ-2')!.score).toBe(1);
    expect(r.matrix!.cells.find((c) => c.probability === 'quasi_certain' && c.impact === 'critique')!.score).toBe(16);
    expect(r.explanations[0]).toContain('rang de « Probabilité » × rang de « Impact »');

    const manual = structuredClone(def);
    delete manual.objectTypes.find((t) => t.key === 'risque')!.fields.find((f) => f.key === 'criticite')!.formula;
    const r2 = computeRiskRegister(manual, resolveRisksConfig(manual), [risk({ probabilite: 'rare', impact: 'faible' })]);
    expect(r2.matrix!.cells.every((c) => c.level === null)).toBe(true);
    expect(r2.explanations[0]).toContain('valeur saisie');
  });

  it('non configuré : registre vide et explication claire', () => {
    const r = computeRiskRegister(simpleMethod, resolveRisksConfig(simpleMethod), items);
    expect(r).toMatchObject({ configured: false, rows: [], matrix: null });
    expect(r.explanations[0]).toBe('La méthode de ce projet ne suit pas de risques.');
  });
});

describe('configuration recommandée sur toutes les méthodes fournies', () => {
  it('reste valide combinée à la configuration Finance', async () => {
    const { BUILTIN_METHODS } = await import('../../src/core/methods/builtin');
    const { withRecommendedFinance } = await import('../../src/core/finance');
    for (const m of BUILTIN_METHODS) {
      const d = withRecommendedRisks(withRecommendedFinance({ ...m, key: `test.${m.key.replace(/\W/g, '_')}`, version: '9.0.0' }));
      expect(validateMethodDefinition(d).issues, `${m.key} ${m.version}`).toEqual([]);
      expect(resolveRisksConfig(d).issues).toEqual([]);
    }
  });
});

describe('relance 2 : échelle modifiée sans mettre à jour la formule', () => {
  it('signale les cases et risques cotés sans criticité calculable au lieu de les laisser « non classés » en silence', () => {
    const d = structuredClone(def);
    const t = d.objectTypes.find((x) => x.key === 'risque')!;
    t.fields.find((f) => f.key === 'probabilite')!.options!.push({ key: 'exceptionnel', label: 'Exceptionnel' });
    const r0 = risk({ probabilite: 'probable', impact: 'fort' });
    const bad = { ...r0, id: 'bad', ref: 'RQ-99', fields: applyFormulas(t.fields, { probabilite: 'exceptionnel', impact: 'fort' }) };
    const reg = computeRiskRegister(d, resolveRisksConfig(d), [bad]);
    expect(reg.rows[0]).toMatchObject({ rated: true, score: null, level: null });
    expect(reg.issues).toEqual([
      {
        path: 'modules.risks.types.0.scoreField',
        message:
          'La formule de « Criticité » ne donne aucune valeur pour 4 cases de la matrice (ex. « Exceptionnel » × « Faible ») : vérifiez qu’elle couvre toutes les options de « Probabilité » et « Impact ».',
      },
      { path: 'rows.RQ-99', message: 'RQ-99 est coté mais sa criticité n’est pas calculable : il n’a pas de niveau.' },
    ]);
    expect(reg.configured).toBe(true);
  });
});
