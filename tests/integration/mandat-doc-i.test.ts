/**
 * D-288, tranche Doc-I (S14-a partie DOCX, L2.3-k ; UC-22, UC-26) — API réelle (base temporaire), fichiers fabriqués :
 * - `documents.readNative` d'un DOCX reçu annoté par un partenaire : commentaires (auteur, date, texte, passage visé, bloc) et
 *   révisions (insertion, suppression, ligne insérée ; auteur, date, texte, bloc) listés ; blocs annotés verrouillés avec leur motif ;
 *   la lecture n'écrit rien (octets de la version, nombre de versions) ;
 * - enregistrer une V2 dans Project OS : les révisions et les commentaires du fichier reçu restent dans la V2, ni acceptés ni rejetés ;
 * - DOCX sans annotation : réponse sans `comments` ni `revisions` ;
 * - panne : partie des commentaires illisible → version non lisible en blocs, motif dit, rien d'écrit ;
 * - PDF natif d'un livrable généré depuis un modèle avec en-tête et pied (nom du projet, référence, version, numéro de page) : le
 *   document imprimable les porte ; imprimé pour de vrai par Electron (`printToPDF`, hors de l'application) puis relu par un lecteur
 *   indépendant (`pdftotext`) : chaque page porte l'en-tête et « Page i sur N ».
 */
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { Binding, NativeDocument, NativeEditBlock } from '../../src/core/contracts/api/documents';
import { editDocx, p, readPart, RUNNING_FOOTER, writeAnnotatedDocx, writeRunningTemplate } from '../fixtures/documents/docx-builder';
import { nativePdfObstacle } from '../../src/core/documents/print-html';
import { methodePV } from '../fixtures/bao14/methode';
import { CORPUS_DIR } from '../fixtures/formats/corpus';
import { testEnv, type TestEnv } from '../helpers/backend';
import { fakePrinter, type FakePrinter } from '../helpers/print';
import { existsSync, readFileSync } from '../../src/backend/util/fs';

let env: TestEnv;
let app: BackendApp;
let printer: FakePrinter;
let projectId: string;
const KEY = 'test.recette';

const sha = (path: string) => createHash('sha256').update(readFileSync(path)).digest('hex');

beforeEach(async () => {
  env = testEnv();
  printer = fakePrinter();
  app = env.makeApp({ printer });
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
  await app.call('methods.importDefinition', { definition: methodePV(KEY) });
  projectId = (await app.call('projects.create', { name: 'Portail agents', code: 'POR', methodKey: KEY })).id;
});
afterEach(() => env.cleanup());

async function importDocx(title: string, path: string) {
  const d = await app.call('documents.importFile', { projectId, typeKey: 'document', sourcePath: path, title });
  return { documentId: d.item.id, v1: d.versions[0]! };
}

describe('DOCX reçu annoté : commentaires et révisions lus dans Project OS (S14-a)', () => {
  it('formats:docx:edit — readNative liste commentaires et révisions ; blocs annotés verrouillés ; la lecture n’écrit rien', async () => {
    mkdirSync(env.root, { recursive: true });
    const { documentId, v1 } = await importDocx('Compte rendu annoté', writeAnnotatedDocx(join(env.root, 'cr-annote.docx')));
    const before = sha(v1.absolutePath);
    const doc = await app.call('documents.readNative', { documentId });
    expect(doc).toMatchObject({ editable: true, refusal: null, version: 1 });
    expect(doc.comments).toEqual([
      { id: '0', author: 'Marie Martin', date: '2026-11-03T09:15:00Z', text: 'Préciser la date de fin.', passage: 'délai de six semaines', block: 1 },
      { id: '1', author: 'Paul Durand', date: '2026-11-04T16:40:00Z', text: 'Qui valide ce point ?\nVoir avec Claire.', passage: '', block: 4 },
    ]);
    expect(doc.revisions).toEqual([
      { kind: 'insertion', author: 'Marie Martin', date: '2026-11-03T09:20:00Z', text: 'après la recette', block: 2 },
      { kind: 'deletion', author: 'Paul Durand', date: '2026-11-04T16:45:00Z', text: 'en janvier', block: 2 },
      { kind: 'insertion', author: 'Marie Martin', date: '2026-11-03T09:30:00Z', text: 'Recette Mars', block: 3 },
    ]);
    expect(doc.blocks.map((b) => (b.kind === 'locked' ? b.reason : b.kind))).toEqual(['text', 'commentaire de relecture', 'révisions (suivi des modifications)', 'révisions (suivi des modifications)', 'commentaire de relecture', 'text']);
    expect(doc.reviewOmitted).toBeUndefined();
    expect(doc.header).toBeUndefined();
    expect(doc.footer).toBeUndefined();
    // Rien n'est écrit par la lecture.
    expect(sha(v1.absolutePath)).toBe(before);
    expect((await app.call('documents.get', { documentId })).versions).toHaveLength(1);
  });

  it('V2 enregistrée dans Project OS : révisions et commentaires gardés tels quels, ni acceptés ni rejetés', async () => {
    mkdirSync(env.root, { recursive: true });
    const { documentId, v1 } = await importDocx('Compte rendu annoté', writeAnnotatedDocx(join(env.root, 'cr-annote.docx')));
    const doc = await app.call('documents.readNative', { documentId });
    const edits: NativeEditBlock[] = doc.blocks.map((_, i) => ({ kind: 'keep', from: i }));
    edits[0] = { kind: 'text', text: 'Compte rendu du comité de pilotage du 3 novembre', from: 0 };
    const saved = await app.call('documents.saveNativeVersion', { documentId, baseVersion: 1, blocks: edits });
    const v2 = saved.versions[1]!;
    const xml = readPart(v2.absolutePath);
    expect(xml).toContain('<w:ins w:id="11" w:author="Marie Martin" w:date="2026-11-03T09:20:00Z">');
    expect(xml).toContain('<w:delText xml:space="preserve"> en janvier</w:delText>');
    expect(xml).toContain('<w:trPr><w:ins w:id="13" w:author="Marie Martin" w:date="2026-11-03T09:30:00Z"/></w:trPr>');
    expect(xml).toContain('<w:commentRangeStart w:id="0"/>');
    expect(readPart(v2.absolutePath, 'word/comments.xml')).toBe(readPart(v1.absolutePath, 'word/comments.xml'));
    const again = await app.call('documents.readNative', { documentId });
    expect(again.version).toBe(2);
    expect(again.revisions).toEqual(doc.revisions);
    expect(again.comments).toEqual(doc.comments);
  });

  it('DOCX sans annotation : ni commentaires ni révisions dans la réponse', async () => {
    mkdirSync(env.root, { recursive: true });
    const { documentId } = await importDocx('Note simple', writeAnnotatedDocx(join(env.root, 'simple.docx'), p('Un paragraphe.') + p('Un autre.'), null));
    const doc = await app.call('documents.readNative', { documentId });
    expect(Object.keys(doc)).toEqual(['documentId', 'versionId', 'version', 'latestVersion', 'latestVersionId', 'fileName', 'title', 'editable', 'refusal', 'blocks']);
  });

  it('document Word existant du corpus (note.docx, en-tête « Référence {{reference}} ») : seule la clé `header` s’ajoute à la réponse', async () => {
    const { documentId } = await importDocx('Courrier', join(CORPUS_DIR, 'texte', 'note.docx'));
    const doc = await app.call('documents.readNative', { documentId });
    expect(Object.keys(doc)).toEqual(['documentId', 'versionId', 'version', 'latestVersion', 'latestVersionId', 'fileName', 'title', 'editable', 'refusal', 'blocks', 'header']);
    expect(doc.header).toEqual({ part: 'word/header1.xml', lines: [[{ kind: 'text', text: 'Référence {{reference}}' }]] });
  });

  it('panne : partie des commentaires illisible → non lisible en blocs, motif dit, fichier intact', async () => {
    mkdirSync(env.root, { recursive: true });
    const path = writeAnnotatedDocx(join(env.root, 'abime.docx'));
    editDocx(path, (xml, name) => (name === 'word/comments.xml' ? xml.replace('</w:comments>', '<w:comment>') : xml));
    const { documentId, v1 } = await importDocx('Compte rendu abîmé', path);
    const before = sha(v1.absolutePath);
    const doc = await app.call('documents.readNative', { documentId });
    expect(doc.editable).toBe(false);
    // Relance 1 (m5) : le motif nomme la partie.
    expect(doc.refusal).toMatch(/^Ce fichier ne peut pas être lu en blocs : partie des commentaires \(word\/comments\.xml\) illisible : /);
    expect(doc.blocks).toEqual([]);
    expect(doc.comments).toBeUndefined();
    expect(sha(v1.absolutePath)).toBe(before);
  });
});

/** Modèle importé avec en-tête et pied, rattaché au type « document » ; publié. */
async function runningTemplate(): Promise<string> {
  mkdirSync(env.root, { recursive: true });
  const t = await app.call('documents.importTemplate', { sourcePath: writeRunningTemplate(join(env.root, 'Note de suivi.docx')), name: 'Note de suivi', methodKey: KEY, typeKey: 'document' });
  const bindings: Binding[] = [
    { slot: 'nom', kind: 'scalar', source: 'project.name', label: 'Projet — Nom' },
    { slot: 'reference', kind: 'scalar', source: 'doc.ref', label: 'Document — Référence' },
    { slot: 'version', kind: 'scalar', source: 'generation.version', label: 'Version générée' },
  ];
  await app.call('documents.setBindings', { versionId: t.versions[0]!.id, bindings });
  return (await app.call('documents.publishTemplateVersion', { versionId: t.versions[0]!.id })).id;
}

/** Impression réelle par Electron (`printToPDF`, mêmes options que l'hôte d'impression), hors de l'application. */
function realPdf(html: string, dir: string): string | null {
  const electron = createRequire(import.meta.url)('electron') as unknown as string;
  if (typeof electron !== 'string' || !existsSync(electron)) return null;
  const script = join(dir, 'imprimer.cjs');
  writeFileSync(join(dir, 'page.html'), html);
  writeFileSync(
    script,
    `const { app, BrowserWindow } = require('electron');
const fs = require('fs'); const path = require('path');
app.whenReady().then(async () => {
  const w = new BrowserWindow({ show: false, webPreferences: { javascript: false } });
  await w.loadFile(path.join(__dirname, 'page.html'));
  const pdf = await w.webContents.printToPDF({ landscape: false, pageSize: 'A4', printBackground: true, preferCSSPageSize: true });
  fs.writeFileSync(path.join(__dirname, 'sortie.pdf'), pdf);
  app.quit();
});`,
  );
  const xvfb = process.platform === 'linux' && !process.env.DISPLAY;
  const r = spawnSync(xvfb ? 'xvfb-run' : electron, xvfb ? ['-a', electron, '--no-sandbox', script] : ['--no-sandbox', script], { timeout: 90_000, stdio: 'ignore' });
  const out = join(dir, 'sortie.pdf');
  return r.status === 0 && existsSync(out) ? out : null;
}

describe('PDF natif avec en-tête et pied de page (L2.3-k)', () => {
  it('formats:docx:edit — livrable généré depuis un modèle à en-tête et pied : le PDF les porte sur chaque page (lecteur indépendant)', async (ctx) => {
    const templateId = await runningTemplate();
    const g = await app.call('documents.generate', { projectId, templateId, title: 'Note de suivi de novembre' });
    const documentId = g.document.item.id;
    const ref = g.document.item.ref;
    const doc: NativeDocument = await app.call('documents.readNative', { documentId });
    expect(doc.blocks.some((b) => b.kind === 'locked')).toBe(false);
    expect(doc.header).toEqual({ part: 'word/header1.xml', lines: [[{ kind: 'text', text: `Portail agents — Réf. ${ref}` }]] });
    expect(doc.footer).toEqual({ part: 'word/footer1.xml', lines: [[{ kind: 'text', text: 'Version 1 — Page ' }, { kind: 'page' }, { kind: 'text', text: ' sur ' }, { kind: 'pages' }]] });

    const out = join(env.root, 'exports');
    mkdirSync(out, { recursive: true });
    const pdf = await app.call('documents.exportNative', { documentId, format: 'pdf', targetPath: join(out, 'note.pdf') });
    expect(pdf).toMatchObject({ format: 'pdf', version: 1, engine: 'Project OS' });
    expect(printer.calls).toHaveLength(1);
    const html = printer.calls[0]!.html;
    expect(html).toContain('@top-center');
    expect(html).toContain('@bottom-center { content: "Version 1 — Page " counter(page) " sur " counter(pages)');

    const pdfPath = realPdf(html, out);
    expect(pdfPath, 'impression réelle par Electron (xvfb-run sous Linux sans affichage)').not.toBeNull();
    // Lecteur indépendant (Poppler : pdfinfo, pdftotext) absent du poste (Windows hébergé) : l'impression réelle est faite
    // ci-dessus, seule la relecture page par page est sautée, avec son motif.
    if (spawnSync('pdfinfo', ['-v'], { encoding: 'utf8' }).error) return ctx.skip('Poppler (pdfinfo, pdftotext) absent : relecture indépendante du PDF non jouée sur ce poste');
    const info = spawnSync('pdfinfo', [pdfPath!], { encoding: 'utf8' });
    const pages = Number(/Pages:\s+(\d+)/.exec(info.stdout)?.[1]);
    expect(pages).toBeGreaterThanOrEqual(2);
    for (let i = 1; i <= pages; i++) {
      const text = spawnSync('pdftotext', ['-f', String(i), '-l', String(i), '-layout', pdfPath!, '-'], { encoding: 'utf8' }).stdout;
      expect(text, `page ${i}`).toContain(`Portail agents — Réf. ${ref}`);
      expect(text, `page ${i}`).toContain(`Version 1 — Page ${i} sur ${pages}`);
    }
  }, 120_000);

  it('relance 1 (m3) : référence de caractère invalide dans les commentaires ou l’en-tête → motif nommé, jamais une erreur interne', async () => {
    mkdirSync(env.root, { recursive: true });
    const path = writeAnnotatedDocx(join(env.root, 'reference-invalide.docx'));
    editDocx(path, (xml, name) => (name === 'word/comments.xml' ? xml.replace('w:author="Marie Martin"', 'w:author="Marie &#x110000; Martin"') : xml));
    const { documentId } = await importDocx('Compte rendu', path);
    const doc = await app.call('documents.readNative', { documentId });
    expect(doc.editable).toBe(false);
    expect(doc.refusal).toMatch(/^Ce fichier ne peut pas être lu en blocs : partie des commentaires \(word\/comments\.xml\)/);
    const NS = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"';
    const header = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<w:hdr ${NS}><w:p><w:r><w:t>Réf. &#x110000;</w:t></w:r></w:p></w:hdr>`;
    const { documentId: second } = await importDocx('Note', writeRunningTemplate(join(env.root, 'en-tete-invalide.docx'), { body: p('Un paragraphe.') + '<w:sectPr><w:headerReference w:type="default" r:id="rIdH1"/></w:sectPr>', header }));
    const read = await app.call('documents.readNative', { documentId: second });
    expect(read.refusal).toMatch(/^Ce fichier ne peut pas être lu en blocs : en-tête \(word\/header1\.xml\) illisible : /);
    await expect(app.call('documents.exportNative', { documentId: second, format: 'pdf', targetPath: join(env.root, 'x.pdf') })).rejects.toMatchObject({ code: 'UNSUPPORTED', message: expect.stringContaining('en-tête (word/header1.xml) illisible') });
  });

  it('en-tête qui porte une révision non acceptée : PDF natif refusé (état non accepté jamais imprimé), rien d’imprimé', async () => {
    const NS = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"';
    const header = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<w:hdr ${NS}><w:p><w:r><w:t xml:space="preserve">Portail agents </w:t></w:r><w:ins w:id="3" w:author="Marie Martin" w:date="2026-11-03T09:20:00Z"><w:r><w:t>(projet)</w:t></w:r></w:ins></w:p></w:hdr>`;
    mkdirSync(env.root, { recursive: true });
    const { documentId } = await importDocx('Note', writeRunningTemplate(join(env.root, 'note-revisee.docx'), { body: p('Un paragraphe.') + '<w:sectPr><w:headerReference w:type="default" r:id="rIdH1"/></w:sectPr>', header }));
    // Relance 1 (m2) : la lecture le dit d'avance (`revised`), l'écran annonce le refus.
    expect((await app.call('documents.readNative', { documentId })).header).toEqual({ part: 'word/header1.xml', lines: [[{ kind: 'text', text: 'Portail agents (projet)' }]], revised: true });
    await expect(app.call('documents.exportNative', { documentId, format: 'pdf', targetPath: join(env.root, 'note.pdf') })).rejects.toMatchObject({ code: 'UNSUPPORTED', message: expect.stringContaining('porte une révision non acceptée dans son en-tête ou son pied de page') });
    expect(printer.calls).toHaveLength(0);
  });

  it('relance 3 (R4) : en-tête fait de texte supprimé seulement — rendu avec `revised`, lignes vides ; le refus est dit d’avance et l’export refuse', async () => {
    const NS = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"';
    const header = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<w:hdr ${NS}><w:p><w:del w:id="4" w:author="Marie Martin" w:date="2026-11-03T09:20:00Z"><w:r><w:delText>Ancien en-tête</w:delText></w:r></w:del></w:p></w:hdr>`;
    mkdirSync(env.root, { recursive: true });
    const { documentId } = await importDocx('Note', writeRunningTemplate(join(env.root, 'en-tete-supprime.docx'), { body: p('Un paragraphe.') + '<w:sectPr><w:headerReference w:type="default" r:id="rIdH1"/><w:footerReference w:type="default" r:id="rIdF1"/></w:sectPr>', header, footer: RUNNING_FOOTER }));
    const doc = await app.call('documents.readNative', { documentId });
    expect(doc.header).toEqual({ part: 'word/header1.xml', lines: [], revised: true });
    expect(doc.footer?.revised).toBeUndefined();
    expect(nativePdfObstacle(doc.blocks, !!(doc.header?.revised || doc.footer?.revised))).toMatchObject({ kind: 'running-revision' });
    await expect(app.call('documents.exportNative', { documentId, format: 'pdf', targetPath: join(env.root, 'n.pdf') })).rejects.toMatchObject({ code: 'UNSUPPORTED', message: expect.stringContaining('une révision non acceptée dans son en-tête ou son pied de page') });
    expect(printer.calls).toHaveLength(0);
  });

  it('version qui porte une révision : PDF natif refusé (passage non imprimé fidèlement), rien d’imprimé', async () => {
    mkdirSync(env.root, { recursive: true });
    const { documentId } = await importDocx('Compte rendu annoté', writeAnnotatedDocx(join(env.root, 'cr-annote.docx'), p('Titre') + '<w:p><w:ins w:id="1" w:author="Marie Martin" w:date="2026-11-03T09:20:00Z"><w:r><w:t>ajout</w:t></w:r></w:ins></w:p>', null));
    await expect(app.call('documents.exportNative', { documentId, format: 'pdf', targetPath: join(env.root, 'cr.pdf') })).rejects.toMatchObject({ code: 'UNSUPPORTED', message: expect.stringContaining('révisions (suivi des modifications)') });
    expect(printer.calls).toHaveLength(0);
  });
});
