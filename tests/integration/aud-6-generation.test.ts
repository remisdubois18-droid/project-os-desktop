/** AUD-6 : génération et divergence — valeurs hostiles, projet clos, copie de travail illisible. */
import { rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { Binding } from '../../src/core/contracts/api/documents';
import { readPart, writeDocx } from '../fixtures/documents/docx-builder';
import { NOTE_BINDINGS, NOTE_METHOD_KEY, noteMethod } from '../fixtures/documents/method';
import { testEnv, type TestEnv } from '../helpers/backend';
import { readFileSync } from '../../src/backend/util/fs';

let env: TestEnv; let app: BackendApp; let projectId: string; let tplId: string;
const bindings = NOTE_BINDINGS as unknown as Binding[];
beforeEach(async () => {
  env = testEnv(); app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
  await app.call('methods.importDefinition', { definition: noteMethod() });
  projectId = (await app.call('projects.create', { name: 'Refonte', code: 'PRJ', methodKey: NOTE_METHOD_KEY, fields: { objectif: 'Moderniser' } })).id;
  const t = await app.call('documents.importTemplate', { sourcePath: writeDocx(join(env.root, 'Note.docx')), name: 'Note', methodKey: NOTE_METHOD_KEY, typeKey: 'note' });
  await app.call('documents.setBindings', { versionId: t.versions[0]!.id, bindings });
  tplId = (await app.call('documents.publishTemplateVersion', { versionId: t.versions[0]!.id })).id;
});
afterEach(() => env.cleanup());

describe('génération', () => {
  it('valeur du projet avec un caractère de contrôle : aucun écart juste après la génération', async () => {
    const hostile = 'A <b>&amp; "x" \'y\' </w:t> \u0001 \u{1F600}\nLigne 2\t fin';
    const p = await app.call('projects.get', { id: projectId });
    await app.call('projects.update', { id: projectId, rev: p.project.rev, fields: { objectif: hostile } });
    const g = await app.call('documents.generate', { projectId, templateId: tplId });
    const xml = readPart(g.version.absolutePath);
    expect(xml).not.toContain('\u0001');
    expect(xml).not.toContain('</w:t> ');
    expect(readPart(g.version.absolutePath)).toContain('&lt;/w:t&gt;');
    const div = await app.call('documents.divergences', { documentId: g.document.item.id });
    expect(div.divergences).toEqual([]);
  });
  it('projet clos : génération refusée', async () => {
    const p = await app.call('projects.get', { id: projectId });
    await app.call('projects.close', { id: projectId, rev: p.project.rev, kind: 'approved', comment: 'Fin' });
    await expect(app.call('documents.generate', { projectId, templateId: tplId })).rejects.toBeTruthy();
  });
  it('copie de travail remplacée par un fichier non zip : relevé sans perte ni plantage', async () => {
    const g = await app.call('documents.generate', { projectId, templateId: tplId });
    const wp = g.document.workingPath!;
    writeFileSync(wp, 'pas un docx');
    // D-880 : refusé et dit ; gardé comme version seulement si la personne le demande.
    await expect(app.call('documents.syncExternal', { projectId })).rejects.toMatchObject({ code: 'CONFLICT' });
    const r = await app.call('documents.syncExternal', { documentId: g.document.item.id, keepDamaged: true });
    expect(r).toHaveLength(1);
    const d = await app.call('documents.get', { documentId: g.document.item.id });
    const div = await app.call('documents.divergences', { documentId: g.document.item.id });
    expect(div.unavailable).toMatch(/pas un document Word/);
    expect(readFileSync(d.versions[0]!.absolutePath).length).toBeGreaterThan(100);
  });
  it('copie de travail supprimée : syncExternal ne plante pas', async () => {
    const g = await app.call('documents.generate', { projectId, templateId: tplId });
    rmSync(g.document.workingPath!);
    const r = await app.call('documents.syncExternal', { projectId });
    expect(r).toEqual([]);
    const d = await app.call('documents.get', { documentId: g.document.item.id });
    expect(d.workingCopy).toBe('missing');
  });
});
