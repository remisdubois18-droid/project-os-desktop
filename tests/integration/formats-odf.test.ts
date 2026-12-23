/**
 * Chantier L, lot FMT-1 — ODF texte (`.odt`, `.ott`) par l'API réelle du module Documents (SQLite temporaire), avec
 * les mêmes garanties que le DOCX : import d'un modèle → correspondances → publication → génération → document
 * versionné → modification externe → divergences → report ; aperçu ; export anonymisé ; document géré ; refus
 * expliqués (paquet corrompu, autre type ODF, contenu actif sans confirmation). UC-23 à UC-28.
 */
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { Binding } from '../../src/core/contracts/api/documents';
import { sha256 } from '../../src/backend/util/hash';
import { NOTE_BINDINGS, NOTE_METHOD_KEY, noteMethod } from '../fixtures/documents/method';
import { CORPUS_DIR } from '../fixtures/formats/corpus';
import { IDENTIFYING_PROPS, writeDocx } from '../fixtures/documents/docx-builder';
import { editZip, readZipPart, setBookmarkText, writeZip, zipEntries } from '../fixtures/formats/odf-builder';
import { testEnv, type TestEnv } from '../helpers/backend';
import { copyFileSync, existsSync, readFileSync, statSync } from '../../src/backend/util/fs';

let env: TestEnv;
let app: BackendApp;
let wsDir: string;
let projectId: string;

const bindings = NOTE_BINDINGS as unknown as Binding[];
const corpus = (f: string) => join(CORPUS_DIR, 'texte', f);
/** Ajoute des parties à un paquet existant. */
const addParts = (file: string, parts: { name: string; data: Buffer }[]) => writeZip(file, [...zipEntries(file).map(({ name, data }) => ({ name, data })), ...parts]);

beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  wsDir = join(env.workspacesDir, 'ws');
  await app.call('workspace.create', { directory: wsDir, name: 'WS' });
  await app.call('methods.importDefinition', { definition: noteMethod() });
  projectId = (await app.call('projects.create', { name: 'Refonte intranet', code: 'PRJ', methodKey: NOTE_METHOD_KEY, fields: { objectif: 'Moderniser l’intranet' } })).id;
});
afterEach(() => env.cleanup());

async function published(file: string, name = 'Note ODF') {
  const t = await app.call('documents.importTemplate', { sourcePath: corpus(file), name, methodKey: NOTE_METHOD_KEY, typeKey: 'note', metadata: 'keep' });
  await app.call('documents.setBindings', { versionId: t.versions[0]!.id, bindings });
  return app.call('documents.publishTemplateVersion', { versionId: t.versions[0]!.id });
}

describe('modèle ODF texte : import, aperçu, génération, divergences', () => {
  it('parcours complet .odt : modèle → publication → génération → modification dans l’éditeur → nouvelle version → divergences → report (formats:odt:import, formats:odt:preview, formats:odt:generate)', async () => {
    // Inspection préalable (rien n'est écrit) puis import : format « odt », emplacements, fichier conservé à l'identique.
    const inspected = await app.call('documents.inspectFile', { sourcePath: corpus('note.odt') });
    expect(inspected.format).toBe('odt');
    expect(inspected.slots.map((s) => s.slot)).toEqual(['actions', 'date', 'objectif', 'projet', 'redacteur', 'reference', 'responsable', 'statut']);
    expect(existsSync(join(wsDir, 'files', 'documents', 'modeles'))).toBe(false);
    const t = await published('note.odt');
    expect(t).toMatchObject({ format: 'odt', publishedVersion: 1 });
    expect(t.versions[0]!.relativePath).toMatch(/\/v1-note\.odt$/);
    expect(sha256(readFileSync(t.versions[0]!.absolutePath))).toBe(sha256(readFileSync(corpus('note.odt'))));

    // Aperçu : données d'exemple, puis données du projet (valeur absente signalée).
    const sample = await app.call('documents.previewTemplate', { versionId: t.versions[0]!.id });
    expect(sample.mode).toBe('sample');
    expect(sample.paragraphs.join('\n')).toContain('Objectif : ‹');
    const a1 = await app.call('items.create', { projectId, typeKey: 'action', title: 'Recenser les besoins', fields: { echeance: '2026-10-15' } });
    const real = await app.call('documents.previewTemplate', { versionId: t.versions[0]!.id, projectId });
    expect(real.paragraphs).toContain('Objectif : Moderniser l’intranet');
    expect(real.report.missing.map((m) => m.label)).toContain('Projet — Responsable du projet');

    // Génération : document .odt versionné, lecture seule ; valeurs dans des signets ; marqueur surligné.
    const g = await app.call('documents.generate', { projectId, templateId: t.id, title: 'Note de lancement', fields: { redacteur: 'Camille' } });
    expect(g.document.item).toMatchObject({ ref: 'N-1', typeKey: 'note' });
    expect(g.version.absolutePath).toMatch(/\.odt$/);
    expect(g.document.workingPath).toMatch(/\.odt$/);
    expect(statSync(g.version.absolutePath).mode & 0o222).toBe(0);
    expect(g.report.missing.map((m) => m.label)).toEqual(['Projet — Responsable du projet']);
    const content = readZipPart(g.version.absolutePath, 'content.xml');
    expect(content).toContain('<text:bookmark-start text:name="pos:objectif"/>Moderniser l’intranet<text:bookmark-end text:name="pos:objectif"/>');
    expect(content).toContain('À compléter : responsable du projet');
    expect(content).toContain('text:style-name="pos-valeur-absente"');
    expect(content).toContain(`pos:actions[${a1.ref}].titre`);
    expect(readZipPart(g.version.absolutePath, 'styles.xml')).toContain('N-1');
    const entries = zipEntries(g.version.absolutePath);
    expect(entries[0]).toMatchObject({ name: 'mimetype', method: 0 });
    expect(entries[0]!.data.toString()).toBe('application/vnd.oasis.opendocument.text');

    // Modification dans l'éditeur (simulée) : nouvelle version « externe », version 1 intacte.
    const open = await app.call('documents.pathToOpen', { documentId: g.document.item.id });
    editZip(open.path, (x, name) => (name === 'content.xml' ? setBookmarkText(setBookmarkText(x, 'pos:objectif', 'Moderniser et <text:span text:style-name="T2">simplifier</text:span> l’intranet'), `pos:actions[${a1.ref}].titre`, 'Recenser les besoins des services') : x));
    expect(await app.call('documents.syncExternal', { projectId })).toEqual([{ documentId: g.document.item.id, ref: 'N-1', version: 2 }]);
    const d2 = await app.call('documents.get', { documentId: g.document.item.id });
    expect(d2.versions.map((v) => [v.version, v.source, v.intact])).toEqual([
      [1, 'generated', true],
      [2, 'external', true],
    ]);
    expect(sha256(readFileSync(d2.versions[0]!.absolutePath))).toBe(g.version.sha256);

    // Divergences relues depuis les signets, avec provenance ; aucune correction silencieuse.
    const div = await app.call('documents.divergences', { documentId: g.document.item.id });
    const byKey = Object.fromEntries(div.divergences.map((d) => [d.key, d]));
    expect(byKey.objectif).toMatchObject({ kind: 'document_changed', documentValue: 'Moderniser et simplifier l’intranet', referenceValue: 'Moderniser l’intranet', applicable: true });
    expect(byKey[`actions[${a1.ref}].titre`]).toMatchObject({ kind: 'document_changed', itemId: a1.id });
    expect((await app.call('projects.get', { id: projectId })).project.fields.objectif).toBe('Moderniser l’intranet');
    await app.call('documents.applyDivergence', { documentId: g.document.item.id, versionId: div.versionId, key: 'objectif' });
    expect((await app.call('projects.get', { id: projectId })).project.fields.objectif).toBe('Moderniser et simplifier l’intranet');

    // Recherche plein texte dans le document ODF.
    const hit = (await app.call('documents.search', { projectId, query: 'des services' }))[0]!;
    expect(hit.matchedIn).toEqual(['text']);

    // Persistance après réouverture.
    const before = await app.call('documents.get', { documentId: g.document.item.id });
    app.dispose();
    app = env.makeApp();
    await app.call('workspace.open', { directory: wsDir });
    expect(await app.call('documents.get', { documentId: g.document.item.id })).toEqual(before);
  });

  it('modèle .ott : accepté comme modèle, produit un document .odt (type du paquet et du manifeste convertis) (formats:ott:import, formats:ott:preview, formats:ott:generate)', async () => {
    const t = await published('note.ott', 'Modèle ODF');
    expect(t).toMatchObject({ format: 'odt' });
    expect(t.versions[0]!.relativePath).toMatch(/\.ott$/);
    const preview = await app.call('documents.previewTemplate', { versionId: t.versions[0]!.id });
    expect(preview.paragraphs.join('\n')).toContain('Responsable : ‹');
    const g = await app.call('documents.generate', { projectId, templateId: t.id, title: 'Depuis un modèle' });
    expect(g.version.absolutePath).toMatch(/\.odt$/);
    expect(readZipPart(g.version.absolutePath, 'mimetype')).toBe('application/vnd.oasis.opendocument.text');
    expect(readZipPart(g.version.absolutePath, 'META-INF/manifest.xml')).not.toContain('text-template');
    expect(readZipPart(g.version.absolutePath, 'content.xml')).toContain('pos:objectif');
    expect((await app.call('documents.divergences', { documentId: g.document.item.id })).unavailable).toBeNull();
  });

  it('nouvelle version d’un modèle : même format exigé (ODT pour ODT, jamais un DOCX à la place)', async () => {
    const t = await published('note.odt');
    await expect(app.call('documents.importTemplateVersion', { templateId: t.id, sourcePath: corpus('note.docx') })).rejects.toMatchObject({ code: 'VALIDATION', message: expect.stringContaining('même format') });
    const next = await app.call('documents.importTemplateVersion', { templateId: t.id, sourcePath: corpus('note.ott') });
    expect(next.draftVersion).toBe(2);
  });
});

describe('export et métadonnées', () => {
  it('import par défaut : métadonnées identifiantes retirées de la copie (dites) ; export anonymisé d’une version ; source intacte (formats:odt:export, formats:ott:export)', async () => {
    const source = readFileSync(corpus('note.odt'));
    const t = await app.call('documents.importTemplate', { sourcePath: corpus('note.odt'), name: 'Sans appartenance' });
    expect(t.versions[0]!.notices).toEqual([expect.stringContaining('1 image dans le modèle'), expect.stringMatching(/Métadonnées identifiantes retirées de cette copie : .*Auteur initial : Camille Martin.*Propriété personnalisée : Service/)]);
    expect(readZipPart(t.versions[0]!.absolutePath, 'meta.xml')).not.toContain('Camille Martin');
    expect(readFileSync(corpus('note.odt')).equals(source)).toBe(true);

    const kept = await app.call('documents.importTemplate', { sourcePath: corpus('note.ott'), name: 'Avec métadonnées', metadata: 'keep' });
    const target = join(env.root, 'export.ott');
    const out = await app.call('documents.exportTemplateFile', { versionId: kept.versions[0]!.id, targetPath: target, anonymize: true });
    expect(out.removed).toEqual(expect.arrayContaining(['Auteur : Dominique Durand', 'Propriété personnalisée : Service']));
    expect((await app.call('documents.inspectFile', { sourcePath: target })).identifying).toEqual([]);
    expect(out.sha256).toBe(sha256(readFileSync(target)));
    await expect(app.call('documents.exportTemplateFile', { versionId: kept.versions[0]!.id, targetPath: target })).rejects.toMatchObject({ code: 'CONFLICT' });
  });

  it('aide à la relecture d’un modèle ODF de l’espace : texte visible hors emplacements, en-tête et pied, image', async () => {
    const t = await app.call('documents.importTemplate', { sourcePath: corpus('note.odt'), name: 'Relecture' });
    const review = await app.call('documents.reviewTemplate', { templateId: t.id });
    expect(review.texts).toContainEqual({ part: 'Corps du document', text: 'Rédacteur : […] — statut […]' });
    expect(review.texts).toContainEqual({ part: 'En-tête et pied de page', text: 'Page de pied fixe' });
    expect(review.images).toEqual([{ name: 'logo.png', bytes: expect.any(Number) }]);
  });
});

describe('document géré et refus expliqués', () => {
  it('fichier .odt importé comme document géré, puis nouvelle version ; texte cherchable (formats:odt:import)', async () => {
    const d = await app.call('documents.importFile', { projectId, typeKey: 'note', sourcePath: corpus('note.odt'), title: 'Note reçue' });
    expect(d.workingPath).toMatch(/\.odt$/);
    expect((await app.call('documents.search', { projectId, query: 'page de pied' }))[0]!.matchedIn).toEqual(['text']);
    const v2 = await app.call('documents.importVersion', { documentId: d.item.id, sourcePath: corpus('note.odt') });
    expect(v2.currentVersion).toBe(2);
    await expect(app.call('documents.importVersion', { documentId: d.item.id, sourcePath: corpus('note.docx') })).rejects.toMatchObject({ code: 'VALIDATION' });
  });

  it('refus sans rien écrire : paquet corrompu, classeur renommé, contenu actif sans confirmation ; accepté explicitement', async () => {
    await expect(app.call('documents.importTemplate', { sourcePath: corpus('corrompu.odt'), name: 'X' })).rejects.toMatchObject({ code: 'VALIDATION', message: expect.stringContaining('n’est pas un texte ODF') });
    await expect(app.call('documents.importTemplate', { sourcePath: corpus('tableur.odt'), name: 'X' })).rejects.toMatchObject({
      code: 'VALIDATION',
      details: { detail: expect.stringContaining('texte ODF attendu') },
    });
    await expect(app.call('documents.importTemplate', { sourcePath: corpus('macros.odt'), name: 'X' })).rejects.toMatchObject({
      code: 'VALIDATION',
      details: { activeContent: expect.arrayContaining([expect.stringContaining('Macros (Basic/Standard/Module1.xml)')]) },
    });
    await expect(app.call('documents.importTemplate', { sourcePath: corpus('modele-attache.odt'), name: 'X' })).rejects.toMatchObject({
      code: 'VALIDATION',
      details: { activeContent: ['Ressource externe chargée à l’ouverture (modèle attaché : ../modeles/exemple.ott).'] },
    });
    expect(await app.call('documents.listTemplates')).toEqual([]);
    expect(existsSync(join(wsDir, 'files', 'documents', 'modeles'))).toBe(false);
    // Confirmation explicite : importé ; le modèle attaché, aussi métadonnée identifiante, est retiré de la copie par défaut.
    const attached = await app.call('documents.importTemplate', { sourcePath: corpus('modele-attache.odt'), name: 'Rattaché', acceptActiveContent: true });
    expect(readZipPart(attached.versions[0]!.absolutePath, 'meta.xml')).not.toContain('meta:template');
    const accepted = await app.call('documents.importTemplate', { sourcePath: corpus('lien-externe.odt'), name: 'Accepté', acceptActiveContent: true });
    expect(accepted.versions[0]!.notices.filter((n) => n.startsWith('Contenu actif : '))).toHaveLength(2);
    const [ev] = await app.call('history.list', { entityId: accepted.id, limit: 1 });
    expect(ev!.data).toMatchObject({ activeContent: expect.arrayContaining([expect.stringContaining('image liée')]) });
  });
});

describe('relance 2 (R1-L-1, R1-L-3) : fichiers réels de LibreOffice et parties UTF-16', () => {
  it('ODT à macros (en-têtes Basic réels) : confirmé, importé AVEC retrait des métadonnées, et versé à la bibliothèque générique (formats:odt:import)', async () => {
    const inspected = await app.call('documents.inspectFile', { sourcePath: corpus('macros.odt') });
    expect(inspected.unreadable).toEqual([]);
    expect(inspected.activeContent.join('\n')).not.toMatch(/Partie illisible/);
    expect(inspected.activeContent[0]).toBe('Macros (Basic/Standard/Module1.xml) : du code que l’application qui ouvre le fichier peut exécuter.');
    const t = await app.call('documents.importTemplate', { sourcePath: corpus('macros.odt'), name: 'Avec macros', acceptActiveContent: true });
    expect(t.versions[0]!.notices.join(' ')).toContain('Contenu actif');
    const lib = await app.call('documents.importTemplate', { sourcePath: corpus('macros.odt'), name: 'Bibliothèque', library: true, acceptActiveContent: true });
    expect(lib.scope).toBe('library');
  });

  it('index de bibliothèque Basic vide et partie XML vide : ni contenu actif, ni partie illisible ; import par défaut', async () => {
    const inspected = await app.call('documents.inspectFile', { sourcePath: corpus('bibliotheque-vide.odt') });
    expect(inspected.activeContent).toEqual([]);
    expect(inspected.unreadable).toEqual([]);
    const t = await app.call('documents.importTemplate', { sourcePath: corpus('bibliotheque-vide.odt'), name: 'Index vide' });
    expect(readZipPart(t.versions[0]!.absolutePath, 'meta.xml')).not.toContain('Camille Martin');
  });

  it('DOCX avec une partie en UTF-16 (BOM) : lue, importée par défaut avec retrait ; partie illisible lue par le retrait : refus explicite (formats:docx:import)', async () => {
    const utf16 = Buffer.concat([Buffer.from([0xff, 0xfe]), Buffer.from('<?xml version="1.0" encoding="UTF-16"?><ds:datastoreItem xmlns:ds="urn:exemple"/>', 'utf16le')]);
    const file = writeDocx(join(env.root, 'utf16.docx'), undefined, undefined, IDENTIFYING_PROPS);
    addParts(file, [{ name: 'customXml/item1.xml', data: utf16 }]);
    const inspected = await app.call('documents.inspectFile', { sourcePath: file });
    expect(inspected.unreadable).toEqual([]);
    const t = await app.call('documents.importTemplate', { sourcePath: file, name: 'UTF-16' });
    expect(t.versions[0]!.notices.join(' ')).toContain('Métadonnées identifiantes retirées de cette copie');

    // Relance 3 (R2-L-1) : toute partie XML que le retrait lit bloque le retrait quand elle est illisible.
    const odd = writeDocx(join(env.root, 'illisible.docx'), undefined, undefined, IDENTIFYING_PROPS);
    addParts(odd, [{ name: 'customXml/item1.xml', data: Buffer.from('<?xml version="1.0" encoding="UTF-7"?><x/>') }]);
    const i2 = await app.call('documents.inspectFile', { sourcePath: odd });
    expect(i2.unreadable).toEqual([{ part: 'customXml/item1.xml', reason: expect.stringContaining('UTF-7'), metadata: true }]);
    expect(i2.remarks.find((r) => r.code === 'identifying_metadata')?.message).toContain('leur retrait est impossible tant que customXml/item1.xml reste illisible');
    await expect(app.call('documents.importTemplate', { sourcePath: odd, name: 'Partie illisible' })).rejects.toMatchObject({
      code: 'VALIDATION',
      details: { unreadable: [{ part: 'customXml/item1.xml', metadata: true }] },
    });
    const kept = await app.call('documents.importTemplate', { sourcePath: odd, name: 'Conservé', metadata: 'keep' });
    expect(kept.versions[0]!.status).toBe('draft');
  });

  it('ODT : partie de configuration de l’interface illisible (hors métadonnées) : signalée, retrait possible après confirmation', async () => {
    const file = join(env.root, 'config.odt');
    copyFileSync(corpus('note.odt'), file);
    addParts(file, [{ name: 'Configurations2/menubar/menubar.xml', data: Buffer.from('<?xml version="1.0" encoding="UTF-7"?><x/>') }]);
    const i = await app.call('documents.inspectFile', { sourcePath: file });
    expect(i.unreadable).toEqual([{ part: 'Configurations2/menubar/menubar.xml', reason: expect.stringContaining('UTF-7'), metadata: false }]);
    expect(i.remarks.find((r) => r.code === 'unreadable_part')?.message).toContain('leur retrait reste possible');
    const t = await app.call('documents.importTemplate', { sourcePath: file, name: 'Config', acceptActiveContent: true });
    expect(t.versions[0]!.notices.join(' ')).toContain('Métadonnées identifiantes retirées de cette copie');
  });

  it('export d’un modèle : jamais dans le dossier de l’espace (règle commune, R3-K-2)', async () => {
    const t = await app.call('documents.importTemplate', { sourcePath: corpus('note.odt'), name: 'Export' });
    await expect(app.call('documents.exportTemplateFile', { versionId: t.versions[0]!.id, targetPath: join(wsDir, 'files', 'projets', 'copie.odt') })).rejects.toMatchObject({
      code: 'VALIDATION',
      message: expect.stringContaining('en dehors du dossier de l’Espace de travail'),
    });
    expect(existsSync(join(wsDir, 'files', 'projets', 'copie.odt'))).toBe(false);
    expect((await app.call('documents.exportTemplateFile', { versionId: t.versions[0]!.id, targetPath: join(env.root, 'copie.odt') })).path).toBe(join(env.root, 'copie.odt'));
  });
});
