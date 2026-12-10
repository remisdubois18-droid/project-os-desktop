/**
 * Mandat D-288, tranche suites-libelles, point 7 (suite de doc-b3) — par l'API réelle : le résumé de la génération inscrit au Journal
 * (`documents.generated`) ne compte plus les sections « à rédiger » parmi les « valeurs absentes signalées » ; il les dit à part
 * (« N sections à rédiger »), comme la page du document. Une vraie valeur absente reste dite comme avant.
 */
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { isRedactionMissing } from '../../src/core/documents/sources';
import { services_2_2_0 } from '../../src/core/methods/library/services-2.2.0';
import { createDeliverable } from '../../src/renderer/features/documents/create-deliverable-steps';
import type { StepCall } from '../../src/renderer/features/documents/example-model-steps';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
let app: BackendApp;
const stepCall = ((m: string, p: unknown) => app.call(m as never, p as never)) as StepCall;

beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Espace fictif' });
  await app.call('methods.importDefinition', { definition: services_2_2_0 });
});
afterEach(() => env.cleanup());

const summary = async (documentId: string) => {
  const hist = await app.call('history.list', { entityId: documentId });
  return (hist.find((h) => h.action === 'documents.generated')!.data as { summary: string }).summary;
};

describe('suites-libelles, point 7 — Journal de la génération', () => {
  it('note de cadrage : « 13 sections à rédiger », jamais comptées comme valeurs absentes', async () => {
    const projectId = (await app.call('projects.create', { name: 'Messagerie fictive', code: 'SVC', methodKey: services_2_2_0.key, fields: { chef_projet: 'Claire Martin' } })).id;
    const r = await createDeliverable(stepCall, { libraryKey: 'generique.note_cadrage', def: services_2_2_0, docTypeKey: 'document', writeRefusal: null });
    if (!r.ok) throw new Error('livrable non créé');
    const g = await app.call('documents.generate', { projectId, templateId: r.templateId, title: 'Note de cadrage' });
    const toWrite = g.report.missing.filter(isRedactionMissing).length;
    const absent = g.report.missing.length - toWrite;
    expect(toWrite).toBe(13);
    const s = await summary(g.document.item.id);
    expect(s).toContain('13 sections à rédiger');
    expect(s).not.toContain(`${g.report.missing.length} valeurs absentes`);
    if (absent === 0) expect(s).not.toContain('absente');
    else expect(s).toContain(absent === 1 ? '1 valeur absente signalée' : `${absent} valeurs absentes signalées`);
  });

  it('une vraie valeur absente (code du projet vide) reste dite à part des sections à rédiger', async () => {
    const projectId = (await app.call('projects.create', { name: 'Messagerie fictive', methodKey: services_2_2_0.key })).id;
    const r = await createDeliverable(stepCall, { libraryKey: 'generique.note_cadrage', def: services_2_2_0, docTypeKey: 'document', writeRefusal: null });
    if (!r.ok) throw new Error('livrable non créé');
    const g = await app.call('documents.generate', { projectId, templateId: r.templateId, title: 'Note de cadrage' });
    const absent = g.report.missing.filter((m) => !isRedactionMissing(m)).length;
    expect(absent).toBeGreaterThan(0);
    const s = await summary(g.document.item.id);
    expect(s).toMatch(new RegExp(`— ${absent} valeurs? absentes? signalées?, 13 sections à rédiger`));
  });
});
