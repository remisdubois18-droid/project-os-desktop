/**
 * Mission 4 de L, FMT-5 : texte enrichi (`.rtf`) par l'API réelle du module Documents, moteur natif (sans
 * convertisseur) : modèle → publication → aperçu → génération → modification externe → divergences relues par les
 * signets → report ; export anonymisé ; contenu actif refusé sans confirmation ; document géré (import, recherche).
 */
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { sha256 } from '../../src/backend/util/hash';
import type { Binding } from '../../src/core/contracts/api/documents';
import { NOTE_BINDINGS, NOTE_METHOD_KEY, noteMethod } from '../fixtures/documents/method';
import { CORPUS_DIR } from '../fixtures/formats/corpus';
import { testEnv, type TestEnv } from '../helpers/backend';
import { readFileSync } from '../../src/backend/util/fs';

let env: TestEnv;
let app: BackendApp;
let projectId: string;
const bindings = NOTE_BINDINGS as unknown as Binding[];
const NOTE = join(CORPUS_DIR, 'texte/note.rtf');

beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
  await app.call('methods.importDefinition', { definition: noteMethod() });
  projectId = (await app.call('projects.create', { name: 'Refonte intranet', code: 'PRJ', methodKey: NOTE_METHOD_KEY, fields: { objectif: 'Moderniser l’intranet' } })).id;
});
afterEach(() => env.cleanup());

/** Remplace le texte entre les signets `pos:<slot>` d'un fichier RTF (modification faite dans l'éditeur, simulée). */
function setBookmarkText(rtf: string, tag: string, text: string): string {
  const start = `{\\*\\bkmkstart ${tag}}`;
  const end = `{\\*\\bkmkend ${tag}}`;
  const a = rtf.indexOf(start) + start.length;
  const b = rtf.indexOf(end);
  return `${rtf.slice(0, a)}${text}${rtf.slice(b)}`;
}

describe('texte enrichi (.rtf) par l’API', () => {
  it('parcours complet : modèle → publication → aperçu → génération → modification → divergences → report (formats:rtf:import, formats:rtf:preview, formats:rtf:generate)', async () => {
    const inspected = await app.call('documents.inspectFile', { sourcePath: NOTE });
    expect(inspected.format).toBe('rtf');
    expect(inspected.slots.map((s) => s.slot)).toEqual(['actions', 'date', 'objectif', 'projet', 'redacteur', 'reference', 'responsable', 'statut']);
    const t0 = await app.call('documents.importTemplate', { sourcePath: NOTE, name: 'Note RTF', methodKey: NOTE_METHOD_KEY, typeKey: 'note' });
    expect(t0.format).toBe('rtf');
    // Métadonnées identifiantes retirées par défaut de la copie conservée.
    expect(readFileSync(t0.versions[0]!.absolutePath, 'latin1')).not.toContain('Camille Martin');
    await app.call('documents.setBindings', { versionId: t0.versions[0]!.id, bindings });
    const t = await app.call('documents.publishTemplateVersion', { versionId: t0.versions[0]!.id });

    const preview = await app.call('documents.previewTemplate', { versionId: t.versions[0]!.id, projectId });
    expect(preview.paragraphs.join('\n')).toContain('Objectif : Moderniser l’intranet');

    const g = await app.call('documents.generate', { projectId, templateId: t.id, title: 'Note générée' });
    expect(g.version.absolutePath.endsWith('.rtf')).toBe(true);
    expect(readFileSync(g.version.absolutePath, 'latin1')).toContain('{\\*\\bkmkstart pos:objectif}');
    expect((await app.call('documents.divergences', { documentId: g.document.item.id })).divergences).toEqual([]);

    // Modification dans l'éditeur (simulée) : nouvelle version externe, divergences relues par les signets.
    const open = await app.call('documents.pathToOpen', { documentId: g.document.item.id });
    writeFileSync(open.path, Buffer.from(setBookmarkText(readFileSync(open.path, 'latin1'), 'pos:objectif', '{\\uc1 Moderniser et simplifier l\\u8217?intranet}'), 'latin1'));
    expect(await app.call('documents.syncExternal', { projectId })).toEqual([{ documentId: g.document.item.id, ref: 'N-1', version: 2 }]);
    const div = await app.call('documents.divergences', { documentId: g.document.item.id });
    expect(div.unavailable).toBeNull();
    expect(div.divergences.find((d) => d.key === 'objectif')).toMatchObject({ kind: 'document_changed', documentValue: 'Moderniser et simplifier l’intranet', applicable: true });
    await app.call('documents.applyDivergence', { documentId: g.document.item.id, versionId: div.versionId, key: 'objectif' });
    expect((await app.call('projects.get', { id: projectId })).project.fields['objectif']).toBe('Moderniser et simplifier l’intranet');
    expect((await app.call('documents.search', { projectId, query: 'simplifier' }))[0]!.matchedIn).toEqual(['text']);
  });

  it('export d’un modèle : copie identique, ou copie sans métadonnées identifiantes (formats:rtf:export)', async () => {
    const t = await app.call('documents.importTemplate', { sourcePath: NOTE, name: 'Note', metadata: 'keep' });
    const same = await app.call('documents.exportTemplateFile', { versionId: t.versions[0]!.id, targetPath: join(env.root, 'copie.rtf') });
    expect(same.sha256).toBe(sha256(readFileSync(NOTE)));
    const anon = await app.call('documents.exportTemplateFile', { versionId: t.versions[0]!.id, targetPath: join(env.root, 'anonyme.rtf'), anonymize: true });
    expect(anon.removed).toEqual(['Auteur : Camille Martin', 'Dernière modification par : Dominique Durand', 'Responsable : Alex Leroy', 'Société : Exemple SA']);
    expect(readFileSync(anon.path, 'latin1')).not.toMatch(/Camille|Dominique/);
  });

  it('contenu actif : import refusé sans confirmation, accepté explicitement (formats:rtf:import)', async () => {
    const source = join(CORPUS_DIR, 'texte/objet.rtf');
    await expect(app.call('documents.importTemplate', { sourcePath: source, name: 'Objet' })).rejects.toMatchObject({ code: 'VALIDATION', details: { activeContent: expect.arrayContaining([expect.stringContaining('Objet incorporé (RTF, \\objemb)')]) } });
    expect(await app.call('documents.listTemplates')).toEqual([]);
    const t = await app.call('documents.importTemplate', { sourcePath: source, name: 'Objet', acceptActiveContent: true });
    expect(t.versions[0]!.notices.join(' ')).toContain('Ressource externe chargée à l’ouverture (champ INCLUDEPICTURE : http://exemple.invalid/suivi.png).');
  });

  it('document géré : import d’un .rtf, nouvelle version, recherche du texte (formats:rtf:import)', async () => {
    const d = await app.call('documents.importFile', { projectId, typeKey: 'note', sourcePath: NOTE, title: 'Compte rendu' });
    expect(d.versions[0]!.fileName.endsWith('.rtf')).toBe(true);
    expect((await app.call('documents.search', { projectId, query: 'accolades' }))[0]!.matchedIn).toEqual(['text']);
    const v2 = await app.call('documents.importVersion', { documentId: d.item.id, sourcePath: NOTE, note: 'Relu' });
    expect(v2.versions).toHaveLength(2);
  });
});
