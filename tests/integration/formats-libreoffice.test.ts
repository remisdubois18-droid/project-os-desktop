/**
 * Vérification réelle avec LibreOffice (LIV-20260930-1540-L, registre `UC23.verif-libreoffice`, règle R-42) — essai
 * **ignoré proprement** si LibreOffice (Writer, Calc et Impress) n'est pas installé sur le poste.
 *
 * - Sens 1 : documents produits par Project OS (génération depuis le corpus) ouverts par `soffice --headless` : conversion
 *   en PDF réussie, conversion vers le format voisin réussie et relue par Project OS avec les valeurs générées, aucun
 *   message de fichier endommagé.
 * - Sens 2 : fichiers écrits par LibreOffice (modèles du corpus convertis, fichier texte converti) importés par Project
 *   OS : aucune erreur, emplacements retrouvés, génération faite.
 * - Chaîne du produit avec le convertisseur réel : état « disponible », export PDF et import d'un binaire ancien.
 *
 * **Limité à Linux** (MC38-L-2 ; choix réversible, à revoir) : ces essais n'ont jamais été vus sous Windows ni macOS ;
 * sous Windows, le vrai LibreOffice est exercé par la recette (section F du prompt, étapes F15 à F19), par
 * l'application installée. Ailleurs qu'à Linux, le fichier est ignoré avec la raison (dernier essai).
 *
 * Profil LibreOffice jetable, délai de 120 s, aucun réseau. Une conversion réussie sous Linux **ne vaut pas recette**
 * dans Word, Excel, PowerPoint ou LibreOffice sous Windows : aucune ligne de la matrice n'est passée à « vérifié » sur ce
 * seul essai (« ouvert par LibreOffice sous Linux »).
 */
import { spawn, spawnSync } from 'node:child_process';
import { createServer } from 'node:http';
import { mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, extname, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { afterAll, afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { adapterFor } from '../../src/backend/modules/documents/adapters';
import { readerFor } from '../../src/backend/modules/documents/readers';
import { writeGraphVsdx } from '../../src/backend/modules/documents/vsdx';
import { sha256 } from '../../src/backend/util/hash';
import { ZipReader } from '../../src/backend/util/zip';
import { conversionArgs, CONVERTER_ENV, converterStatus, convertFile, resetConverterCache } from '../../src/backend/modules/documents/converter';
import type { Binding } from '../../src/core/contracts/api/documents';
import type { RenderModel } from '../../src/core/documents/wordml';
import { NOTE_BINDINGS, NOTE_METHOD_KEY, noteMethod } from '../fixtures/documents/method';
import { CORPUS_DIR, NOTE_SLOTS } from '../fixtures/formats/corpus';
import { withPrivateTmp } from '../fixtures/formats/private-tmp';
import { LIBVISIO_SAMPLES, TIERS_DIR } from '../fixtures/formats/tiers';
import { testEnv, type TestEnv } from '../helpers/backend';
import { exigerLibreOffice } from '../helpers/exigence-composants.mjs';
import { copyFileSync, existsSync, readFileSync } from '../../src/backend/util/fs';

// LibreOffice réel du poste (sans la variable qui désignerait un convertisseur simulé) ; cherché seulement sous Linux :
// ailleurs, rien n'est lancé au chargement du fichier (MC39-L-2).
const onLinux = process.platform === 'linux';
const saved = process.env[CONVERTER_ENV];
delete process.env[CONVERTER_ENV];
const status = onLinux ? await converterStatus(true) : null;
if (saved !== undefined) process.env[CONVERTER_ENV] = saved;
resetConverterCache();
// Sous Linux, exigé quand PROJECT_OS_REQUIRE_LIBREOFFICE=1 (tests/helpers/exigence-composants.mts) ; hors Linux, ignoré
// par conception (MC38-L-2, en-tête : groupe de processus POSIX dans l'essai réseau, essais jamais vus ailleurs), même
// sous la recette Windows, qui éprouve LibreOffice par les autres essais exigés et par la seconde passe des parcours.
const available = onLinux && exigerLibreOffice(status?.state === 'available', status?.detail ?? 'LibreOffice non cherché');
const soffice = status?.path ?? 'soffice';

const dir = mkdtempSync(join(tmpdir(), 'formats-libreoffice-'));
afterAll(() => rmSync(dir, { recursive: true, force: true }));

/** Signes d'un fichier que LibreOffice juge endommagé ou illisible. */
const DAMAGED = /corrupt|damaged|endommag|could not be loaded|general error|read-error|format error/i;

/** Conversion par LibreOffice (profil jetable, délai borné) ; rend le fichier produit et la sortie d'erreur. */
function lo(input: string, target: string): { out: string; stderr: string } {
  const work = mkdtempSync(join(dir, 'lo-'));
  const outDir = join(work, 'sortie');
  mkdirSync(outDir);
  const r = spawnSync(soffice, conversionArgs(join(work, 'profil'), target, outDir, [input]), { encoding: 'utf8', timeout: 120_000 });
  const produced = readdirSync(outDir);
  expect(produced, `${basename(input)} → ${target} : ${r.stderr} ${r.stdout}`).toHaveLength(1);
  expect(`${r.stdout}\n${r.stderr}`).not.toMatch(DAMAGED);
  return { out: join(outDir, produced[0]!), stderr: r.stderr };
}

function model(): RenderModel {
  const m: RenderModel = { scalars: {}, lists: {} };
  for (const s of NOTE_SLOTS) {
    if (s === 'actions') m.lists[s] = { label: 'Actions', rows: [{ key: 'A-1', cells: { ref: { text: 'A-1', label: 'Réf.' }, titre: { text: 'Recenser les besoins', label: 'Action' }, echeance: { text: '15/10/2026', label: 'Échéance' } } }] };
    else m.scalars[s] = { text: `Valeur ${s} été`, label: s };
  }
  return m;
}

/** Texte lu par Project OS dans un fichier (adaptateur de son format). */
const textOf = (file: string) => adapterFor(file).read(file).text;

const PRODUCED = [
  { template: 'texte/note.docx', neighbour: 'odt', text: true },
  { template: 'texte/note.odt', neighbour: 'docx', text: true },
  { template: 'texte/note.rtf', neighbour: 'docx', text: true },
  { template: 'texte/note.fodt', neighbour: 'docx', text: true },
  { template: 'tableur/note.xlsx', neighbour: 'ods', text: false },
  { template: 'tableur/note.ods', neighbour: 'xlsx', text: false },
  { template: 'presentation/note.pptx', neighbour: 'odp', text: false },
  { template: 'presentation/note.odp', neighbour: 'pptx', text: false },
] as const;

describe.skipIf(!available)('LibreOffice sous Linux : documents produits par Project OS (sens 1)', () => {
  it.each(PRODUCED)('$template : document produit ouvert par LibreOffice (PDF et .$neighbour), valeurs relues', ({ template, neighbour, text }) => {
    const source = join(CORPUS_DIR, template);
    const adapter = adapterFor(source);
    const produced = join(dir, `produit-${basename(template, extname(template))}-${extname(template).slice(1)}${adapter.outputExtension}`);
    adapter.render(source, model(), produced);
    const pdf = lo(produced, 'pdf');
    expect(readFileSync(pdf.out).subarray(0, 5).toString('latin1')).toBe('%PDF-');
    const other = lo(produced, neighbour);
    const read = textOf(other.out);
    expect(read).toContain('Valeur objectif été');
    expect(read).toContain('Recenser les besoins');
    if (text) {
      // Texte brut écrit par LibreOffice Writer (UTF-8) : mêmes valeurs.
      const txt = readFileSync(lo(produced, 'txt:Text (encoded):UTF8').out, 'utf8');
      expect(txt).toContain('Valeur projet été');
      expect(txt).not.toContain('{{');
    }
  }, 180_000);
});

const WRITTEN = [
  { source: 'texte/note.odt', target: 'docx' },
  { source: 'texte/note.docx', target: 'odt' },
  { source: 'texte/note.docx', target: 'rtf' },
  { source: 'texte/note.docx', target: 'fodt' },
  { source: 'tableur/note.ods', target: 'xlsx' },
  { source: 'tableur/note.xlsx', target: 'ods' },
  { source: 'presentation/note.odp', target: 'pptx' },
  { source: 'presentation/note.pptx', target: 'odp' },
] as const;

describe.skipIf(!available)('LibreOffice sous Linux : fichiers écrits par LibreOffice importés par Project OS (sens 2)', () => {
  it.each(WRITTEN)('$source enregistré en .$target par LibreOffice : inspecté sans erreur, emplacements retrouvés, génération faite', ({ source, target }) => {
    const written = lo(join(CORPUS_DIR, source), target).out;
    const adapter = adapterFor(written);
    const i = adapter.inspect(written);
    expect(i.slots.map((s) => s.slot)).toEqual(expect.arrayContaining(['objectif', 'projet', 'responsable']));
    const out = join(dir, `genere-depuis-lo-${basename(source, extname(source))}-${target}${adapter.outputExtension}`);
    const report = adapter.render(written, model(), out);
    expect(report.filled).toEqual(expect.arrayContaining(['objectif', 'projet']));
    expect(textOf(out)).toContain('Valeur objectif été');
  }, 180_000);

  it('fichier texte converti en .docx et en .odt par LibreOffice : emplacement retrouvé', () => {
    const txt = join(dir, 'lettre.txt');
    writeFileSync(txt, 'Objet : {{projet}}\nMadame, Monsieur,\n');
    for (const target of ['docx', 'odt']) {
      const written = lo(txt, target).out;
      expect(adapterFor(written).inspect(written).slots.map((s) => s.slot)).toEqual(['projet']);
    }
  }, 180_000);
});

describe.skipIf(!available)('LibreOffice sous Linux : chaîne du produit avec le convertisseur réel', () => {
  let env: TestEnv;
  let app: BackendApp;
  let projectId: string;
  beforeEach(async () => {
    delete process.env[CONVERTER_ENV];
    resetConverterCache();
    env = testEnv();
    app = env.makeApp();
    await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
    await app.call('methods.importDefinition', { definition: noteMethod() });
    projectId = (await app.call('projects.create', { name: 'Refonte intranet', code: 'PRJ', methodKey: NOTE_METHOD_KEY, fields: { objectif: 'Moderniser l’intranet' } })).id;
  });
  afterEach(() => {
    if (saved !== undefined) process.env[CONVERTER_ENV] = saved;
    resetConverterCache();
    env.cleanup();
  });

  it('état « disponible » ; document généré exporté en PDF par l’API ; binaire .doc écrit par LibreOffice importé par conversion réelle', async () => {
    expect(await app.call('documents.converterStatus', { refresh: true })).toMatchObject({ state: 'available', families: { text: true, spreadsheet: true, presentation: true, drawing: true } });
    const t0 = await app.call('documents.importTemplate', { sourcePath: join(CORPUS_DIR, 'texte/note.docx'), name: 'Note', methodKey: NOTE_METHOD_KEY, typeKey: 'note' });
    await app.call('documents.setBindings', { versionId: t0.versions[0]!.id, bindings: NOTE_BINDINGS as unknown as Binding[] });
    const t = await app.call('documents.publishTemplateVersion', { versionId: t0.versions[0]!.id });
    const g = await app.call('documents.generate', { projectId, templateId: t.id, title: 'Note générée' });
    const pdf = await app.call('documents.exportPdf', { documentId: g.document.item.id, targetPath: join(env.root, 'note.pdf') });
    expect(readFileSync(pdf.path).subarray(0, 5).toString('latin1')).toBe('%PDF-');
    expect(pdf.converter).toMatch(/^LibreOffice(?:Dev)? \d+\.\d+/);

    const doc = lo(join(CORPUS_DIR, 'texte/note.docx'), 'doc:MS Word 97').out;
    const legacy = join(env.root, 'ancien.doc');
    copyFileSync(doc, legacy);
    const imported = await app.call('documents.importTemplate', { sourcePath: legacy, name: 'Ancien', methodKey: NOTE_METHOD_KEY, typeKey: 'note' });
    expect(imported.format).toBe('docx');
    expect(imported.description).toMatch(/^Converti depuis « ancien\.doc » par LibreOffice(?:Dev)? \d/);
    expect(imported.versions[0]!.slots.map((s) => s.slot)).toEqual(expect.arrayContaining(['objectif', 'projet']));
    expect(existsSync(legacy)).toBe(true);
  }, 300_000);

  it('dessin .odg et diagramme .vsdx (module Draw) : exportés en PDF par l’API ; .vsdx enregistré en .odg par LibreOffice, texte retrouvé', async () => {
    expect((await app.call('documents.converterStatus', { refresh: true })).families.drawing).toBe(true);
    for (const name of ['organisation.odg', 'processus.vsdx']) {
      const d = await app.call('documents.importFile', { projectId, typeKey: 'note', sourcePath: join(CORPUS_DIR, 'pieces', name), title: name });
      const pdf = await app.call('documents.exportPdf', { documentId: d.item.id, targetPath: join(env.root, `${name}.pdf`) });
      expect(readFileSync(pdf.path).subarray(0, 5).toString('latin1')).toBe('%PDF-');
    }
    const odg = lo(join(CORPUS_DIR, 'pieces/processus.vsdx'), 'odg').out;
    expect(readerFor(odg)!.paragraphs(odg)).toEqual(expect.arrayContaining(['Demande', 'Mise en service']));
  }, 300_000);

  it.each(LIBVISIO_SAMPLES)('$file ($version, fichier d’essai de libvisio, MPL 2.0, R-44) : importé comme pièce, texte lu par LibreOffice Draw puis le lecteur .odg (formats:vsdx:preview)', async (sample) => {
    const d = await app.call('documents.importFile', { projectId, typeKey: 'note', sourcePath: join(TIERS_DIR, sample.file), title: sample.file });
    const preview = await app.call('documents.previewFile', { documentId: d.item.id });
    expect(preview.fileName).toMatch(/\.vsd$/u);
    expect(preview.paragraphs).toEqual(expect.arrayContaining([...sample.text]));
    // Fichier d'origine intact (copie isolée pour la conversion).
    expect(sha256(readFileSync(d.versions[0]!.absolutePath))).toBe(sha256(readFileSync(join(TIERS_DIR, sample.file))));
  }, 300_000);

  it('aperçu par conversion : dossiers temporaires créés dans le TMPDIR de l’essai, tous supprimés après la lecture (MC20-L-6, MC23-L-4)', async () => {
    const d = await app.call('documents.importFile', { projectId, typeKey: 'note', sourcePath: join(TIERS_DIR, LIBVISIO_SAMPLES[0].file), title: 'Temporaire' });
    const { result, tmp, created } = await withPrivateTmp(dir, () => app.call('documents.previewFile', { documentId: d.item.id }));
    expect(result.paragraphs.length).toBeGreaterThan(0);
    expect(created.some((n) => n.startsWith('project-os-piece-'))).toBe(true);
    expect(readdirSync(tmp)).toEqual([]);
  }, 300_000);

  it('graphe des dépendances écrit en .vsdx par Project OS (écrivain pur, L-13) : ouvert par LibreOffice Draw sous Linux, PDF et .odg, textes et liens retrouvés', () => {
    const file = join(dir, 'dependances.vsdx');
    writeGraphVsdx(file, {
      title: 'Dépendances',
      nodes: [{ id: 'a', label: 'Étude & cadrage' }, { id: 'b', label: 'Réalisation' }, { id: 'c', label: 'Mise en service' }],
      edges: [{ from: 'a', to: 'b', label: 'fin → début' }, { from: 'b', to: 'c' }, { from: 'a', to: 'c' }],
    });
    expect(readFileSync(lo(file, 'pdf').out).subarray(0, 5).toString('latin1')).toBe('%PDF-');
    const odg = lo(file, 'odg').out;
    expect(readerFor(odg)!.paragraphs(odg)).toEqual(expect.arrayContaining(['Étude & cadrage', 'Réalisation', 'Mise en service', 'fin → début']));
    // Trois liens dessinés (lignes ou polylignes de Draw), fléchés.
    const zip = ZipReader.open(odg);
    const content = zip.read(zip.find('content.xml')!).toString('utf8');
    zip.close();
    expect((content.match(/<draw:(?:line|polyline|connector|path) /g) ?? []).length).toBeGreaterThanOrEqual(3);
    expect(content).toMatch(/marker-end=/);
  }, 300_000);
});

describe.skipIf(!available)('LibreOffice sous Linux : aucun réseau avec le profil jetable du produit (MC10-L-3)', () => {
  it('image liée par HTTP : témoin autorisant les liens joignable, aucune requête avec le profil du produit', async (context) => {
    let hits = 0;
    const server = createServer((q, r) => {
      hits++;
      if (q.url === '/temoin.txt') {
        r.writeHead(200, { 'content-type': 'text/plain' });
        r.end('Document fictif du contrôle positif HTTP');
        return;
      }
      r.writeHead(200, { 'content-type': 'image/png' });
      r.end(Buffer.from('89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d49444154789c6360000002000154a24f5d0000000049454e44ae426082', 'hex'));
    });
    await new Promise<void>((r) => server.listen(0, '127.0.0.1', () => r()));
    try {
      const port = (server.address() as { port: number }).port;
      // Certains paquets headless (dont LibreOfficeDev du runtime cloud) n'incluent pas
      // le fournisseur HTTP. Une ouverture directe doit d'abord joindre ce même serveur :
      // son absence rend l'essai de sécurité non concluant, jamais réussi par zéro requête.
      const directOut = mkdtempSync(join(dir, 'http-direct-'));
      await new Promise<void>((resolve, reject) => {
        const child = spawn(soffice, conversionArgs(join(directOut, 'profil'), 'pdf', directOut, [`http://127.0.0.1:${port}/temoin.txt`]), { stdio: 'ignore', detached: true });
        const timer = setTimeout(() => {
          try { if (child.pid) process.kill(-child.pid, 'SIGKILL'); }
          catch (error) { if ((error as NodeJS.ErrnoException).code !== 'ESRCH') { reject(error); return; } }
          resolve();
        }, 10_000);
        child.once('error', (e) => { clearTimeout(timer); reject(e); });
        child.once('close', () => { clearTimeout(timer); resolve(); });
      });
      if (hits === 0) context.skip('LibreOffice ne joint pas le serveur HTTP du contrôle positif (fournisseur HTTP absent ou inaccessible) : protection réseau non vérifiée.');
      expect(hits).toBeGreaterThan(0);
      hits = 0;
      const linked = join(dir, 'image-liee.fodt');
      writeFileSync(
        linked,
        `<?xml version="1.0" encoding="UTF-8"?><office:document xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0" xmlns:text="urn:oasis:names:tc:opendocument:xmlns:text:1.0" xmlns:draw="urn:oasis:names:tc:opendocument:xmlns:drawing:1.0" xmlns:xlink="http://www.w3.org/1999/xlink" xmlns:svg="urn:oasis:names:tc:opendocument:xmlns:svg-compatible:1.0" office:version="1.3" office:mimetype="application/vnd.oasis.opendocument.text"><office:body><office:text><text:p>Image <draw:frame svg:width="1cm" svg:height="1cm"><draw:image xlink:href="http://127.0.0.1:${port}/suivi.png" xlink:type="simple" xlink:show="embed" xlink:actuate="onLoad"/></draw:frame></text:p></office:text></office:body></office:document>`,
      );
      // Les versions récentes bloquent aussi les liens dans un profil neuf. Le contrôle positif
      // autorise explicitement ce seul document fictif ; le produit garde son profil sécurisé.
      const plainOut = mkdtempSync(join(dir, 'reseau-'));
      mkdirSync(join(plainOut, 'profil', 'user'), { recursive: true });
      writeFileSync(join(plainOut, 'profil', 'user', 'registrymodifications.xcu'), `<?xml version="1.0"?>
<oor:items xmlns:oor="http://openoffice.org/2001/registry">
<item oor:path="/org.openoffice.Office.Common/Security/Scripting"><prop oor:name="BlockUntrustedRefererLinks" oor:op="fuse"><value>false</value></prop></item>
<item oor:path="/org.openoffice.Office.Writer/Content/Update"><prop oor:name="Link" oor:op="fuse"><value>2</value></prop></item>
</oor:items>`);
      await new Promise<void>((resolve, reject) => {
        const child = spawn(soffice, [`-env:UserInstallation=${pathToFileURL(join(plainOut, 'profil')).href}`, '--headless', '--convert-to', 'pdf', '--outdir', plainOut, linked], { stdio: 'ignore' });
        const timer = setTimeout(() => { child.kill('SIGKILL'); reject(new Error('Le témoin LibreOffice n’a pas terminé.')); }, 120_000);
        child.once('error', (e) => { clearTimeout(timer); reject(e); });
        child.once('close', (code) => { clearTimeout(timer); if (code === 0) resolve(); else reject(new Error(`Témoin LibreOffice : code ${code}`)); });
      });
      expect(hits).toBeGreaterThan(0);
      hits = 0;
      const pdf = await convertFile(soffice, linked, 'pdf', 'Essai réseau');
      expect(pdf.subarray(0, 5).toString('latin1')).toBe('%PDF-');
      expect(hits).toBe(0);
    } finally {
      server.close();
    }
  }, 180_000);
});

describe('LibreOffice : état de l’essai', () => {
  it('essai réel fait sous Linux si LibreOffice (Writer, Calc, Impress) est installé ; sinon ignoré avec la raison', () => {
    if (!onLinux) console.info(`Vérification LibreOffice ignorée : essais vus seulement sous Linux (poste : ${process.platform}) ; sous Windows, recette F15 à F19.`);
    else if (!available) console.info(`Vérification LibreOffice ignorée : ${status!.detail}`);
    if (onLinux) expect(['available', 'incomplete', 'absent']).toContain(status!.state);
    else expect(status).toBeNull();
  });
});
