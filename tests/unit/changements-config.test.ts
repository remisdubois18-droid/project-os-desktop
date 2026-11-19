/** BAO-15, étape 1 : bloc `modules.changes` (validation, cohérence avec la méthode, résolution). */
import { describe, expect, it } from 'vitest';
import { resolveChangesConfig, validateChangesBlock, validateChangesConfig } from '../../src/core/changes';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { validateMethodDefinition } from '../../src/core/domain/method-validation';
import { phasesMethod } from '../../src/core/methods/builtin';
import { withRecommendedFinance } from '../../src/core/finance/recommended';

const base: MethodDefinition = { ...phasesMethod, key: 'test.changements', version: '1.0.0' };
const BLOCK = { types: [{ typeKey: 'changement', delayField: 'impact_delai', costField: 'impact_cout' }] };
const withBlock = (block: unknown, def: MethodDefinition = base): MethodDefinition => ({ ...def, modules: { ...(def.modules ?? {}), changes: block } });

describe('bloc modules.changes', () => {
  it('bloc valide : configuration résolue telle quelle, méthode valide', () => {
    const def = withBlock(BLOCK);
    expect(validateMethodDefinition(def).issues).toEqual([]);
    expect(resolveChangesConfig(def)).toEqual({ config: BLOCK, source: 'method', issues: [] });
  });

  it('bloc absent : non réglé, sans problème', () => {
    expect(resolveChangesConfig(base)).toEqual({ config: null, source: 'none', issues: [] });
  });

  it('structure : liste vide, propriété inconnue, clé invalide → problème avec son chemin', () => {
    expect(validateChangesConfig({ types: [] }).issues.map((i) => i.path)).toEqual(['modules.changes.types']);
    expect(validateChangesConfig({ types: [{ typeKey: 'changement', seuil: 3 }] }).issues[0]!.path).toBe('modules.changes.types.0');
    expect(validateChangesConfig({ types: [{ typeKey: 'Changement' }] }).issues[0]!.path).toBe('modules.changes.types.0.typeKey');
  });

  it('type inconnu, type sans trait change, champ inconnu, champ non nombre, type en double', () => {
    const issues = validateChangesConfig(
      {
        types: [
          { typeKey: 'inconnu' },
          { typeKey: 'action', delayField: 'impact_delai' },
          { typeKey: 'changement', delayField: 'absent', costField: 'description' },
          { typeKey: 'changement' },
        ],
      },
      base,
    ).issues;
    expect(issues).toEqual([
      { path: 'modules.changes.types.3.typeKey', message: 'Type de demande de changement réglé deux fois : changement.' },
      { path: 'modules.changes.types.0.typeKey', message: 'Type d’élément inconnu : inconnu.' },
      { path: 'modules.changes.types.1.typeKey', message: expect.stringContaining('doit porter l’usage « Demande de changement') },
      { path: 'modules.changes.types.1.delayField', message: expect.stringContaining('champ « impact_delai » inconnu') },
      { path: 'modules.changes.types.2.delayField', message: 'Impact sur le délai : champ « absent » inconnu dans le type « Demande de changement ».' },
      { path: 'modules.changes.types.2.costField', message: 'Impact sur le coût : le champ « Changement demandé » doit être de type number (actuellement longtext).' },
    ]);
    expect(resolveChangesConfig(withBlock({ types: [{ typeKey: 'inconnu' }] }, base))).toMatchObject({ config: null, source: 'method', issues: [{ path: 'modules.changes.types.0.typeKey' }] });
  });

  it('ligne budgétaire : type inconnu, sans trait cost, absent du budget, puis accepté', () => {
    const p = (key: string) => validateChangesConfig({ ...BLOCK, budgetTypeKey: key }, base).issues.map((i) => i.message);
    expect(p('inconnu')).toEqual(['Type de ligne budgétaire inconnu : inconnu.']);
    expect(p('action')[0]).toContain('doit porter l’usage « Ligne budgétaire');
    const fin = withRecommendedFinance(base);
    const costType = fin.objectTypes.find((t) => t.traits.includes('cost'))!;
    expect(validateChangesConfig({ ...BLOCK, budgetTypeKey: costType.key }, fin).issues).toEqual([]);
    const noBudget: MethodDefinition = { ...fin, modules: {} };
    expect(validateChangesConfig({ ...BLOCK, budgetTypeKey: costType.key }, noBudget).issues[0]!.message).toContain('n’est pas réglé dans le budget');
  });

  it('variante du module : définition illisible refusée', () => {
    expect(validateChangesBlock(BLOCK, { nimporte: 'quoi' })).toEqual([{ path: 'definition', message: 'La définition de méthode fournie est invalide.' }]);
    expect(validateChangesBlock(BLOCK, base)).toEqual([]);
  });
});
