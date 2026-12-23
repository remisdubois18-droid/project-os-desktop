/**
 * Chantier L, mission 3, point 2 — documents ODF à plat (`.fodt`, `.fods`, `.fodp`) par l'API réelle du module
 * Documents (SQLite temporaire) : import d'un modèle → correspondances → publication → aperçu → génération → document
 * versionné à plat → modification externe → divergences ; export anonymisé ; contenu actif (macros incorporées) refusé
 * sans confirmation, accepté explicitement ; document géré. UC-23 à UC-28.
 */
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { Binding } from '../../src/core/contracts/api/documents';
import { sha256 } from '../../src/backend/util/hash';
import { NOTE_BINDINGS, NOTE_METHOD_KEY, noteMethod } from '../fixtures/documents/method';
import { FLAT_BASIC, writeFlat } from '../fixtures/formats/flat-builder';
import { IDENTIFYING_META, ODP_TYPE, odpContentXml, odpStylesXml, ODS_TYPE, odsContentXml, OTT_TYPE, setBookmarkText } from '../fixtures/formats/odf-builder';
import { testEnv, type TestEnv } from '../helpers/backend';
import { existsSync, readFileSync, statSync } from '../../src/backend/util/fs';

let env: TestEnv;
let app: BackendApp;
let wsDir: string;
let projectId: string;

const bindings = NOTE_BINDINGS as unknown as Binding[];

beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  wsDir = join(env.workspacesDir, 'ws');
  await app.call('workspace.create', { directory: wsDir, name: 'WS' });
  await app.call('methods.importDefinition', { definition: noteMethod() });
  projectId = (await app.call('projects.create', { name: 'Refonte intranet', code: 'PRJ', methodKey: NOTE_METHOD_KEY, fields: { objectif: 'Moderniser l’intranet' } })).id;
});
afterEach(() => env.cleanup());

async function published(file: string, name: string) {
  const t = await app.call('documents.importTemplate', { sourcePath: file, name, methodKey: NOTE_METHOD_KEY, typeKey: 'note', metadata: 'keep' });
  await app.call('documents.setBindings', { versionId: t.versions[0]!.id, bindings });
  return app.call('documents.publishTemplateVersion', { versionId: t.versions[0]!.id });
}

describe('texte ODF à plat (.fodt)', () => {
  it('parcours complet : modèle → publication → aperçu → génération à plat → modification → divergences → report (formats:fodt:import, formats:fodt:preview, formats:fodt:generate)', async () => {
    const file = writeFlat(join(env.root, 'note.fodt'), { meta: IDENTIFYING_META });
    const inspected = await app.call('documents.inspectFile', { sourcePath: file });
    expect(inspected.format).toBe('fodt');
    expect(inspected.slots.map((s) => s.slot)).toEqual(['actions', 'date', 'objectif', 'projet', 'redacteur', 'reference', 'responsable', 'statut']);
    const t = await published(file, 'Note à plat');
    expect(t).toMatchObject({ format: 'fodt', publishedVersion: 1 });
    expect(t.versions[0]!.relativePath).toMatch(/\/v1-note\.fodt$/);
    expect(sha256(readFileSync(t.versions[0]!.absolutePath))).toBe(sha256(readFileSync(file)));

    const sample = await app.call('documents.previewTemplate', { versionId: t.versions[0]!.id });
    expect(sample.paragraphs.join('\n')).toContain('Objectif : ‹');
    // Aperçu : corps seulement (l'en-tête des pages maîtresses n'est pas dans l'aperçu, comme pour un paquet).
    expect(sample.paragraphs.join('\n')).not.toContain('Page de pied fixe');
    const a1 = await app.call('items.create', { projectId, typeKey: 'action', title: 'Recenser les besoins', fields: { echeance: '2026-10-15' } });

    const g = await app.call('documents.generate', { projectId, templateId: t.id, title: 'Note de lancement', fields: { redacteur: 'Camille' } });
    expect(g.version.absolutePath).toMatch(/\.fodt$/);
    expect(g.document.workingPath).toMatch(/\.fodt$/);
    const xml = readFileSync(g.version.absolutePath, 'utf8');
    expect(statSync(g.version.absolutePath).mode & 0o222).toBe(0);
    expect(xml).toMatch(/^<\?xml[^>]*\?>\s*<office:document /);
    expect(xml).toContain('<text:bookmark-start text:name="pos:objectif"/>Moderniser l’intranet<text:bookmark-end text:name="pos:objectif"/>');
    expect(xml).toContain('À compléter : responsable du projet');
    expect(xml).toContain(`pos:actions[${a1.ref}].titre`);

    // Modification dans l'éditeur (simulée sur le fichier XML) : nouvelle version externe, divergences relues.
    const open = await app.call('documents.pathToOpen', { documentId: g.document.item.id });
    writeFileSync(open.path, setBookmarkText(readFileSync(open.path, 'utf8'), 'pos:objectif', 'Moderniser et simplifier l’intranet'));
    expect(await app.call('documents.syncExternal', { projectId })).toEqual([{ documentId: g.document.item.id, ref: 'N-1', version: 2 }]);
    const div = await app.call('documents.divergences', { documentId: g.document.item.id });
    expect(div.unavailable).toBeNull();
    expect(div.divergences.find((d) => d.key === 'objectif')).toMatchObject({ kind: 'document_changed', documentValue: 'Moderniser et simplifier l’intranet', applicable: true });
    await app.call('documents.applyDivergence', { documentId: g.document.item.id, versionId: div.versionId, key: 'objectif' });
    expect((await app.call('projects.get', { id: projectId })).project.fields.objectif).toBe('Moderniser et simplifier l’intranet');
    expect((await app.call('documents.search', { projectId, query: 'simplifier' }))[0]!.matchedIn).toEqual(['text']);
  });

  it('modèle à plat (type « modèle ») : produit un document ; export anonymisé ; import par défaut sans métadonnées (formats:fodt:generate, formats:fodt:export)', async () => {
    const template = writeFlat(join(env.root, 'modele.fodt'), { type: OTT_TYPE, meta: IDENTIFYING_META });
    const t = await published(template, 'Modèle à plat');
    const g = await app.call('documents.generate', { projectId, templateId: t.id, title: 'Depuis un modèle' });
    expect(readFileSync(g.version.absolutePath, 'utf8')).toContain('office:mimetype="application/vnd.oasis.opendocument.text"');

    const target = join(env.root, 'export.fodt');
    const out = await app.call('documents.exportTemplateFile', { versionId: t.versions[0]!.id, targetPath: target, anonymize: true });
    expect(out.removed).toEqual(expect.arrayContaining(['Auteur initial : Camille Martin', 'Propriété personnalisée : Service']));
    expect((await app.call('documents.inspectFile', { sourcePath: target })).identifying).toEqual([]);
    expect(out.sha256).toBe(sha256(readFileSync(target)));

    const byDefault = await app.call('documents.importTemplate', { sourcePath: template, name: 'Sans appartenance' });
    expect(byDefault.versions[0]!.notices.join(' ')).toContain('Métadonnées identifiantes retirées de cette copie');
    expect(readFileSync(byDefault.versions[0]!.absolutePath, 'utf8')).not.toContain('Camille Martin');
  });

  it('macros incorporées : import refusé sans confirmation, rien d’écrit ; accepté explicitement (formats:fodt:import)', async () => {
    const file = writeFlat(join(env.root, 'macros.fodt'), { scripts: FLAT_BASIC });
    await expect(app.call('documents.importTemplate', { sourcePath: file, name: 'X' })).rejects.toMatchObject({
      code: 'VALIDATION',
      details: { activeContent: [expect.stringContaining('Script en ligne (macros.fodt : ooo:Basic)')] },
    });
    expect(await app.call('documents.listTemplates')).toEqual([]);
    expect(existsSync(join(wsDir, 'files', 'documents', 'modeles'))).toBe(false);
    const t = await app.call('documents.importTemplate', { sourcePath: file, name: 'Avec macros', acceptActiveContent: true });
    expect(t.versions[0]!.notices.join(' ')).toContain('Contenu actif : Script en ligne');
    // Les macros sont conservées telles quelles dans la copie (jamais exécutées, jamais retirées sans le dire).
    expect(readFileSync(t.versions[0]!.absolutePath, 'utf8')).toContain('Shell(&quot;calc&quot;)'.replace(/&quot;/g, '"'));
  });

  it('document géré : fichier .fodt importé, texte cherchable (formats:fodt:import)', async () => {
    const d = await app.call('documents.importFile', { projectId, typeKey: 'note', sourcePath: writeFlat(join(env.root, 'recu.fodt')), title: 'Note reçue' });
    expect(d.workingPath).toMatch(/\.fodt$/);
    expect((await app.call('documents.search', { projectId, query: 'page de pied' }))[0]!.matchedIn).toEqual(['text']);
  });
});

describe.each([
  { format: 'fods', type: ODS_TYPE, content: odsContentXml(), styles: undefined, expected: 'Objectif | Moderniser l’intranet' },
  { format: 'fodp', type: ODP_TYPE, content: odpContentXml(), styles: odpStylesXml(), expected: 'Objectif : Moderniser l’intranet' },
])('$format : classeur et présentation à plat', (k) => {
  it(`import, aperçu, génération à plat relue, export anonymisé (formats:${k.format}:import, formats:${k.format}:preview, formats:${k.format}:generate, formats:${k.format}:export)`, async () => {
    const file = writeFlat(join(env.root, `note.${k.format}`), { type: k.type, content: k.content, ...(k.styles ? { styles: k.styles } : {}), meta: IDENTIFYING_META });
    const t = await published(file, `Note ${k.format}`);
    expect(t.format).toBe(k.format);
    const preview = await app.call('documents.previewTemplate', { versionId: t.versions[0]!.id, projectId });
    expect(preview.paragraphs.join('\n')).toContain(k.expected);
    const g = await app.call('documents.generate', { projectId, templateId: t.id, title: 'Généré' });
    expect(g.version.absolutePath.endsWith(`.${k.format}`)).toBe(true);
    expect(readFileSync(g.version.absolutePath, 'utf8')).toContain(`office:mimetype="${k.type}"`);
    expect((await app.call('documents.divergences', { documentId: g.document.item.id })).divergences).toEqual([]);
    const target = join(env.root, `export.${k.format}`);
    const out = await app.call('documents.exportTemplateFile', { versionId: t.versions[0]!.id, targetPath: target, anonymize: true });
    expect(out.removed).toContain('Auteur initial : Camille Martin');
    expect((await app.call('documents.inspectFile', { sourcePath: target })).identifying).toEqual([]);
  });
});
