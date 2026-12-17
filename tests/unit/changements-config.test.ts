/** BAO-15, étape 1 : bloc `modules.changes` (validation, cohérence avec la méthode, résolution). */
import { describe, expect, it } from 'vitest';
import { resolveChangesConfig, validateChangesBlock, validateChangesConfig } from '../../src/core/changes';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { validateMethodDefinition } from '../../src/core/domain/method-validation';
import { phasesMethod } from '../../src/core/methods/builtin';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

// D-386 (FUN-N19) : la Méthode par phases 1.9.0 porte le bloc ; la base d'essai le retire pour partir d'un « bloc absent ».
const { changes: _changes, ...modulesWithoutChanges } = phasesMethod.modules ?? {};
const base: MethodDefinition = { ...phasesMethod, key: 'test.changements', version: '1.0.0', modules: modulesWithoutChanges };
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

  it('aucune ligne budgétaire dans le bloc (propriété inconnue refusée) : le type de ligne vient de la configuration du budget', () => {
    expect(validateChangesConfig({ ...BLOCK, budgetTypeKey: 'ligne' }).issues).toEqual([{ path: 'modules.changes', message: expect.stringContaining('budgetTypeKey') }]);
  });

  it('étape 4 (D-274, R8) : seule l’aide du report au budget lit la configuration du budget (zone BAO-8) ; `budgetTypeKey` nulle part', () => {
    // Ancienne attente (étapes 1 à 3) : aucun fichier des deux dossiers ne contient `finance/config` ni `resolveFinanceConfig`.
    // Nouvelle attente : seul `src/renderer/features/changes/report-budget.ts` (aperçu du report au budget et devise de l'onglet) les contient.
    const READER = join('src/renderer/features/changes', 'report-budget.ts');
    const files = [...readdirSync('src/core/changes').map((f) => join('src/core/changes', f)), ...readdirSync('src/renderer/features/changes').map((f) => join('src/renderer/features/changes', f))];
    expect(files.filter((f) => /budgetTypeKey/.test(readFileSync(f, 'utf8')))).toEqual([]);
    expect(files.filter((f) => /finance\/config|resolveFinanceConfig/.test(readFileSync(f, 'utf8')))).toEqual([READER]);
  });

  it('variante du module : définition illisible refusée', () => {
    expect(validateChangesBlock(BLOCK, { nimporte: 'quoi' })).toEqual([{ path: 'definition', message: 'La définition de méthode fournie est invalide.' }]);
    expect(validateChangesBlock(BLOCK, base)).toEqual([]);
  });
});
