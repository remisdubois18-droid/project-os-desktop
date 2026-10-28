/**
 * A2-METHODES-DOCUMENT, étape 3, par l'API réelle : le modèle d'exemple « Tableau de suivi » s'ajoute par les cinq appels qui
 * existent, se relie sans inventer de donnée au type « Document » de la méthode simple 1.6.0, et produit un Word relu :
 * nom du projet, références, responsable, échéance et libellé du statut de chaque action.
 */
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { EXAMPLE_MODEL_NAME, exampleModelBindings } from '../../src/core/documents/example-model';
import { findType } from '../../src/core/domain/method-model';
import { simpleMethod_1_6_0 } from '../../src/core/methods/builtin';
import { addExampleModel, type StepCall } from '../../src/renderer/features/documents/example-model-steps';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
let app: BackendApp;
let projectId: string;

beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
  projectId = (await app.call('projects.create', { name: 'Refonte intranet', methodKey: 'builtin.simple' })).id;
});
afterEach(() => env.cleanup());

const stepCall = ((m: string, p: unknown) => app.call(m as never, p as never)) as StepCall;
const bindings = () => {
  const r = exampleModelBindings(simpleMethod_1_6_0, findType(simpleMethod_1_6_0, 'document')!);
  if (!r.ok) throw new Error(r.reason);
  return r.bindings;
};
const run = () => addExampleModel(stepCall, { methodKey: 'builtin.simple', docTypeKey: 'document', bindings: bindings() });
const text = async (documentId: string) => (await app.call('documents.previewFile', { documentId })).paragraphs.join('\n');

describe('A2 — modèle d’exemple « Tableau de suivi »', () => {
  it('cinq appels, puis génération : aucune valeur absente, texte relu complet', async () => {
    expect((await app.call('documents.listTemplates', { methodKey: 'builtin.simple' })).filter((t) => t.publishedVersion !== null)).toEqual([]);
    const a1 = await app.call('items.create', { projectId, typeKey: 'action', title: 'Recenser les besoins', fields: { responsable: 'Alex Durand', echeance: '2026-11-15' } });
    const a2 = await app.call('items.create', { projectId, typeKey: 'action', title: 'Choisir le prestataire', fields: { responsable: 'Lou Martin', echeance: '2026-12-01' } });
    await app.call('items.transition', { id: a2.id, rev: a2.rev, to: 'en_cours' });

    const r = await run();
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const t = await app.call('documents.getTemplate', { templateId: r.templateId });
    expect(t).toMatchObject({ name: EXAMPLE_MODEL_NAME, methodKey: 'builtin.simple', typeKey: 'document', origin: 'library', originRef: 'generique.suivi v1', publishedVersion: 1 });

    const g = await app.call('documents.generate', { projectId, templateId: r.templateId, title: 'Suivi de novembre' });
    expect(g.version.version).toBe(1);
    expect(g.report.missing).toEqual([]);
    const body = await text(g.document.item.id);
    for (const expected of ['Refonte intranet', a1.ref, a2.ref, 'Recenser les besoins', 'Alex Durand', 'Lou Martin', '15/11/2026', '01/12/2026', 'À faire', 'En cours']) expect(body, expected).toContain(expected);

    // Une troisième action, puis régénération du même document : version 2 avec trois lignes.
    const a3 = await app.call('items.create', { projectId, typeKey: 'action', title: 'Former les agents', fields: { responsable: 'Sam Roy', echeance: '2027-01-10' } });
    const g2 = await app.call('documents.generate', { projectId, templateId: r.templateId, documentId: g.document.item.id });
    expect(g2.version.version).toBe(2);
    const body2 = await text(g.document.item.id);
    for (const ref of [a1.ref, a2.ref, a3.ref]) expect(body2, ref).toContain(ref);
    expect(g2.report.missing).toEqual([]);
  });

  it('sans action : la ligne « Aucun élément »', async () => {
    const r = await run();
    if (!r.ok) throw new Error(r.message);
    const g = await app.call('documents.generate', { projectId, templateId: r.templateId, title: 'Vide' });
    expect(await text(g.document.item.id)).toContain('Aucun élément');
  });

  it('une seconde exécution ne crée pas un second modèle', async () => {
    const first = await run();
    const second = await run();
    expect(first.ok && second.ok).toBe(true);
    if (first.ok && second.ok) expect(second.templateId).toBe(first.templateId);
    const all = (await app.call('documents.listTemplates', {})).filter((t) => t.name === EXAMPLE_MODEL_NAME);
    expect(all).toHaveLength(1);
  });

  it('mode individuel : aucune opération de réplication', async () => {
    const r = await run();
    if (!r.ok) throw new Error(r.message);
    await app.call('documents.generate', { projectId, templateId: r.templateId, title: 'Suivi' });
    const n = app.requireSession().db.get<{ n: number }>('SELECT COUNT(*) AS n FROM sync_ops')?.n ?? 0;
    expect(n).toBe(0);
  });
});
