/**
 * D-395 (audit du 16/12/2026, DATA-N10) — gestes en plusieurs appels passés par le lot de l'écran (D-314), essayés avec le vrai
 * `withBatch` branché sur l'application (`tests/helpers/lot-ecran.ts`) : `cut` simule un arrêt juste avant la validation (le geste
 * a tout écrit, rien ne doit rester), `fail` un refus au milieu.
 *
 * - « Créer ce livrable » : copie, association, liens et publication ensemble ou rien ; le second essai aboutit sans doublon.
 * - Remplacer le fichier d'un brouillon de modèle : import et reprise des liens ensemble ou rien ; l'ancien brouillon reste.
 * - Capacité d'une personne nouvelle : fiche et capacité ensemble ou rien.
 * - « Diffuser… » un point vers un document neuf : rangement et rattachement ensemble ou rien ; une seconde diffusion ne range
 *   qu'une édition. Vers un document existant : jamais de lot (copie de travail modifiée gardée en version, rien sans propriétaire).
 * - Import d'un dossier de documents (geste long, hors lot) : un document déjà importé est reconnu à la relecture du dossier
 *   (« Déjà présent », non coché), un second essai ne le recrée pas.
 */
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { Binding } from '../../src/core/contracts/api/documents';
import { services_2_2_0 } from '../../src/core/methods/library/services-2.2.0';
import { createDeliverable } from '../../src/renderer/features/documents/create-deliverable-steps';
import type { StepCall } from '../../src/renderer/features/documents/example-model-steps';
import { replaceDraft, type ApiCall } from '../../src/renderer/features/documents/replace-draft';
import { diffuseReport, type Caller } from '../../src/renderer/features/reports/diffuse-steps';
import { writeDocx } from '../fixtures/documents/docx-builder';
import { NOTE_BINDINGS, NOTE_METHOD_KEY, noteMethod } from '../fixtures/documents/method';
import { testEnv, type TestEnv } from '../helpers/backend';
import { lotOf } from '../helpers/lot-ecran';
import { findOrphanFiles } from '../../src/backend/workspace/orphan-files';

let env: TestEnv;
afterEach(() => env?.cleanup());

async function open(): Promise<BackendApp> {
  env = testEnv();
  const app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Lots' });
  return app;
}
const sha256Of = (path: string) => createHash('sha256').update(readFileSync(path)).digest('hex');
const count = (app: BackendApp, table: string) => app.requireSession().db.get<{ n: number }>(`SELECT COUNT(*) AS n FROM ${table}`)!.n;

describe('D-395 (DATA-N10) : gestes passés en lot', () => {
  it('« Créer ce livrable » coupé avant la validation : aucune copie ; le second essai aboutit avec une seule copie', async () => {
    const app = await open();
    await app.call('methods.importDefinition', { definition: services_2_2_0 });
    const call = ((m: string, p: unknown) => app.call(m as never, p as never)) as StepCall;
    const env1 = { libraryKey: 'generique.releve_decisions', def: services_2_2_0, docTypeKey: 'document', writeRefusal: null };
    const cut = await createDeliverable(call, { ...env1, atomic: await lotOf<StepCall>(app, { cut: true }) });
    expect(cut).toMatchObject({ ok: false, templateId: null });
    expect(await app.call('documents.listTemplates', {})).toEqual([]);
    expect(count(app, 'document_template_versions')).toBe(0);
    const failed = await createDeliverable(call, { ...env1, atomic: await lotOf<StepCall>(app, { fail: (m) => m === 'documents.publishTemplateVersion' }) });
    expect(failed).toMatchObject({ ok: false, templateId: null, message: 'Refus simulé.' });
    expect(await app.call('documents.listTemplates', {})).toEqual([]);
    const done = await createDeliverable(call, { ...env1, atomic: await lotOf<StepCall>(app) });
    expect(done).toMatchObject({ ok: true, reused: false });
    const list = await app.call('documents.listTemplates', {});
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({ publishedVersion: 1, methodKey: services_2_2_0.key, typeKey: 'document' });
  });

  it('remplacer le fichier d’un brouillon : liens refusés ou arrêt → aucun modèle neuf, l’ancien brouillon reste ; sinon remplacé', async () => {
    const app = await open();
    await app.call('methods.importDefinition', { definition: noteMethod() });
    const t = await app.call('documents.importTemplate', { sourcePath: writeDocx(join(env.root, 'Note.docx')), name: 'Note', description: 'Ma note', methodKey: NOTE_METHOD_KEY, typeKey: 'note' });
    await app.call('documents.setBindings', { versionId: t.versions[0]!.id, bindings: NOTE_BINDINGS as unknown as Binding[] });
    const old = await app.call('documents.getTemplate', { templateId: t.id });
    const fixed = writeDocx(join(env.root, 'Corrigé.docx'), `<w:p><w:r><w:t>{{projet}} — {{objectif}}</w:t></w:r></w:p>`, 'x');
    const call = ((m: string, p: unknown) => app.call(m as never, p as never)) as ApiCall;
    const input = { template: old, draft: old.versions[0]!, sourcePath: fixed, acceptActiveContent: false };
    const refused = await replaceDraft(call, input, await lotOf<ApiCall>(app, { fail: (m) => m === 'documents.setBindings' }));
    expect(refused).toMatchObject({ ok: false, stage: 'import' });
    expect(refused.ok ? '' : refused.message).toContain('rien n’a été créé');
    expect((await app.call('documents.listTemplates', {})).map((x) => x.id)).toEqual([t.id]);
    const cut = await replaceDraft(call, input, await lotOf<ApiCall>(app, { cut: true }));
    expect(cut).toMatchObject({ ok: false, stage: 'import' });
    expect((await app.call('documents.listTemplates', {})).map((x) => x.id)).toEqual([t.id]);
    const done = await replaceDraft(call, input, await lotOf<ApiCall>(app));
    expect(done).toMatchObject({ ok: true, keptLinks: 2 });
    const list = await app.call('documents.listTemplates', {});
    expect(list).toHaveLength(1);
    expect(list[0]!.id).not.toBe(t.id);
  });

  it('capacité d’une personne nouvelle coupée avant la validation : ni fiche ni capacité', async () => {
    const app = await open();
    // Même enchaînement que `useSavePersonCapacity` (fiche retrouvée ou inscrite, puis capacité), dans un lot coupé.
    const lot = await lotOf<(m: string, p?: unknown) => Promise<unknown>>(app, { cut: true });
    const people = count(app, 'people');
    await expect(
      lot(async (c) => {
        const state = (await c('people.add', { name: 'Dominique Essai' })) as { people: { id: string; name: string }[] };
        const id = state.people.find((x) => x.name === 'Dominique Essai')!.id;
        await c('resources.setCapacity', { personId: id, unit: 'days', period: 'week', capacity: 4 });
      }),
    ).rejects.toThrow('Coupure simulée');
    expect(count(app, 'people')).toBe(people);
    expect(count(app, 'resources_capacities')).toBe(0);
  });

  it('« Diffuser… » coupé entre rangement et rattachement : rien n’est rangé ; la seconde diffusion range une seule édition', async () => {
    const app = await open();
    await app.call('methods.importDefinition', { definition: noteMethod() });
    const proj = await app.call('projects.create', { name: 'Projet', methodKey: NOTE_METHOD_KEY });
    const point = await app.call('report.create', { projectId: proj.id, reportDate: '2027-01-14', weather: 'watch', weatherNote: 'Comité' });
    const out = mkdtempSync(join(tmpdir(), 'd395-diffuser-'));
    let n = 0;
    const call = (async (m: string, prm: unknown) => {
      if (m === 'shell.chooseSaveTarget') return { path: join(out, `edition-${++n}.docx`), replaceConfirmed: false };
      return app.call(m as never, prm as never);
    }) as unknown as Caller;
    const diffuse = async (atomic: Awaited<ReturnType<typeof lotOf<Caller>>>) =>
      diffuseReport(call, { projectId: proj.id, projectName: 'Projet', report: await app.call('report.get', { id: point.id }), kind: 'word', typeKey: 'note', documentId: null, sections: async () => [] }, () => undefined, atomic);
    const cut = await diffuse(await lotOf<Caller>(app, { cut: true }));
    expect(cut).toMatchObject({ kind: 'failed' });
    expect((cut as { message: string }).message).toContain('Rien n’a été rangé ni rattaché');
    expect(await app.call('documents.list', { projectId: proj.id })).toEqual([]);
    expect((await app.call('report.get', { id: point.id })).annex).toBeFalsy();
    const done = await diffuse(await lotOf<Caller>(app));
    expect(done).toMatchObject({ kind: 'done' });
    expect(await app.call('documents.list', { projectId: proj.id })).toHaveLength(1);
  });

  it('« Diffuser… » vers un document existant à copie de travail modifiée : hors lot ; un lot coupé ne défait rien ni n’écrase la copie', async () => {
    // Relecture B1 : l'import d'une version range d'abord la copie modifiée hors de l'application, puis remplace la copie ; dans un lot
    // annulé, ces fichiers restaient (copie écrasée, versions sans ligne, version suivante refusée). Vers un document existant, la
    // diffusion ne passe donc jamais par le lot.
    const app = await open();
    await app.call('methods.importDefinition', { definition: noteMethod() });
    const proj = await app.call('projects.create', { name: 'Projet', methodKey: NOTE_METHOD_KEY });
    const doc = await app.call('documents.importFile', { projectId: proj.id, typeKey: 'note', sourcePath: writeDocx(join(env.root, 'cr.docx')), title: 'Compte rendu' });
    const directory = join(env.workspacesDir, 'ws');
    const db = app.requireSession().db;
    const working = join(directory, db.get<{ working_path: string }>('SELECT working_path FROM document_details WHERE document_id = ?', doc.item.id)!.working_path);
    writeDocx(working, '<w:p><w:r><w:t>Texte modifié par la personne dans Word</w:t></w:r></w:p>');
    const mine = sha256Of(working);
    const point = await app.call('report.create', { projectId: proj.id, reportDate: '2027-01-14', weather: 'watch', weatherNote: 'Comité' });
    const out = mkdtempSync(join(tmpdir(), 'd395-diffuser-existant-'));
    let n = 0;
    const call = (async (m: string, prm: unknown) => {
      if (m === 'shell.chooseSaveTarget') return { path: join(out, `edition-${++n}.docx`), replaceConfirmed: false };
      return app.call(m as never, prm as never);
    }) as unknown as Caller;
    let lotUsed = false;
    const cutLot = await lotOf<Caller>(app, { cut: true });
    const watched = (<T>(fn: (c: Caller) => Promise<T>) => {
      lotUsed = true;
      return cutLot(fn);
    }) as typeof cutLot;
    const diffuse = async (atomic: typeof cutLot) =>
      diffuseReport(call, { projectId: proj.id, projectName: 'Projet', report: await app.call('report.get', { id: point.id }), kind: 'word', typeKey: 'note', documentId: doc.item.id, sections: async () => [] }, () => undefined, atomic);
    const first = await diffuse(watched);
    expect(lotUsed).toBe(false);
    expect(first).toMatchObject({ kind: 'done' });
    // Les modifications de la personne sont gardées dans une version citée par une ligne (relevé), jamais perdues.
    const versions = (await app.call('documents.get', { documentId: doc.item.id })).versions;
    expect(versions.map((v) => v.source)).toEqual(['imported', 'external', 'imported']);
    expect(versions[1]!.sha256).toBe(mine);
    expect(findOrphanFiles(db, directory)).toEqual([]);
    // La copie de travail est l'édition diffusée, entière ; une seconde diffusion range une version de plus, sans refus.
    expect(sha256Of(working)).toBe(versions[2]!.sha256);
    const second = await diffuse(watched);
    expect(second).toMatchObject({ kind: 'done' });
    expect(lotUsed).toBe(false);
    expect((await app.call('documents.get', { documentId: doc.item.id })).versions).toHaveLength(4);
    expect(findOrphanFiles(db, directory)).toEqual([]);
  });

  it('import d’un dossier (hors lot) : un document déjà importé est reconnu à la relecture, jamais recréé', async () => {
    const app = await open();
    await app.call('methods.importDefinition', { definition: noteMethod() });
    const proj = await app.call('projects.create', { name: 'Projet', methodKey: NOTE_METHOD_KEY });
    const dir = join(env.root, 'dossier');
    mkdirSync(dir);
    writeDocx(join(dir, 'Compte rendu.docx'));
    writeDocx(join(dir, 'Planning.docx'));
    const scan = await app.call('imports.scanDocuments', { projectId: proj.id, directory: dir, typeKey: 'note' });
    // Premier essai arrêté après le premier fichier (application fermée avant le lot) : un document créé, aucun lot.
    const first = scan.files.find((f) => f.fileName === 'Compte rendu.docx')!;
    await app.call('documents.importFile', { projectId: proj.id, typeKey: 'note', sourcePath: first.path, title: first.title, origin: { kind: 'import', importId: scan.batchId, sourceLabel: first.fileName } });
    const again = await app.call('imports.scanDocuments', { projectId: proj.id, directory: dir, typeKey: 'note' });
    expect(again.files.find((f) => f.fileName === 'Compte rendu.docx')!.match).toBeTruthy();
    expect(again.files.find((f) => f.fileName === 'Planning.docx')!.match).toBeFalsy();
  });
});
