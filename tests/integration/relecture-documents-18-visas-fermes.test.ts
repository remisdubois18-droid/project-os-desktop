/**
 * Relecture de la version 2, documents-18 et documents-21 : un projet clos, archivé ou rendu, ou un document supprimé, n'offre aucun geste
 * de visa et dit pourquoi ; les visas attendus restent comptés, avec les avis défavorables et avec réserves.
 */
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { typesWithTrait } from '../../src/core/domain/method-model';
import { testEnv, type TestEnv } from '../helpers/backend';
import { call, relayKit, type RelayKit } from './f3-montage';
import { marieWorks, sql } from './f3-retour-montage';

const CLOSED = 'Ce projet n’est plus actif : ses visas sont en lecture seule.';

describe('visas d’un document qui ne se modifie plus', () => {
  let env: TestEnv;
  let app: BackendApp;
  let projectId: string;
  let documentId: string;
  const list = () => app.call('docReview.list', { documentId });
  const gestures = async () => (await list()).circuits[0]!.reviewers.map((r) => [r.name, r.canInscribe, r.canChange]);
  const project = async () => (await app.call('projects.get', { id: projectId })).project;
  const close = async () => app.call('projects.close', { id: projectId, rev: (await project()).rev, kind: 'approved', comment: 'Bilan fait' });

  beforeEach(async () => {
    env = testEnv();
    app = env.makeApp();
    await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
    projectId = (await app.call('projects.create', { name: 'Portail', code: 'POR', methodKey: 'builtin.simple' })).id;
    const { method } = await app.call('projects.get', { id: projectId });
    documentId = (await app.call('documents.createPage', { projectId, typeKey: typesWithTrait(method.definition, 'document')[0]!.key, title: 'Cadrage' })).item.id;
    const { versions } = await app.call('documents.get', { documentId });
    const reviewers = ['Alix', 'Sacha', 'Noa'].map((name) => ({ accountId: null, name }));
    const [c] = (await app.call('docReview.open', { documentId, versionId: versions[0]!.id, version: 1, reviewers, dueOn: '2026-01-15' })).circuits;
    await app.call('docReview.inscribeVisa', { reviewerId: c!.reviewers[0]!.id, verdict: 'unfavorable', reason: 'Budget absent', source: 'Courriel' });
  });
  afterEach(() => env.cleanup());

  it('projet actif : les gestes sont là, aucune raison de lecture seule', async () => {
    expect((await list()).readOnly).toBeUndefined();
    expect(await gestures()).toEqual([['Alix', false, true], ['Sacha', true, false], ['Noa', true, false]]);
  });

  it('projet clos, puis archivé : aucun geste, la raison est dite, les visas attendus restent', async () => {
    await close();
    expect((await list()).readOnly).toBe(CLOSED);
    expect(await gestures()).toEqual([['Alix', false, false], ['Sacha', false, false], ['Noa', false, false]]);
    await app.call('projects.archive', { id: projectId, rev: (await project()).rev });
    expect((await list()).readOnly).toBe(CLOSED);
    expect(await app.call('docReview.pending', { projectId })).toMatchObject([{ given: 1, total: 3 }]);
  });

  it('document supprimé : aucun geste, la raison est dite', async () => {
    const item = await app.call('items.get', { id: documentId });
    await app.call('items.delete', { id: documentId, rev: item.rev });
    expect((await list()).readOnly).toBe('Document supprimé : ses visas sont en lecture seule.');
    expect((await gestures()).flatMap(([, ...can]) => can)).not.toContain(true);
  });

  it('documents-21 : avis défavorables et avec réserves comptés parmi les visas attendus', async () => {
    expect(await app.call('docReview.pending', { projectId })).toMatchObject([{ given: 1, total: 3, reserves: 0, unfavorable: 1 }]);
    const sacha = (await list()).circuits[0]!.reviewers[1]!;
    await app.call('docReview.inscribeVisa', { reviewerId: sacha.id, verdict: 'favorable_with_reserves', reason: 'À préciser', source: 'Réunion' });
    expect(await app.call('docReview.pending', { projectId })).toMatchObject([{ given: 2, total: 3, reserves: 1, unfavorable: 1, waiting: ['Noa'] }]);
  });
});

describe('visas d’un projet rendu', () => {
  let kit: RelayKit;
  afterEach(() => kit?.env.cleanup());
  it('la copie rendue n’offre plus aucun geste', async () => {
    kit = await relayKit();
    await marieWorks(kit);
    const doc = sql(kit.marie, "SELECT id FROM items WHERE title = 'Document de Marie'")[0];
    expect((await call(kit.marie.app, 'docReview.list', { documentId: doc.id })).readOnly).toBe(CLOSED);
  });
});
