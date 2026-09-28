/**
 * Chantier L, mission 2 (FMT-3) — modèles de présentations `.pptx`, `.potx`, `.ppsx`, `.odp`, `.otp` par l'API réelle
 * du module Documents (SQLite temporaire) : import → correspondances → publication → aperçu (texte des diapositives) →
 * génération (présentation versionnée, tableau à ligne répétée, notes) → export sans métadonnées identifiantes ;
 * relecture des valeurs : par les signets pour ODF, indisponible et dite pour PowerPoint ; contenu actif refusé sans
 * confirmation. UC-23 à UC-28.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { Binding } from '../../src/core/contracts/api/documents';
import { sha256 } from '../../src/backend/util/hash';
import { NOTE_BINDINGS, NOTE_METHOD_KEY, noteMethod } from '../fixtures/documents/method';
import { CORPUS_DIR } from '../fixtures/formats/corpus';
import { editZip, readZipPart, setBookmarkText, writeZip } from '../fixtures/formats/odf-builder';
import { pptxEntries } from '../fixtures/formats/pptx-builder';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
let app: BackendApp;
let projectId: string;

const bindings = NOTE_BINDINGS as unknown as Binding[];
const corpus = (f: string) => join(CORPUS_DIR, 'presentation', f);

beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
  await app.call('methods.importDefinition', { definition: noteMethod() });
  projectId = (await app.call('projects.create', { name: 'Refonte intranet', code: 'PRJ', methodKey: NOTE_METHOD_KEY, fields: { objectif: 'Moderniser l’intranet' } })).id;
});
afterEach(() => env.cleanup());

async function published(file: string, name = 'Présentation') {
  const t = await app.call('documents.importTemplate', { sourcePath: corpus(file), name, methodKey: NOTE_METHOD_KEY, typeKey: 'note', metadata: 'keep' });
  await app.call('documents.setBindings', { versionId: t.versions[0]!.id, bindings });
  return app.call('documents.publishTemplateVersion', { versionId: t.versions[0]!.id });
}

describe('présentation PowerPoint (.pptx, .potx, .ppsx)', () => {
  it('parcours .pptx : modèle → publication → aperçu → génération (tableau à ligne répétée, notes) ; divergences indisponibles et dites (formats:pptx:import, formats:pptx:preview, formats:pptx:generate)', async () => {
    const inspected = await app.call('documents.inspectFile', { sourcePath: corpus('note.pptx') });
    expect(inspected.format).toBe('pptx');
    expect(inspected.slots.map((s) => s.slot)).toEqual(['actions', 'date', 'objectif', 'projet', 'redacteur', 'reference', 'responsable', 'statut']);
    expect(inspected.problems).toEqual([]);
    expect(inspected.activeContent).toEqual([]);
    const t = await published('note.pptx');
    expect(t).toMatchObject({ format: 'pptx', publishedVersion: 1 });
    expect(sha256(readFileSync(t.versions[0]!.absolutePath))).toBe(sha256(readFileSync(corpus('note.pptx'))));

    await app.call('items.create', { projectId, typeKey: 'action', title: 'Recenser les besoins' });
    await app.call('items.create', { projectId, typeKey: 'action', title: 'Rédiger le cahier des charges' });
    const preview = await app.call('documents.previewTemplate', { versionId: t.versions[0]!.id, projectId });
    expect(preview.paragraphs.slice(0, 3)).toEqual(['Diapositive 1', 'Note — Refonte intranet', 'Objectif : Moderniser l’intranet']);
    expect(preview.paragraphs).toContain('Diapositive 2');
    expect(preview.paragraphs).toContain('Rédiger le cahier des charges');

    const g = await app.call('documents.generate', { projectId, templateId: t.id, title: 'Présentation de lancement' });
    expect(g.version.absolutePath).toMatch(/\.pptx$/);
    expect(g.report.missing.map((m) => m.label)).toContain('Projet — Responsable du projet');
    const slide1 = readZipPart(g.version.absolutePath, 'ppt/slides/slide1.xml');
    expect(slide1).toContain('<a:t>Moderniser l’intranet</a:t>');
    expect(slide1).toContain('[Valeur absente : Projet — Responsable du projet]');
    expect(slide1).not.toContain('{{');
    const slide2 = readZipPart(g.version.absolutePath, 'ppt/slides/slide2.xml');
    expect(slide2.match(/<a:tr /g)).toHaveLength(3);
    expect(slide2).toContain('Rédiger le cahier des charges');
    expect(readZipPart(g.version.absolutePath, 'ppt/notesSlides/notesSlide1.xml')).toMatch(/<a:t>Référence <\/a:t><\/a:r><a:r>.*<a:t>N-1<\/a:t>/);

    // Modification dans PowerPoint (simulée) : nouvelle version conservée, texte cherchable ; relecture indisponible et dite.
    editZip(g.document.workingPath!, (x, name) => (name === 'ppt/slides/slide1.xml' ? x.replace('Moderniser l’intranet', 'Objectif revu en séance') : x));
    expect(await app.call('documents.syncExternal', { projectId })).toEqual([{ documentId: g.document.item.id, ref: 'N-1', version: 2 }]);
    const div = await app.call('documents.divergences', { documentId: g.document.item.id });
    expect(div.divergences).toEqual([]);
    expect(div.unavailable).toContain('La relecture des valeurs d’un document .pptx n’est pas prise en charge');
    expect((await app.call('projects.get', { id: projectId })).project.fields.objectif).toBe('Moderniser l’intranet');
    expect((await app.call('documents.search', { projectId, query: 'revu en séance' }))[0]!.matchedIn).toEqual(['text']);
  });

  it('modèle .potx et diaporama .ppsx : acceptés, produisent une présentation .pptx (type du paquet converti) (formats:pptx:import, formats:pptx:generate)', async () => {
    for (const file of ['note.potx', 'note.ppsx']) {
      const t = await published(file, file);
      expect(t.format).toBe('pptx');
      const g = await app.call('documents.generate', { projectId, templateId: t.id, title: `Depuis ${file}` });
      expect(g.version.absolutePath).toMatch(/\.pptx$/);
      const types = readZipPart(g.version.absolutePath, '[Content_Types].xml');
      expect(types).toContain('presentationml.presentation.main+xml');
      expect(types).not.toMatch(/presentationml\.(template|slideshow)\.main\+xml/);
    }
  });

  it('aide à la relecture : diapositives, notes, dispositions et masques', async () => {
    const t = await app.call('documents.importTemplate', { sourcePath: corpus('note.pptx'), name: 'Relecture' });
    const review = await app.call('documents.reviewTemplate', { templateId: t.id });
    expect(review.texts.map((x) => x.part)).toEqual(expect.arrayContaining(['Diapositives']));
    expect(review.texts).toContainEqual({ part: 'Diapositives', text: 'Actions' });
  });

  it('contenu actif (objet lié hors du paquet, objet incorporé) : refusé sans confirmation, jamais exécuté (formats:pptx:import)', async () => {
    await expect(app.call('documents.importTemplate', { sourcePath: corpus('objet-lie.pptx'), name: 'X' })).rejects.toMatchObject({
      code: 'VALIDATION',
      details: { activeContent: expect.arrayContaining([expect.stringContaining('Objet incorporé (ppt/embeddings/oleObject1.bin)')]) },
    });
    expect(await app.call('documents.listTemplates')).toEqual([]);
    const t = await app.call('documents.importTemplate', { sourcePath: corpus('objet-lie.pptx'), name: 'Accepté', acceptActiveContent: true });
    expect(t.versions[0]!.notices.some((n) => n.startsWith('Contenu actif : '))).toBe(true);
  });

  it('export d’une copie sans métadonnées identifiantes ; import par défaut sans elles (formats:pptx:export)', async () => {
    const plain = await app.call('documents.importTemplate', { sourcePath: corpus('note.pptx'), name: 'Sans métadonnées' });
    expect(plain.versions[0]!.notices.join(' ')).toContain('Métadonnées identifiantes retirées de cette copie');
    const kept = await app.call('documents.importTemplate', { sourcePath: corpus('note.potx'), name: 'Avec métadonnées', metadata: 'keep' });
    const target = join(env.root, 'partage.potx');
    const out = await app.call('documents.exportTemplateFile', { versionId: kept.versions[0]!.id, targetPath: target, anonymize: true });
    expect(out.removed).toEqual(expect.arrayContaining(['Auteur : Camille Martin', 'Société : Exemple SA']));
    expect((await app.call('documents.inspectFile', { sourcePath: target })).identifying).toEqual([]);
  });
});

describe('présentation ODF (.odp, .otp)', () => {
  it('parcours .odp : modèle → publication → aperçu → génération → modification → divergences par les signets (formats:odp:import, formats:odp:preview, formats:odp:generate)', async () => {
    const inspected = await app.call('documents.inspectFile', { sourcePath: corpus('note.odp') });
    expect(inspected.format).toBe('odp');
    expect(inspected.slots).toHaveLength(8);
    const t = await published('note.odp');
    expect(t).toMatchObject({ format: 'odp', publishedVersion: 1 });
    await app.call('items.create', { projectId, typeKey: 'action', title: 'Recenser les besoins' });
    const preview = await app.call('documents.previewTemplate', { versionId: t.versions[0]!.id, projectId });
    expect(preview.paragraphs).toContain('Objectif : Moderniser l’intranet');

    const g = await app.call('documents.generate', { projectId, templateId: t.id, title: 'Présentation ODF' });
    expect(g.version.absolutePath).toMatch(/\.odp$/);
    expect(readZipPart(g.version.absolutePath, 'mimetype')).toBe('application/vnd.oasis.opendocument.presentation');
    const content = readZipPart(g.version.absolutePath, 'content.xml');
    expect(content).toContain('<text:bookmark-start text:name="pos:objectif"/>Moderniser l’intranet<text:bookmark-end text:name="pos:objectif"/>');
    expect(content).toContain('Recenser les besoins');

    editZip(g.document.workingPath!, (x, name) => (name === 'content.xml' ? setBookmarkText(x, 'pos:objectif', 'Objectif revu') : x));
    await app.call('documents.syncExternal', { projectId });
    const div = await app.call('documents.divergences', { documentId: g.document.item.id });
    expect(div.unavailable).toBeNull();
    expect(div.divergences.find((d) => d.key === 'objectif')).toMatchObject({ kind: 'document_changed', documentValue: 'Objectif revu' });
  });

  it('modèle .otp : produit une présentation .odp ; export anonymisé (formats:odp:import, formats:odp:generate, formats:odp:export)', async () => {
    const t = await published('note.otp', 'Modèle ODF');
    expect(t.versions[0]!.relativePath).toMatch(/\.otp$/);
    const g = await app.call('documents.generate', { projectId, templateId: t.id, title: 'Depuis un modèle ODF' });
    expect(g.version.absolutePath).toMatch(/\.odp$/);
    expect(readZipPart(g.version.absolutePath, 'mimetype')).toBe('application/vnd.oasis.opendocument.presentation');
    expect(readZipPart(g.version.absolutePath, 'META-INF/manifest.xml')).not.toContain('presentation-template');

    const target = join(env.root, 'partage.otp');
    const out = await app.call('documents.exportTemplateFile', { versionId: t.versions[0]!.id, targetPath: target, anonymize: true });
    expect(out.removed.length).toBeGreaterThan(0);
    expect((await app.call('documents.inspectFile', { sourcePath: target })).identifying).toEqual([]);
  });
});

describe('relance 1 de la mission 2 : action PowerPoint qui lance un programme (M2-L-3)', () => {
  const withProgram = (path: string) => {
    const slide = pptxEntries().find((e) => e.name === 'ppt/slides/slide1.xml')!.data.toString('utf8').replace('<p:cNvPr id="2" name="Titre 1"/>', '<p:cNvPr id="2" name="Titre 1"><a:hlinkClick r:id="rIdX9" action="ppaction://program"/></p:cNvPr>');
    return writeZip(path, pptxEntries({ slides: [slide], extraRels: [['rIdX9', 'hyperlink', 'file:///C:/Windows/System32/calc.exe']] }));
  };

  it('import d’un modèle refusé sans confirmation (formats:pptx:import)', async () => {
    await expect(app.call('documents.importTemplate', { sourcePath: withProgram(join(env.root, 'programme.pptx')), name: 'X' })).rejects.toMatchObject({
      code: 'VALIDATION',
      details: { activeContent: [expect.stringContaining('ppaction://program')] },
    });
    expect(await app.call('documents.listTemplates')).toEqual([]);
  });
});

describe('relance 2 de la mission 2 : action au survol d’un texte (M2R1-L-3)', () => {
  it('`a:hlinkMouseOver` qui lance un programme : import refusé sans confirmation (formats:pptx:import)', async () => {
    const slide = pptxEntries().find((e) => e.name === 'ppt/slides/slide1.xml')!.data.toString('utf8').replace('<a:rPr lang="fr-FR" dirty="0"/><a:t>Note — {{pro</a:t>', '<a:rPr lang="fr-FR" dirty="0"><a:hlinkMouseOver r:id="" action="ppaction://program"/></a:rPr><a:t>Note — {{pro</a:t>');
    const path = writeZip(join(env.root, 'survol.pptx'), pptxEntries({ slides: [slide] }));
    await expect(app.call('documents.importTemplate', { sourcePath: path, name: 'X' })).rejects.toMatchObject({ code: 'VALIDATION', details: { activeContent: [expect.stringContaining('ppaction://program')] } });
    expect(await app.call('documents.listTemplates')).toEqual([]);
  });
});

