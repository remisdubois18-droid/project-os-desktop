/**
 * BAO-19, étape 1 — contrôle du bloc `modules.agile` à la publication (module backend sans méthode d'API), par l'API réelle :
 * `methods.validate` montre le problème avec son chemin, `methods.publish` refuse, un bloc valide se publie, une méthode sans bloc
 * se publie comme avant, l'import d'un fichier de méthode passe la barre « zéro bloquant ».
 */
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { iterationsCourtes_2_0_0 } from '../../src/core/methods/library/iterations-courtes-2.0.0';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
let app: BackendApp;

const GOOD = { sprintType: 'sprint', items: [{ typeKey: 'histoire', pointsField: 'estimation', sprintField: 'sprint' }], unit: 'points', velocityWindow: 3 };
const BAD = { ...GOOD, items: [{ typeKey: 'histoire', pointsField: 'valeur', sprintField: 'sprint' }] };

beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
  await app.call('methods.importDefinition', { definition: structuredClone(iterationsCourtes_2_0_0) });
});
afterEach(() => env.cleanup());

async function draftWith(block: unknown | undefined, key: string): Promise<{ key: string; version: string; definition: MethodDefinition }> {
  const draft = await app.call('methods.createDraft', { from: { key: 'pret.iterations_courtes', version: '2.0.0' }, key, name: `Essai ${key}` });
  const definition: MethodDefinition = { ...draft.definition, modules: { ...(draft.definition.modules ?? {}) } };
  if (block === undefined) delete definition.modules!.agile;
  else definition.modules!.agile = block;
  if (Object.keys(definition.modules!).length === 0) delete definition.modules;
  await app.call('methods.updateDraft', { key: draft.key, version: draft.version, definition });
  return { key: draft.key, version: draft.version, definition };
}

describe('publication d’une méthode portant un bloc modules.agile', () => {
  it('bloc faux : « Vérifier » montre le problème avec son chemin, la publication est refusée', async () => {
    const d = await draftWith(BAD, 'essai.faux');
    const { issues } = await app.call('methods.validate', { definition: d.definition });
    expect(issues).toEqual(expect.arrayContaining([expect.objectContaining({ path: 'modules.agile.items.0.pointsField' })]));
    await expect(app.call('methods.publish', { key: d.key, version: d.version })).rejects.toMatchObject({ code: 'VALIDATION' });
    const got = await app.call('methods.get', { key: d.key, version: d.version });
    expect(got.status).toBe('draft');
  });

  it('bloc valide : aucun problème, la méthode se publie et garde son bloc', async () => {
    const d = await draftWith(GOOD, 'essai.bon');
    expect((await app.call('methods.validate', { definition: d.definition })).issues.filter((i) => i.path?.startsWith('modules.agile'))).toEqual([]);
    await app.call('methods.publish', { key: d.key, version: d.version });
    const got = await app.call('methods.get', { key: d.key, version: d.version });
    expect(got.status).toBe('published');
    expect(got.definition.modules?.agile).toEqual(GOOD);
  });

  it('méthode sans bloc : se publie comme avant', async () => {
    const d = await draftWith(undefined, 'essai.sans');
    await app.call('methods.publish', { key: d.key, version: d.version });
    expect((await app.call('methods.get', { key: d.key, version: d.version })).status).toBe('published');
  });

  // Constat (tête de `claude/scr-integration`) : l'import d'un fichier de méthode passe la barre « zéro bloquant » (SM-04,
  // `barIssues`), qui comprend les blocs de modules : un bloc faux y est refusé, pas seulement signalé. Le relais du fichier du
  // projet et le rejeu restent souples : une méthode publiée peut donc tout de même porter un bloc faux (voir bao19-config).
  it('import d’un fichier de méthode au bloc faux : refusé avec le chemin du problème ; bloc valide : importé tel quel', async () => {
    const orig = structuredClone(iterationsCourtes_2_0_0);
    const bad = { ...orig, key: 'essai.importe', modules: { ...orig.modules, agile: BAD } } as MethodDefinition;
    const err = await app.call('methods.importDefinition', { definition: bad }).catch((e: unknown) => e);
    expect(err).toMatchObject({ code: 'VALIDATION' });
    expect(JSON.stringify(err)).toContain('modules.agile.items.0.pointsField');
    const good = { ...orig, key: 'essai.importe', modules: { ...orig.modules, agile: GOOD } } as MethodDefinition;
    await app.call('methods.importDefinition', { definition: good });
    expect((await app.call('methods.get', { key: 'essai.importe', version: good.version })).definition.modules?.agile).toEqual(GOOD);
  });
});
