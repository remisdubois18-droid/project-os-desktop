/** D-594 — visas : faire viser une nouvelle version par les mêmes relecteurs, et voir ceux qui manquent dans tout le projet. */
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
const save = async (baseVersion: number) => (await app.call('documents.saveNativeVersion', { documentId, baseVersion, blocks: [{ kind: 'text', text: `Version ${baseVersion + 1}` }] })).versions;
const open = (version: number, dueOn?: string) =>
  app.call('docReview.open', { documentId, versionId: versions.find((v) => v.version === version)!.id, version, reviewers: [{ accountId: null, name: 'Alix' }, { accountId: null, name: 'Sacha' }], ...(dueOn ? { dueOn } : {}) });
const renew = (circuitId: string, version: number, versionId = versions.find((v) => v.version === version)?.id ?? 'inconnue') => app.call('docReview.renew', { circuitId, versionId, version });

beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
  projectId = (await app.call('projects.create', { name: 'Portail', code: 'POR', methodKey: 'builtin.simple' })).id;
  const { method } = await app.call('projects.get', { id: projectId });
  documentId = (await app.call('documents.createPage', { projectId, typeKey: typesWithTrait(method.definition, 'document')[0]!.key, title: 'Cadrage' })).item.id;
  versions = await save(1);
});
afterEach(() => env.cleanup());

describe('D-594 — visas', () => {
  it('nouvelle version : l’ancien circuit est clos avec ses visas, le nouveau repart sans aucun', async () => {
    const [first] = (await open(1)).circuits;
    await app.call('docReview.inscribeVisa', { reviewerId: first!.reviewers[0]!.id, verdict: 'favorable', source: 'Courriel' });
    const { circuits } = await renew(first!.id, 2);
    expect(circuits.map((c) => [c.version, c.state, c.reviewers.map((r) => [r.name, r.verdict])])).toEqual([
      [2, 'open', [['Alix', null], ['Sacha', null]]],
      [1, 'closed', [['Alix', 'favorable'], ['Sacha', null]]],
    ]);
    // Depuis un circuit déjà clos aussi.
    versions = await save(2);
    await app.call('docReview.close', { circuitId: circuits[0]!.id });
    expect((await renew(circuits[0]!.id, 3)).circuits.map((c) => c.state)).toEqual(['open', 'closed', 'closed']);
  });

  it('refus : rien n’est clos si le nouveau circuit ne peut pas s’ouvrir', async () => {
    const [first] = (await open(1)).circuits;
    await expect(renew(first!.id, 1)).rejects.toMatchObject({ code: 'VALIDATION' });
    await expect(renew(first!.id, 9)).rejects.toMatchObject({ code: 'VALIDATION' });
    await expect(renew(first!.id, 2, versions.find((v) => v.version === 1)!.id)).rejects.toMatchObject({ code: 'VALIDATION' });
    expect((await app.call('docReview.list', { documentId })).circuits).toMatchObject([{ id: first!.id, state: 'open' }]);
    // Un ancien circuit ne ferme pas celui qui est ouvert.
    const next = (await renew(first!.id, 2)).circuits[0]!;
    versions = await save(2);
    await expect(renew(next.id, 1)).rejects.toMatchObject({ code: 'VALIDATION', message: expect.stringContaining('plus ancienne') });
    await expect(renew(first!.id, 3)).rejects.toMatchObject({ code: 'VALIDATION' });
    expect((await app.call('docReview.list', { documentId })).circuits[0]).toMatchObject({ id: next.id, state: 'open' });
  });

  it('l’un après l’autre : chacun à son tour, gardé pour la version suivante (D-610)', async () => {
    const reviewers = ['Alix', 'Sacha', 'Noa'].map((name) => ({ accountId: null, name }));
    const [c] = (await app.call('docReview.open', { documentId, versionId: versions.find((v) => v.version === 1)!.id, version: 1, reviewers, inTurn: true })).circuits;
    const state = async () => (await app.call('docReview.list', { documentId })).circuits[0]!.reviewers.map((r) => [r.name, r.canInscribe, r.waitsFor]);
    expect(await state()).toEqual([['Alix', true, undefined], ['Sacha', false, 'Alix'], ['Noa', false, 'Alix']]);
    const give = (k: number, verdict: 'favorable' | 'unfavorable') => app.call('docReview.inscribeVisa', { reviewerId: c!.reviewers[k]!.id, verdict, reason: 'Vu', source: 'Courriel' });
    await expect(give(1, 'favorable')).rejects.toMatchObject({ code: 'VALIDATION', message: expect.stringContaining('celui d’Alix vient d’abord') });
    await give(0, 'unfavorable');
    expect(await state()).toEqual([['Alix', false, undefined], ['Sacha', true, undefined], ['Noa', false, 'Sacha']]);
    expect(await app.call('docReview.pending', { projectId })).toMatchObject([{ given: 1, total: 3, waiting: ['Sacha'] }]);
    const [next] = (await renew(c!.id, 2)).circuits;
    expect(next).toMatchObject({ version: 2, inTurn: true });
    expect(next!.reviewers.map((r) => r.waitsFor)).toEqual([undefined, 'Alix', 'Alix']);
    // Un circuit clos n'attend plus personne.
    expect((await app.call('docReview.close', { circuitId: next!.id })).circuits[0]!.reviewers.map((r) => r.waitsFor)).toEqual([undefined, undefined, undefined]);
  });

  it('document supprimé : ses visas ne sont plus attendus', async () => {
    await open(2);
    expect(await app.call('docReview.pending', { projectId })).toHaveLength(1);
    const item = await app.call('items.get', { id: documentId });
    await app.call('items.delete', { id: documentId, rev: item.rev });
    expect(await app.call('docReview.pending', { projectId })).toEqual([]);
  });

  it('visas attendus du projet : ce qui manque, puis plus rien', async () => {
    expect(await app.call('docReview.pending', { projectId })).toEqual([]);
    const [c] = (await open(2, '2026-01-15')).circuits;
    await app.call('docReview.inscribeVisa', { reviewerId: c!.reviewers[0]!.id, verdict: 'favorable', source: 'Courriel' });
    expect(await app.call('docReview.pending', { projectId })).toEqual([{ documentId, circuitId: c!.id, version: 2, given: 1, total: 2, reserves: 0, unfavorable: 0, waiting: ['Sacha'], dueOn: '2026-01-15' }]);
    await app.call('docReview.inscribeVisa', { reviewerId: c!.reviewers[1]!.id, verdict: 'favorable_with_reserves', reason: 'À préciser', source: 'Réunion' });
    expect(await app.call('docReview.pending', { projectId })).toEqual([]);
  });
});
