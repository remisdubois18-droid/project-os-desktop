/**
 * A2-METHODES-DOCUMENT, étape 2 : « Ajouter un document… » appelle `documents.importFile` tel quel (aucune API nouvelle).
 * Par l'API réelle sur un projet en méthode simple 1.6.0 : copie dans l'espace avec empreinte, nom portable, refus propres,
 * aucun document créé quand l'import échoue, fichier au-delà de la capacité de l'outil de lecture (D-SD-5), anciens formats
 * convertis (convertisseur SIMULÉ ; LibreOffice réel seulement si `soffice` est présent), et le constat du risque 9.
 */
import { spawnSync } from 'node:child_process';
import { closeSync, ftruncateSync, mkdirSync, mkdtempSync, openSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { CONVERTER_ENV, resetConverterCache } from '../../src/backend/modules/documents/converter';
import { LEGACY_FORMATS } from '../../src/backend/modules/documents/conversions';
import { LEGACY_EXTENSIONS } from '../../src/renderer/features/documents/add-document';
import { sha256 } from '../../src/backend/util/hash';
import { LINK_REFUSAL } from '../../src/backend/util/bounded-file';
import { writeDocx } from '../fixtures/documents/docx-builder';
import { writeFakeConverter } from '../fixtures/formats/fake-converter';
import { writePptx } from '../fixtures/formats/pptx-builder';
import { ic, row, sheetXml, writeXlsxFile } from '../fixtures/formats/xlsx-files';
import { makePng } from '../fixtures/visionneuse/image-builder';
import { makePdf } from '../fixtures/visionneuse/pdf-builder';
import { testEnv, type TestEnv } from '../helpers/backend';
import { exigerLibreOffice } from '../helpers/exigence-composants.mjs';
import { copyFileSync, existsSync, readFileSync, statSync } from '../../src/backend/util/fs';

/**
 * Sonde : sous Windows, créer un lien symbolique demande un droit (mode développeur ou compte administrateur élevé) ; sans
 * lui, EPERM. Les essais qui posent un lien s'ignorent alors avec ce motif (même sonde que `f2-liste-lien-windows`).
 */
const linkRefusal = ((): string | null => {
  const dir = mkdtempSync(join(tmpdir(), 'pos-lien-sonde-'));
  try {
    writeFileSync(join(dir, 'cible'), '');
    symlinkSync(join(dir, 'cible'), join(dir, 'lien'));
    return null;
  } catch (e) {
    const code = (e as NodeJS.ErrnoException).code;
    if (code === 'EPERM' || code === 'EACCES') return code;
    throw e;
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
})();
const LIEN_IMPOSSIBLE = `ce poste refuse de créer un lien symbolique (${linkRefusal ?? 'sans objet'} : droit absent sous Windows, ni mode développeur ni administrateur)`;

let env: TestEnv;
let app: BackendApp;
let projectId: string;
let src: string;
const saved = { converter: process.env[CONVERTER_ENV], mode: process.env['FAKE_CONVERTER_MODE'] };
// `soffice` du PATH (soffice.com puis soffice.exe sous Windows, règle de libuv) ; exigé par la recette Windows qui l'a
// installé (PROJECT_OS_REQUIRE_LIBREOFFICE=1, tests/helpers/exigence-composants.mts) : absent, le fichier échoue.
const hasSoffice = exigerLibreOffice(spawnSync('soffice', ['--version'], { encoding: 'utf8', timeout: 120_000 }).status === 0, 'soffice --version en échec ou introuvable dans le PATH');

beforeEach(async () => {
  env = testEnv();
  process.env[CONVERTER_ENV] = writeFakeConverter(mkdtempSync(join(env.root, 'conv-')));
  delete process.env['FAKE_CONVERTER_MODE'];
  resetConverterCache();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
  projectId = (await app.call('projects.create', { name: 'Premier projet', methodKey: 'builtin.simple' })).id;
  src = join(env.root, 'sources');
  mkdirSync(src, { recursive: true });
});
afterEach(() => {
  if (saved.converter === undefined) delete process.env[CONVERTER_ENV];
  else process.env[CONVERTER_ENV] = saved.converter;
  if (saved.mode === undefined) delete process.env['FAKE_CONVERTER_MODE'];
  else process.env['FAKE_CONVERTER_MODE'] = saved.mode;
  resetConverterCache();
  env.cleanup();
});

const add = (path: string, title: string) => app.call('documents.importFile', { projectId, typeKey: 'document', sourcePath: path, title });
const noDocument = async () => expect(await app.call('documents.list', { projectId })).toEqual([]);

function make(name: string): string {
  const path = join(src, name);
  if (name.endsWith('.pdf')) writeFileSync(path, makePdf(2));
  else if (name.endsWith('.png')) writeFileSync(path, makePng());
  else if (name.endsWith('.txt')) writeFileSync(path, 'Un texte simple.\n');
  else if (/\.do[ct]x?$/.test(name)) writeDocx(path);
  else if (/\.xls[xb]?$/.test(name)) writeXlsxFile(path, { sheet: sheetXml(row(1, ic('A1', 'Bonjour'))) });
  else if (/\.pp[ts]x?$/.test(name)) writePptx(path);
  return path;
}

describe('A2 — ajouter un fichier seul : formats non convertis', () => {
  it.each(['plan.pdf', 'image.png', 'texte.txt', 'note.docx', 'tableau.xlsx', 'presentation.pptx'])('%s : version 1, empreinte et taille du fichier source, copie dans l’espace', async (name) => {
    const path = make(name);
    const d = await add(path, name);
    expect(d.versions).toHaveLength(1);
    const v = d.versions[0]!;
    expect(v.version).toBe(1);
    expect(v.sha256).toBe(sha256(readFileSync(path)));
    expect(v.size).toBe(statSync(path).size);
    expect(v.absolutePath).not.toBe(path);
    expect(v.absolutePath.startsWith(join(env.workspacesDir, 'ws'))).toBe(true);
    expect(existsSync(v.absolutePath)).toBe(true);
    expect(v.intact).toBe(true);
    expect(d.item.typeKey).toBe('document');
    expect(d.item.state).toBe('en_cours');
    expect(readFileSync(v.absolutePath).equals(readFileSync(path))).toBe(true);
    expect((await app.call('documents.list', { projectId })).map((x) => x.item.id)).toEqual([d.item.id]);
  });

  it('nom portable pour CON, a:b?.pdf et un titre de 500 signes', async () => {
    copyFileSync(make('plan.pdf'), join(src, 'a_b_.pdf'));
    // « CON.pdf » ne peut pas exister sous Windows (nom de périphérique réservé, même suivi d'une extension : règle des noms
    // de fichiers de Windows) : la source est une copie venue d'un autre système ; sous Windows, seul le reste est éprouvé.
    if (process.platform !== 'win32') {
      copyFileSync(make('plan.pdf'), join(src, 'CON.pdf'));
      const con = await add(join(src, 'CON.pdf'), 'CON');
      expect(con.versions[0]!.fileName).not.toMatch(/^CON(\.|$)/i);
    }
    const odd = join(src, 'a_b_.pdf');
    const d2 = await add(odd, 'a'.repeat(500));
    expect(d2.item.title).toHaveLength(500);
    expect(d2.versions[0]!.fileName).not.toMatch(/[:?*"<>|]/);
    if (process.platform !== 'win32') {
      const weird = join(src, 'a:b?.pdf');
      copyFileSync(make('plan.pdf'), weird);
      const d3 = await add(weird, 'Nom bizarre');
      expect(d3.versions[0]!.fileName).not.toMatch(/[:?*"<>|]/);
    }
  });

  it.skipIf(linkRefusal !== null)(`fichier hostile : lien symbolique refusé avec un message clair, aucun document créé (SEC-N11, D-425) ; chemin avec « .. » résolu${linkRefusal ? ` — ignoré : ${LIEN_IMPOSSIBLE}` : ''}`, async () => {
    const real = make('vrai.pdf');
    const link = join(src, 'lien.pdf');
    symlinkSync(real, link);
    await expect(add(link, 'Lien')).rejects.toMatchObject({ code: 'VALIDATION', message: LINK_REFUSAL(link) });
    await noDocument();
    const d2 = await add(join(src, 'autre', '..', 'vrai.pdf'), 'Avec point point');
    expect(d2.versions[0]!.sha256).toBe(sha256(readFileSync(real)));
  });

  it('fichier absent : NOT_FOUND ; dossier : VALIDATION ; projet archivé : refusé ; aucun document créé', async () => {
    await expect(add(join(src, 'absent.pdf'), 'Absent')).rejects.toMatchObject({ code: 'NOT_FOUND' });
    await expect(add(src, 'Dossier')).rejects.toMatchObject({ code: 'VALIDATION' });
    await noDocument();
    const p = await app.call('projects.get', { id: projectId });
    const closed = await app.call('projects.close', { id: projectId, rev: p.project.rev, kind: 'approved', comment: 'Fin de l’essai' });
    await app.call('projects.archive', { id: projectId, rev: closed.rev });
    await expect(add(make('plan.pdf'), 'Archivé')).rejects.toBeDefined();
    await app.call('projects.unarchive', { id: projectId, rev: (await app.call('projects.get', { id: projectId })).project.rev });
    await noDocument();
  });

  it('fichier au-delà de la capacité de l’outil de lecture (51 Mio) : importé en entier, sans texte, avec sa note (D-SD-5)', async () => {
    const big = join(src, 'gros.docx');
    const fd = openSync(big, 'w');
    ftruncateSync(fd, 51 * 1024 * 1024);
    closeSync(fd);
    const t0 = Date.now();
    const d = await add(big, 'Gros fichier');
    expect(Date.now() - t0).toBeLessThan(10_000);
    expect(d.versions[0]!.size).toBe(51 * 1024 * 1024);
    expect(d.versions[0]!.note ?? '').toMatch(/capacité/i);
  }, 30_000);
});

describe('A2 — anciens formats (convertisseur simulé)', () => {
  it('la liste de la fenêtre est celle des clés de LEGACY_FORMATS', () => {
    expect([...LEGACY_EXTENSIONS].sort()).toEqual(Object.keys(LEGACY_FORMATS).sort());
  });

  const CASES = [
    { name: 'note.doc', out: '.docx' },
    { name: 'modele.dot', out: '.docx' },
    { name: 'tableau.xls', out: '.xlsx' },
    { name: 'tableau.xlsb', out: '.xlsx' },
    { name: 'presentation.ppt', out: '.pptx' },
    { name: 'diaporama.pps', out: '.pptx' },
  ];
  it.each(CASES)('$name : rangé converti ($out)', async ({ name, out }) => {
    const path = make(name);
    const d = await add(path, name);
    expect(d.versions[0]!.fileName.endsWith(out)).toBe(true);
    // SEC-OUVERTURE-PROGRAMMES : comme `importVersion` et `importTemplate`, `importFile` reporte la note de conversion.
    expect(d.versions[0]!.note).toMatch(new RegExp(name.replace('.', '\\.')));
    expect(d.versions[0]!.sha256).toBe(sha256(readFileSync(d.versions[0]!.absolutePath)));
  });

  it('sans convertisseur : refus en français, aucun document créé', async () => {
    process.env[CONVERTER_ENV] = 'none';
    resetConverterCache();
    const path = make('note.doc');
    await expect(add(path, 'Ancien')).rejects.toMatchObject({ code: 'UNSUPPORTED' });
    await noDocument();
  });

  it.runIf(hasSoffice)('LibreOffice réel : un .docx renommé .doc est converti ou refusé proprement', async () => {
    delete process.env[CONVERTER_ENV];
    resetConverterCache();
    const path = make('reel.doc');
    // Un fichier OOXML sous un nom « .doc » n'est pas un vrai binaire ancien : le constat porte sur la chaîne, pas sur le format.
    const outcome = await add(path, 'Réel').then(
      (d) => ({ ok: true as const, name: d.versions[0]!.fileName }),
      (e: { code: string }) => ({ ok: false as const, code: e.code }),
    );
    if (outcome.ok) expect(outcome.name.endsWith('.docx')).toBe(true);
    else expect(['VALIDATION', 'UNSUPPORTED']).toContain(outcome.code);
    if (!outcome.ok) await noDocument();
  }, 120_000);
});

describe('A2 — risque 9 : garde côté service (SEC-OUVERTURE-PROGRAMMES)', () => {
  it('un .bat est refusé par documents.importFile, au service : aucun document créé', async () => {
    const bat = join(src, 'lance.bat');
    writeFileSync(bat, '@echo off\r\necho bonjour\r\n');
    await expect(add(bat, 'Script')).rejects.toMatchObject({ code: 'VALIDATION' });
    await noDocument();
  });
});
