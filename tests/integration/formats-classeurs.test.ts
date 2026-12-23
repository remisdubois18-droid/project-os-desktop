/**
 * Chantier L, mission 2 (FMT-2, partie modèles) — modèles de classeurs `.xlsx`, `.xltx`, `.ods`, `.ots` par l'API
 * réelle du module Documents (SQLite temporaire) : import → correspondances → publication → aperçu → génération →
 * modification dans le tableur (simulée) → divergences relues (noms définis `_pos.…` pour Excel, signets pour ODF) ;
 * valeurs toujours écrites comme du texte (injection de formule impossible) ; ligne de liste mal placée refusée à la
 * publication ; contenu actif refusé sans confirmation ; export sans métadonnées identifiantes. UC-23 à UC-28.
 */
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { Binding } from '../../src/core/contracts/api/documents';
import { sha256 } from '../../src/backend/util/hash';
import { NOTE_BINDINGS, NOTE_METHOD_KEY, noteMethod } from '../fixtures/documents/method';
import { CORPUS_DIR } from '../fixtures/formats/corpus';
import { editZip, readZipPart, setBookmarkText } from '../fixtures/formats/odf-builder';
import { writeXlsx } from '../fixtures/imports/xlsx-builder';
import { DECL, hex, ic, row, sheetXml, writeXlsxFile } from '../fixtures/formats/xlsx-files';
import { testEnv, type TestEnv } from '../helpers/backend';
import { readFileSync } from '../../src/backend/util/fs';

let env: TestEnv;
let app: BackendApp;
let projectId: string;

const bindings = NOTE_BINDINGS as unknown as Binding[];
const corpus = (f: string) => join(CORPUS_DIR, 'tableur', f);
const SHEET = 'xl/worksheets/sheet1.xml';
const INJECTION = "=cmd|' /C calc'!A0";

beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
  await app.call('methods.importDefinition', { definition: noteMethod() });
  projectId = (await app.call('projects.create', { name: 'Refonte intranet', code: 'PRJ', methodKey: NOTE_METHOD_KEY, fields: { objectif: 'Moderniser l’intranet' } })).id;
});
afterEach(() => env.cleanup());

/** Projet dont l'objectif a la forme d'une formule (liaison DDE). */
const injectionProject = async () => (await app.call('projects.create', { name: 'Injection', code: 'INJ', methodKey: NOTE_METHOD_KEY, fields: { objectif: INJECTION } })).id;

async function published(source: string, name = 'Classeur') {
  const t = await app.call('documents.importTemplate', { sourcePath: source, name, methodKey: NOTE_METHOD_KEY, typeKey: 'note', metadata: 'keep' });
  await app.call('documents.setBindings', { versionId: t.versions[0]!.id, bindings });
  return app.call('documents.publishTemplateVersion', { versionId: t.versions[0]!.id });
}

describe('modèle de classeur Excel (.xlsx, .xltx)', () => {
  it('parcours .xlsx : modèle → publication → aperçu → génération → modification dans le tableur → divergences par les noms définis → report (formats:xlsx:import, formats:xlsx:preview, formats:xlsx:generate)', async () => {
    const inspected = await app.call('documents.inspectFile', { sourcePath: corpus('note.xlsx') });
    expect(inspected.format).toBe('xlsx');
    expect(inspected.slots.map((s) => s.slot)).toEqual(['actions', 'date', 'objectif', 'projet', 'redacteur', 'reference', 'responsable', 'statut']);
    expect(inspected.problems).toEqual([]);
    expect(inspected.activeContent).toEqual([]);
    const t = await published(corpus('note.xlsx'));
    expect(t).toMatchObject({ format: 'xlsx', publishedVersion: 1 });
    expect(sha256(readFileSync(t.versions[0]!.absolutePath))).toBe(sha256(readFileSync(corpus('note.xlsx'))));

    const a1 = await app.call('items.create', { projectId, typeKey: 'action', title: 'Recenser les besoins', fields: { echeance: '2026-10-15' } });
    await app.call('items.create', { projectId, typeKey: 'action', title: 'Rédiger le cahier des charges' });
    const preview = await app.call('documents.previewTemplate', { versionId: t.versions[0]!.id, projectId });
    expect(preview.paragraphs).toContain('Feuille « Note »');
    expect(preview.paragraphs).toContain('Objectif | Moderniser l’intranet');
    expect(preview.paragraphs.join('\n')).toContain('Rédiger le cahier des charges');

    const g = await app.call('documents.generate', { projectId, templateId: t.id, title: 'Tableau de lancement' });
    expect(g.version.absolutePath).toMatch(/\.xlsx$/);
    expect(g.report.missing.map((m) => m.label)).toContain('Projet — Responsable du projet');
    const sheet = readZipPart(g.version.absolutePath, SHEET);
    expect(sheet).toContain('<is><t xml:space="preserve">Moderniser l’intranet</t></is>');
    expect(sheet).toContain('À compléter : responsable du projet');
    // Une ligne par action (la ligne de liste est répétée), formule et nombre repris à l'identique.
    expect(sheet).toContain('Recenser les besoins');
    expect(sheet).toContain('Rédiger le cahier des charges');
    expect(sheet).toMatch(/<f>[^<]+<\/f>/);
    expect(readZipPart(g.version.absolutePath, 'xl/workbook.xml')).toMatch(/<definedName name="_pos\.[0-9a-f]+\.1"/);

    // Modification dans le tableur (simulée) : nouvelle version externe, relue par les noms définis.
    editZip(g.document.workingPath!, (x, name) => (name === SHEET ? x.replace('<is><t xml:space="preserve">Moderniser l’intranet</t></is>', '<is><t>Objectif revu</t></is>').replace('Recenser les besoins', 'Recenser les besoins des services') : x));
    expect(await app.call('documents.syncExternal', { projectId })).toEqual([{ documentId: g.document.item.id, ref: 'N-1', version: 2 }]);
    const div = await app.call('documents.divergences', { documentId: g.document.item.id });
    expect(div.unavailable).toBeNull();
    const byKey = Object.fromEntries(div.divergences.map((d) => [d.key, d]));
    expect(byKey.objectif).toMatchObject({ kind: 'document_changed', documentValue: 'Objectif revu', referenceValue: 'Moderniser l’intranet', applicable: true });
    expect(byKey[`actions[${a1.ref}].titre`]).toMatchObject({ kind: 'document_changed', documentValue: 'Recenser les besoins des services', itemId: a1.id });
    await app.call('documents.applyDivergence', { documentId: g.document.item.id, versionId: div.versionId, key: 'objectif' });
    expect((await app.call('projects.get', { id: projectId })).project.fields.objectif).toBe('Objectif revu');
    expect((await app.call('documents.search', { projectId, query: 'des services' }))[0]!.matchedIn).toEqual(['text']);
  });

  it('modèle .xltx : accepté, produit un classeur .xlsx (type du paquet converti) relisible (formats:xltx:import, formats:xltx:preview, formats:xltx:generate)', async () => {
    const t = await published(corpus('note.xltx'), 'Modèle Excel');
    expect(t.format).toBe('xlsx');
    expect(t.versions[0]!.relativePath).toMatch(/\.xltx$/);
    const preview = await app.call('documents.previewTemplate', { versionId: t.versions[0]!.id });
    expect(preview.paragraphs.join('\n')).toContain('Responsable | ‹');
    const g = await app.call('documents.generate', { projectId, templateId: t.id, title: 'Depuis un modèle Excel' });
    expect(g.version.absolutePath).toMatch(/\.xlsx$/);
    const types = readZipPart(g.version.absolutePath, '[Content_Types].xml');
    expect(types).toContain('spreadsheetml.sheet.main+xml');
    expect(types).not.toContain('template.main+xml');
    const div = await app.call('documents.divergences', { documentId: g.document.item.id });
    expect(div.unavailable).toBeNull();
    expect(div.divergences).toEqual([]);
  });

  it('injection de formule impossible : une valeur qui commence par =, +, - ou @ est écrite comme du texte et relue telle quelle (formats:xlsx:generate)', async () => {
    const projectId = await injectionProject();
    const t = await published(corpus('note.xlsx'));
    const g = await app.call('documents.generate', { projectId, templateId: t.id, title: 'Injection' });
    const sheet = readZipPart(g.version.absolutePath, SHEET);
    expect(sheet).not.toMatch(/<f>[^<]*cmd/);
    expect(sheet).toMatch(/t="inlineStr"><is><t xml:space="preserve">=cmd\|(&apos;|')/);
    const div = await app.call('documents.divergences', { documentId: g.document.item.id });
    expect(div.divergences.filter((d) => d.key === 'objectif')).toEqual([]);
  });

  it('ligne de liste qui n’est pas la dernière ligne remplie, ou qui porte une formule : problème du fichier, publication refusée', async () => {
    const file = join(env.root, 'liste-au-milieu.xlsx');
    writeXlsx(file, [{ name: 'Note', rows: [['{{objectif}}'], ['{{actions.titre}}'], ['Pied de tableau']] }]);
    const inspected = await app.call('documents.inspectFile', { sourcePath: file });
    expect(inspected.problems).toEqual([expect.stringContaining('la ligne de liste (ligne 2) doit être la dernière ligne remplie')]);
    const t = await app.call('documents.importTemplate', { sourcePath: file, name: 'Liste au milieu', methodKey: NOTE_METHOD_KEY, typeKey: 'note' });
    await app.call('documents.setBindings', { versionId: t.versions[0]!.id, bindings: bindings.filter((b) => b.slot === 'objectif' || b.slot === 'actions') });
    await expect(app.call('documents.publishTemplateVersion', { versionId: t.versions[0]!.id })).rejects.toMatchObject({ code: 'VALIDATION', message: expect.stringContaining('ne peut pas être publié') });

    const formula = join(env.root, 'liste-formule.xlsx');
    writeXlsx(formula, [{ name: 'Note', rows: [['{{objectif}}'], ['{{actions.titre}}', { formulaText: 'x' }]] }]);
    expect((await app.call('documents.inspectFile', { sourcePath: formula })).problems).toEqual([expect.stringContaining('contient une formule')]);
  });

  it('contenu actif (liaison DDE, connexion de données) : refusé sans confirmation, jamais exécuté ; accepté explicitement (formats:xlsx:import)', async () => {
    await expect(app.call('documents.importTemplate', { sourcePath: corpus('connexions.xlsx'), name: 'X' })).rejects.toMatchObject({
      code: 'VALIDATION',
      details: { activeContent: expect.arrayContaining([expect.stringContaining('Liaison DDE'), expect.stringContaining('Connexion de données')]) },
    });
    expect(await app.call('documents.listTemplates')).toEqual([]);
    const t = await app.call('documents.importTemplate', { sourcePath: corpus('connexions.xlsx'), name: 'Accepté', acceptActiveContent: true });
    expect(t.versions[0]!.notices.filter((n) => n.startsWith('Contenu actif : '))).toHaveLength(2);
  });

  it('export d’une copie sans métadonnées identifiantes ; import par défaut sans elles (formats:xlsx:export, formats:xltx:export)', async () => {
    const source = readFileSync(corpus('note.xlsx'));
    const plain = await app.call('documents.importTemplate', { sourcePath: corpus('note.xlsx'), name: 'Sans métadonnées' });
    expect(plain.versions[0]!.notices.join(' ')).toContain('Métadonnées identifiantes retirées de cette copie');
    expect(readFileSync(corpus('note.xlsx')).equals(source)).toBe(true);
    const kept = await app.call('documents.importTemplate', { sourcePath: corpus('note.xltx'), name: 'Avec métadonnées', metadata: 'keep' });
    const target = join(env.root, 'partage.xltx');
    const out = await app.call('documents.exportTemplateFile', { versionId: kept.versions[0]!.id, targetPath: target, anonymize: true });
    expect(out.removed).toEqual(expect.arrayContaining(['Auteur : Camille Martin', 'Société : Exemple SA']));
    expect((await app.call('documents.inspectFile', { sourcePath: target })).identifying).toEqual([]);
  });
});

describe('modèle de classeur ODF (.ods, .ots)', () => {
  it('parcours .ods : modèle → publication → aperçu → génération → modification → divergences par les signets (formats:ods:import, formats:ods:preview, formats:ods:generate)', async () => {
    const inspected = await app.call('documents.inspectFile', { sourcePath: corpus('note.ods') });
    expect(inspected.format).toBe('ods');
    expect(inspected.problems).toEqual([]);
    const t = await published(corpus('note.ods'));
    expect(t).toMatchObject({ format: 'ods', publishedVersion: 1 });
    const a1 = await app.call('items.create', { projectId, typeKey: 'action', title: 'Recenser les besoins' });
    const preview = await app.call('documents.previewTemplate', { versionId: t.versions[0]!.id, projectId });
    expect(preview.paragraphs).toContain('Objectif | Moderniser l’intranet');

    const g = await app.call('documents.generate', { projectId, templateId: t.id, title: 'Tableau ODF' });
    expect(g.version.absolutePath).toMatch(/\.ods$/);
    expect(readZipPart(g.version.absolutePath, 'mimetype')).toBe('application/vnd.oasis.opendocument.spreadsheet');
    const content = readZipPart(g.version.absolutePath, 'content.xml');
    expect(content).toContain('<text:bookmark-start text:name="pos:objectif"/>Moderniser l’intranet<text:bookmark-end text:name="pos:objectif"/>');
    expect(content).toContain('table:formula="of:=[.A5]*2"');

    editZip(g.document.workingPath!, (x, name) => (name === 'content.xml' ? setBookmarkText(x, 'pos:objectif', 'Objectif revu') : x));
    await app.call('documents.syncExternal', { projectId });
    const div = await app.call('documents.divergences', { documentId: g.document.item.id });
    expect(div.divergences.find((d) => d.key === 'objectif')).toMatchObject({ kind: 'document_changed', documentValue: 'Objectif revu' });
    expect(div.divergences.find((d) => d.key === `actions[${a1.ref}].titre`)).toBeUndefined();
  });

  it('modèle .ots : produit un classeur .ods ; valeur à la forme d’une formule écrite comme texte (formats:ods:generate)', async () => {
    const projectId = await injectionProject();
    const t = await published(corpus('note.ots'), 'Modèle ODF');
    expect(t.versions[0]!.relativePath).toMatch(/\.ots$/);
    const g = await app.call('documents.generate', { projectId, templateId: t.id, title: 'Depuis un modèle ODF' });
    expect(g.version.absolutePath).toMatch(/\.ods$/);
    expect(readZipPart(g.version.absolutePath, 'mimetype')).toBe('application/vnd.oasis.opendocument.spreadsheet');
    const content = readZipPart(g.version.absolutePath, 'content.xml');
    expect(content).not.toMatch(/table:formula="[^"]*cmd/);
    expect((await app.call('documents.divergences', { documentId: g.document.item.id })).divergences.filter((d) => d.key === 'objectif')).toEqual([]);
  });

  it('export anonymisé d’un classeur ODF (formats:ods:export)', async () => {
    const kept = await app.call('documents.importTemplate', { sourcePath: corpus('note.ods'), name: 'Avec métadonnées', metadata: 'keep' });
    const target = join(env.root, 'partage.ods');
    const out = await app.call('documents.exportTemplateFile', { versionId: kept.versions[0]!.id, targetPath: target, anonymize: true });
    expect(out.removed.length).toBeGreaterThan(0);
    expect((await app.call('documents.inspectFile', { sourcePath: target })).identifying).toEqual([]);
  });
});

describe('relance 1 de la mission 2 : essais de la revue par l’API (M2-L-1, M2-L-5)', () => {
  const publishOnly = async (source: string, slots: string[]) => {
    const t = await app.call('documents.importTemplate', { sourcePath: source, name: 'Essai', methodKey: NOTE_METHOD_KEY, typeKey: 'note', metadata: 'keep' });
    await app.call('documents.setBindings', { versionId: t.versions[0]!.id, bindings: bindings.filter((b) => slots.includes(b.slot)) });
    return { t, publish: () => app.call('documents.publishTemplateVersion', { versionId: t.versions[0]!.id }) };
  };

  it('nom `_POS.` planté dans le modèle : retiré à la génération, aucune divergence proposée, projet intact (formats:xlsx:generate)', async () => {
    const planted = `<definedName name="_POS.${hex('pos:objectif')}.1" hidden="1">'Note'!$B$1</definedName>`;
    const source = writeXlsxFile(join(env.root, 'plante.xlsx'), { sheet: sheetXml(row(1, ic('A1', '{{objectif}}') + ic('B1', 'Budget supprimé'))), definedNames: planted });
    const { t, publish } = await publishOnly(source, ['objectif']);
    expect(t.versions[0]!.notices.join(' ')).toContain('Noms définis réservés à la relecture');
    await publish();
    const g = await app.call('documents.generate', { projectId, templateId: t.id, title: 'Tableau' });
    const div = await app.call('documents.divergences', { documentId: g.document.item.id });
    expect(div.divergences).toEqual([]);
    expect((await app.call('projects.get', { id: projectId })).project.fields.objectif).toBe('Moderniser l’intranet');
  });

  it('ligne de total à formule sans valeur enregistrée sous la ligne de liste : publication refusée', async () => {
    const source = writeXlsxFile(join(env.root, 'total.xlsx'), { sheet: sheetXml(row(1, ic('A1', '{{actions.titre}}')) + row(2, '<c r="B2"><f>COUNTA(A1:A1)</f></c>')) });
    const { publish } = await publishOnly(source, ['actions']);
    await expect(publish()).rejects.toMatchObject({ code: 'VALIDATION', message: expect.stringContaining('ne peut pas être publié') });
  });
});

describe('relance 2 de la mission 2 : essais de la revue par l’API (M2R1-L-4, M2R1-L-5)', () => {
  it('feuille rangée sous `.dat` avec une formule DDE : import refusé sans confirmation (formats:xlsx:import)', async () => {
    const sheet = sheetXml(row(1, ic('A1', '{{projet}}') + `<c r="B1"><f>cmd|' /C calc'!A0</f><v>0</v></c>`));
    const path = writeXlsxFile(join(env.root, 'dat.xlsx'), { sheet, sheetPath: 'xl/feuilles/f1.dat', types: '<Override PartName="/xl/feuilles/f1.dat" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>' });
    await expect(app.call('documents.importTemplate', { sourcePath: path, name: 'X' })).rejects.toMatchObject({ code: 'VALIDATION', details: { activeContent: [expect.stringContaining('xl/feuilles/f1.dat')] } });
    expect(await app.call('documents.listTemplates')).toEqual([]);
  });

  it('partie imbriquée sur 20 000 niveaux : refus expliqué (VALIDATION), pas une erreur interne', async () => {
    const deep = `${DECL}<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties">${'<x>'.repeat(20_000)}${'</x>'.repeat(20_000)}</Properties>`;
    const path = writeXlsxFile(join(env.root, 'profond.xlsx'), { sheet: sheetXml(row(1, ic('A1', '{{projet}}'))), extra: [{ name: 'docProps/app.xml', data: deep }] });
    await expect(app.call('documents.inspectFile', { sourcePath: path })).rejects.toMatchObject({ code: 'VALIDATION', message: expect.stringContaining('plus de 256 niveaux') });
  });
});

