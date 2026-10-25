/**
 * Chantier L, relance 1 (réponse K-3) — cible d'un appel `documents.*` pour le contrôle d'accès : document, version,
 * modèle → projet ou espace ; appel sans identifiant du module ou identifiant inconnu → `undefined`.
 */
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { documentsModule } from '../../src/backend/modules/documents';
import type { WorkspaceSession } from '../../src/backend/workspace/session';
import type { Binding } from '../../src/core/contracts/api/documents';
import { writeDocx } from '../fixtures/documents/docx-builder';
import { NOTE_BINDINGS, NOTE_METHOD_KEY, noteMethod } from '../fixtures/documents/method';
import { CORPUS_DIR } from '../fixtures/formats/corpus';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
let app: BackendApp;

beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
  await app.call('methods.importDefinition', { definition: noteMethod() });
});
afterEach(() => env.cleanup());

const session = () => (app as unknown as { session: WorkspaceSession }).session;
const target = (method: string, params: unknown) => documentsModule.resolveAccessTarget!({ method, params }, session());

describe('resolveAccessTarget du module Documents (K-3)', () => {
  it('document, version de document, version de modèle, modèle, projet ; inconnus et autres appels', async () => {
    const projectId = (await app.call('projects.create', { name: 'P', code: 'P', methodKey: NOTE_METHOD_KEY })).id;
    const t = await app.call('documents.importTemplate', { sourcePath: join(CORPUS_DIR, 'texte', 'note.odt'), name: 'Note', methodKey: NOTE_METHOD_KEY, typeKey: 'note' });
    const tv = t.versions[0]!.id;
    await app.call('documents.setBindings', { versionId: tv, bindings: NOTE_BINDINGS as unknown as Binding[] });
    await app.call('documents.publishTemplateVersion', { versionId: tv });
    const g = await app.call('documents.generate', { projectId, templateId: t.id, title: 'Doc' });
    const documentId = g.document.item.id;

    expect(target('documents.get', { documentId })).toEqual({ projectId, objectId: documentId });
    expect(target('documents.divergences', { documentId, versionId: g.version.id })).toEqual({ projectId, objectId: documentId });
    expect(target('documents.generate', { projectId, templateId: t.id, documentId })).toEqual({ projectId, objectId: documentId });
    expect(target('documents.generate', { projectId, templateId: t.id })).toEqual({ projectId });
    expect(target('documents.list', { projectId })).toEqual({ projectId });
    expect(target('documents.previewTemplate', { versionId: tv, projectId })).toEqual({ projectId });
    // Version de modèle et modèle : espace (un modèle n'appartient à aucun projet), objet = le modèle.
    expect(target('documents.setBindings', { versionId: tv, bindings: [] })).toEqual({ projectId: null, objectId: t.id });
    expect(target('documents.getTemplate', { templateId: t.id })).toEqual({ projectId: null, objectId: t.id });
    // Version d'un document seule (sans document) : projet du document.
    expect(target('documents.pathToOpen', { versionId: g.version.id } as unknown)).toEqual({ projectId, objectId: documentId });
    // Inconnus, appels sans identifiant du module, autres modules : aucune cible (l'espace par défaut).
    expect(target('documents.get', { documentId: 'inconnu' })).toBeUndefined();
    expect(target('documents.getTemplate', { templateId: 'inconnu' })).toBeUndefined();
    expect(target('documents.setBindings', { versionId: 'inconnue', bindings: [] })).toBeUndefined();
    expect(target('documents.inspectFile', { sourcePath: '/x.odt' })).toBeUndefined();
    expect(target('documents.library', undefined)).toBeUndefined();
    expect(target('items.get', { id: documentId, documentId })).toBeUndefined();
  });
});

describe('dossier des documents réglé : accès par chemin (P4B)', () => {
  it('un fichier du dossier partagé reste rattaché au projet de son document : le lecteur d’un autre projet est refusé', async () => {
    const shared = join(env.root, 'partage');
    mkdirSync(shared, { recursive: true });
    const alpha = (await app.call('projects.create', { name: 'Alpha', code: 'A', methodKey: NOTE_METHOD_KEY })).id;
    const beta = (await app.call('projects.create', { name: 'Bêta', code: 'B', methodKey: NOTE_METHOD_KEY })).id;
    await app.call('documents.setFolder', { folderPath: shared });
    const docA = await app.call('documents.importFile', { projectId: alpha, typeKey: 'note', sourcePath: writeDocx(join(env.root, 'a.docx')), title: 'Document d’Alpha' });
    const docB = await app.call('documents.importFile', { projectId: beta, typeKey: 'note', sourcePath: writeDocx(join(env.root, 'b.docx')), title: 'Document de Bêta' });
    const fileA = docA.versions[0]!.absolutePath;
    const fileB = docB.versions[0]!.absolutePath;
    expect(fileB.startsWith(shared)).toBe(true);

    await app.call('access.enableTeam', { confirm: true });
    const lou = await app.call('access.createAccount', { name: 'Lou' });
    const role = await app.call('access.createRole', { name: 'Lecteur', permissions: [{ grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'workspace' } }] });
    await app.call('access.assign', { accountId: lou.id, roleId: role.id, scope: { kind: 'project', projectId: alpha } });
    await app.call('access.selectAccount', { accountId: lou.id });

    const code = (p: Promise<unknown>) => p.then(() => 'OK', (e: { code: string }) => e.code);
    // `UNSUPPORTED` : permis (hors application de bureau, l'ouverture n'existe pas) ; `FORBIDDEN` : refusé par les droits.
    expect({
      ouvreAlpha: await code(app.call('shell.openPath', { path: fileA })),
      ouvreBeta: await code(app.call('shell.openPath', { path: fileB })),
      lireAlpha: await code(app.call('documents.inspectFile', { sourcePath: fileA })),
      lireBeta: await code(app.call('documents.inspectFile', { sourcePath: fileB })),
    }).toEqual({ ouvreAlpha: 'UNSUPPORTED', ouvreBeta: 'FORBIDDEN', lireAlpha: 'OK', lireBeta: 'FORBIDDEN' });
  });
});
