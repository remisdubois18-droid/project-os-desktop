/**
 * Mandat D-288, tranche suites-libelles, point 1 (suite de la vague 7 bis) : le refus d'un second circuit de visa ouvert nomme les
 * deux boutons de l'écran (« Clore le circuit », « Retirer le circuit », `visa-model.ts`) au lieu de « closez-le ». La règle (un seul
 * circuit ouvert à la fois) est inchangée : rien n'est écrit.
 */
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { phasesMethod } from '../../src/core/methods/builtin';
import { p, writeDocx } from '../fixtures/documents/docx-builder';
import { testEnv, type TestEnv } from '../helpers/backend';

type Souple = any; // eslint-disable-line @typescript-eslint/no-explicit-any
type Refus = { code: string; message: string };

let env: TestEnv;
let app: BackendApp;
beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Espace' });
});
afterEach(() => env.cleanup());

const KEY = 'user.suites_libelles';
/** Boutons de l'écran (`VISAS_CLOSE`, `VISAS_WITHDRAW` de `visa-model.ts`), écrits ici en clair : l'essai d'intégration n'importe pas l'écran. */
const VISAS_CLOSE = 'Clore le circuit';
const VISAS_WITHDRAW = 'Retirer le circuit';
const refus = (x: Promise<unknown>): Promise<Refus> => x.then(() => { throw new Error('appel accepté'); }, (e: Refus) => e);

function methode(): MethodDefinition {
  const d: Souple = structuredClone(phasesMethod);
  Object.assign(d, { key: KEY, version: '1.0.0', name: 'Méthode d’essai', formatVersion: 2 });
  d.workflows.push({ key: 'dossier', label: 'Cycle des dossiers', initial: 'brouillon', states: [{ key: 'brouillon', label: 'Brouillon', category: 'todo' }, { key: 'valide', label: 'Validé', category: 'done' }] });
  d.objectTypes.push({ key: 'dossier', label: 'Dossier', pluralLabel: 'Dossiers', refPrefix: 'DOS', traits: ['document'], workflow: 'dossier', fields: [] });
  return d as MethodDefinition;
}

describe('suites-libelles, point 1 — second circuit de visa ouvert', () => {
  it('refus : la phrase nomme les boutons « Clore le circuit » et « Retirer le circuit », sans « closez » ; rien n’est écrit', async () => {
    await app.call('methods.createDraft', { key: KEY, version: '1.0.0', name: 'Méthode d’essai', definition: methode() });
    await app.call('methods.publish', { key: KEY, version: '1.0.0' });
    const projectId = (await app.call('projects.create', { name: 'Portail des démarches', methodKey: KEY })).id;
    const t = await app.call('documents.importTemplate', { sourcePath: writeDocx(join(env.root, 'Modele.docx'), p('Dossier'), 'DOS'), name: 'Dossier', methodKey: KEY, typeKey: 'dossier' });
    await app.call('documents.publishTemplateVersion', { versionId: t.versions[0]!.id });
    const doc = (await app.call('items.create', { projectId, typeKey: 'dossier', title: 'Dossier de sécurité' } as never)) as Souple;
    await app.call('documents.generate', { projectId, templateId: t.id, documentId: doc.id });
    const v1 = (await app.call('documents.get', { documentId: doc.id })).versions[0]!;
    const ouvrir = (name: string) => app.call('docReview.open', { documentId: doc.id, versionId: v1.id, version: v1.version, reviewers: [{ accountId: null, name }] });
    await ouvrir('Claire Martin');
    const avant = await app.call('docReview.list', { documentId: doc.id });
    const r = await refus(ouvrir('Marie Martin'));
    expect(r.code).toBe('VALIDATION');
    expect(r.message).toBe(`Un circuit de visa est déjà ouvert sur ce document : utilisez « ${VISAS_CLOSE} » ou « ${VISAS_WITHDRAW} » avant d’en ouvrir un autre.`);
    expect(r.message).not.toMatch(/closez/i);
    expect(await app.call('docReview.list', { documentId: doc.id })).toEqual(avant);
  });
});
