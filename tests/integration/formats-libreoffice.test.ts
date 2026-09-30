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
 * Profil LibreOffice jetable, délai de 120 s, aucun réseau. Une conversion réussie sous Linux **ne vaut pas recette**
 * dans Word, Excel, PowerPoint ou LibreOffice sous Windows : aucune ligne de la matrice n'est passée à « vérifié » sur ce
 * seul essai (« ouvert par LibreOffice sous Linux »).
 */
import { spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, extname, join } from 'node:path';
import { afterAll, afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { adapterFor } from '../../src/backend/modules/documents/adapters';
import { readerFor } from '../../src/backend/modules/documents/readers';
import { conversionArgs, CONVERTER_ENV, converterStatus, resetConverterCache } from '../../src/backend/modules/documents/converter';
import type { Binding } from '../../src/core/contracts/api/documents';
import type { RenderModel } from '../../src/core/documents/wordml';
import { NOTE_BINDINGS, NOTE_METHOD_KEY, noteMethod } from '../fixtures/documents/method';
import { CORPUS_DIR, NOTE_SLOTS } from '../fixtures/formats/corpus';
import { testEnv, type TestEnv } from '../helpers/backend';

// LibreOffice réel du poste (sans la variable qui désignerait un convertisseur simulé).
const saved = process.env[CONVERTER_ENV];
delete process.env[CONVERTER_ENV];
const status = await converterStatus(true);
if (saved !== undefined) process.env[CONVERTER_ENV] = saved;
resetConverterCache();
const available = status.state === 'available';
const soffice = status.path ?? 'soffice';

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
    expect(pdf.converter).toMatch(/^LibreOffice \d+\.\d+/);

    const doc = lo(join(CORPUS_DIR, 'texte/note.docx'), 'doc:MS Word 97').out;
    const legacy = join(env.root, 'ancien.doc');
    copyFileSync(doc, legacy);
    const imported = await app.call('documents.importTemplate', { sourcePath: legacy, name: 'Ancien', methodKey: NOTE_METHOD_KEY, typeKey: 'note' });
    expect(imported.format).toBe('docx');
    expect(imported.description).toMatch(/^Converti depuis « ancien\.doc » par LibreOffice \d/);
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
});

describe('LibreOffice : état de l’essai', () => {
  it('essai réel fait si LibreOffice (Writer, Calc, Impress) est installé ; sinon ignoré avec la raison', () => {
    if (!available) console.info(`Vérification LibreOffice ignorée : ${status.detail}`);
    expect(['available', 'incomplete', 'absent']).toContain(status.state);
  });
});
