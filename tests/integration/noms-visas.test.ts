/**
 * Visas : le visa attendu suit le renommage et la fusion d'une personne, et empêche son retrait. Un visa donné et un circuit clos gardent le nom
 * du jour.
 */
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { typesWithTrait } from '../../src/core/domain/method-model';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
let app: BackendApp;
let projectId: string;
let documentId: string;
let versions: { id: string; version: number }[];
beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Espace' });
  projectId = (await app.call('projects.create', { name: 'Portail', code: 'POR', methodKey: 'builtin.simple' })).id;
  const { method } = await app.call('projects.get', { id: projectId });
  documentId = (await app.call('documents.createPage', { projectId, typeKey: typesWithTrait(method.definition, 'document')[0]!.key, title: 'Cadrage' })).item.id;
  versions = (await app.call('documents.saveNativeVersion', { documentId, baseVersion: 1, blocks: [{ kind: 'text', text: 'Version 2' }] })).versions;
  for (const name of ['Nadia Benali', 'Thomas Girard']) await app.call('people.add', { name });
});
afterEach(() => env.cleanup());

const idOf = async (name: string) => (await app.call('people.list')).people.find((p) => p.name === name)!.id;
const rename = async (from: string, to: string) => app.call('people.rename', { id: await idOf(from), name: to });
const open = async (version: number, inTurn = false) =>
  (await app.call('docReview.open', { documentId, versionId: versions.find((v) => v.version === version)!.id, version, reviewers: ['Nadia Benali', 'Thomas Girard'].map((name) => ({ accountId: null, name })), ...(inTurn ? { inTurn } : {}) })).circuits[0]!;
const circuit = async () => (await app.call('docReview.list', { documentId })).circuits[0]!;
const give = (reviewerId: string) => app.call('docReview.inscribeVisa', { reviewerId, verdict: 'favorable', source: 'Courriel' });

describe('visa attendu : la personne suit sa fiche', () => {
  it('renommée : le circuit, le tour et les visas attendus disent le nouveau nom', async () => {
    await open(1, true);
    await rename('Nadia Benali', 'Nadia Roussel');
    expect((await circuit()).reviewers.map((r) => [r.name, r.waitsFor])).toEqual([['Nadia Roussel', undefined], ['Thomas Girard', 'Nadia Roussel']]);
    expect(await app.call('docReview.pending', { projectId })).toMatchObject([{ waiting: ['Nadia Roussel'] }]);
    const [event] = app.requireSession().db.all<{ entity_id: string; data: string }>("SELECT entity_id, data FROM events WHERE action = 'docReview.reviewerRenamed'");
    expect(event!.entity_id).toBe(documentId);
    // Le visa donné ensuite, puis un second renommage : il garde le nom du jour où il a été donné.
    await give((await circuit()).reviewers[0]!.id);
    await rename('Nadia Roussel', 'Nadia Martin');
    expect((await circuit()).reviewers.map((r) => r.name)).toEqual(['Nadia Roussel', 'Thomas Girard']);
  });

  it('fusionnée avec un autre relecteur du circuit : un seul visa est attendu', async () => {
    await open(1);
    await app.call('people.merge', { keep: 'Thomas Girard', absorb: 'Nadia Benali', confirmed: true });
    expect((await circuit()).reviewers.map((r) => [r.name, r.verdict])).toEqual([['Thomas Girard', null]]);
  });

  it('fusionnée après son visa : les deux lignes restent, le visa donné ne disparaît pas', async () => {
    const c = await open(1);
    await give(c.reviewers[0]!.id);
    await app.call('people.merge', { keep: 'Thomas Girard', absorb: 'Nadia Benali', confirmed: true });
    expect((await circuit()).reviewers.map((r) => [r.name, r.verdict])).toEqual([['Nadia Benali', 'favorable'], ['Thomas Girard', null]]);
  });

  it('nouvelle version après un renommage : les mêmes relecteurs, sous leur nom d’aujourd’hui', async () => {
    const c = await open(1);
    await give(c.reviewers[0]!.id);
    await rename('Nadia Benali', 'Nadia Roussel');
    const { circuits } = await app.call('docReview.renew', { circuitId: c.id, versionId: versions.find((v) => v.version === 2)!.id, version: 2 });
    expect(circuits.map((x) => x.reviewers.map((r) => r.name))).toEqual([['Nadia Roussel', 'Thomas Girard'], ['Nadia Benali', 'Thomas Girard']]);
  });

  it('retrait refusé tant que son visa est attendu, permis quand il est donné ou le circuit clos', async () => {
    const c = await open(1);
    const [nadia, thomas] = [await idOf('Nadia Benali'), await idOf('Thomas Girard')];
    await expect(app.call('people.remove', { id: nadia })).rejects.toMatchObject({ code: 'VALIDATION', message: expect.stringContaining('citée dans 1 visa attendu') });
    await give(c.reviewers[0]!.id);
    await app.call('people.remove', { id: nadia });
    await app.call('docReview.close', { circuitId: c.id });
    await app.call('people.remove', { id: thomas });
    expect((await circuit()).reviewers.map((r) => r.name)).toEqual(['Nadia Benali', 'Thomas Girard']);
  });
});
