/**
 * Retrait des dossiers de travail du module Documents face aux fichiers en lecture seule (audit du 2026-10-16, constats
 * B1 et M3 ; recette Windows du 2026-10-15, export XLSB, pour le mécanisme) :
 * - B1, `exportTemplateFile` : la copie de travail d'une version de modèle publiée (0o444) en héritait quand il n'y avait
 *   rien à retirer (`copyFileSync` de `package.ts`) ; le `rmSync` du `finally` remplaçait alors l'export **réussi** par
 *   une erreur EPERM brute (création d'extension impossible : « Retirer les métadonnées » y est coché par défaut) ;
 * - M3, `convertFile` : la copie d'entrée d'une version (0o444) en héritait aussi ; l'échec du retrait était avalé, le
 *   dossier restait sans trace avec une copie du document et le profil jetable de LibreOffice, à chaque export ou aperçu.
 *
 * Établi par lecture des sources, non exécuté sous Windows : dans le processus principal (Node 24.21.0 d'Electron 44.7.0,
 * lié à libc++), `rmSync` refuse en EPERM un fichier à l'attribut lecture seule ; `node` ne le montre pas. Ces essais
 * l'imitent à la frontière du système de fichiers :
 * - `libcxx` : `rmSync` d'un dossier de travail refusé en EPERM tant que l'arborescence contient un fichier sans droit
 *   d'écriture ;
 * - `remaining` : refus du retrait asynchrone (`fs.promises.rm`) — verrou passager (antivirus, indexation, processus
 *   arrêté qui n'a pas encore rendu ses poignées) ou durable ; `code` choisit le code du refus.
 * Vérifié sous Linux (exécuté) : `copyFileSync` reporte le mode 0o444 de la source sur la copie (libuv). Sous Windows, que
 * `CopyFileW` reporte l'attribut lecture seule est une hypothèse forte (documentation Win32) : rejouée sans imitation par
 * `documents-readonly-real.test.ts`. Ces deux fichiers sont rejoués par la recette Windows sous le Node d'Electron
 * (montage `tests/setup-rejeu-electron.ts`, convertisseur simulé ; aucun LibreOffice requis).
 * Garanties éprouvées : un export ou une conversion réussis ne sont jamais perdus par le retrait ; un refus d'origine
 * n'est jamais masqué (code et détails gardés, avertissement ajouté) ; aucun dossier n'est laissé sans avertissement ni
 * trace au journal du poste.
 */
import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from 'vitest';
import { chmodSync, mkdtempSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { readFileSync, statSync } from '../../src/backend/util/fs';

const fault = vi.hoisted(() => ({ libcxx: false, refused: 0, remaining: 0, calls: 0, code: 'EBUSY' }));
vi.mock('node:fs', async (importOriginal) => {
  const real = await importOriginal<typeof import('node:fs')>();
  const work = /project-os-(modele|conversion)-/;
  const readOnlyInside = (path: string): boolean => {
    try {
      return (real.readdirSync(path, { recursive: true }) as string[]).some((name) => (real.lstatSync(`${path}/${name}`).mode & 0o200) === 0);
    } catch {
      return false;
    }
  };
  const rmSync: typeof real.rmSync = (path, options) => {
    const text = String(path);
    if (fault.libcxx && work.test(text) && readOnlyInside(text)) {
      fault.refused++;
      throw Object.assign(new Error(`EPERM, Permission denied: ${text}`), { code: 'EPERM', syscall: 'rm', path: text });
    }
    return real.rmSync(path, options);
  };
  return { ...real, default: { ...real, rmSync }, rmSync };
});
vi.mock('node:fs/promises', async (importOriginal) => {
  const real = await importOriginal<typeof import('node:fs/promises')>();
  const work = /project-os-(modele|conversion)-/;
  const rm: typeof real.rm = async (path, options) => {
    const text = String(path);
    if (work.test(text) && fault.remaining > 0) {
      fault.remaining--;
      fault.calls++;
      throw Object.assign(new Error(`${fault.code}: resource busy or locked, rmdir '${text}'`), { code: fault.code, syscall: 'rmdir' });
    }
    return real.rm(path, options);
  };
  return { ...real, default: { ...real, rm }, rm };
});

import type { BackendApp } from '../../src/backend/app/backend-app';
import type { Binding } from '../../src/core/contracts/api/documents';
import { PosError } from '../../src/core/contracts/errors';
import { CONVERTER_ENV, converterStatus, convertFile, resetConverterCache } from '../../src/backend/modules/documents/converter';
import { WORK_DIRECTORY_REMOVAL_ATTEMPTS } from '../../src/backend/util/files';
import { sha256 } from '../../src/backend/util/hash';
import { writeDocx } from '../fixtures/documents/docx-builder';
import { NOTE_BINDINGS, NOTE_METHOD_KEY, noteMethod } from '../fixtures/documents/method';
import { CORPUS_DIR } from '../fixtures/formats/corpus';
import { writeFakeConverter } from '../fixtures/formats/fake-converter';
import { redirectTmp } from '../fixtures/formats/private-tmp';
import { testEnv, type TestEnv } from '../helpers/backend';
import { empreinteDe } from '../helpers/lire-fichier';

let env: TestEnv;
let app: BackendApp;
let projectId: string;
let fake: string;
let temp: string;
let warn: MockInstance<typeof console.warn>;
let restoreTmp: () => void = () => {};
const saved = { converter: process.env[CONVERTER_ENV], mode: process.env['FAKE_CONVERTER_MODE'] };

/** Dossiers de travail restés dans le dossier temporaire privé de l'essai. */
const leftovers = (prefix: 'project-os-modele-' | 'project-os-conversion-') => readdirSync(temp).filter((name) => name.startsWith(prefix));
/** Traces du nettoyage au journal du poste. */
const traces = () => warn.mock.calls.map((args) => args.map(String).join(' ')).filter((line) => line.startsWith('[documents:nettoyage]'));
const TEMPLATE_LEFTOVER = /Le dossier de travail temporaire n’a pas pu être supprimé : il peut contenir une copie du modèle, supprimez-le \(.*project-os-modele-[^)]*\)\.$/;
const CONVERSION_LEFTOVER = /Le dossier de travail temporaire de la conversion n’a pas pu être supprimé : il contient une copie du document et le profil jetable de LibreOffice, supprimez-le \(.*project-os-conversion-[^)]*\)\.$/;

beforeEach(async () => {
  Object.assign(fault, { libcxx: false, refused: 0, remaining: 0, calls: 0, code: 'EBUSY' });
  env = testEnv();
  fake = writeFakeConverter(mkdtempSync(join(env.root, 'conv-')));
  temp = mkdtempSync(join(env.root, 'tmp-'));
  process.env[CONVERTER_ENV] = fake;
  delete process.env['FAKE_CONVERTER_MODE'];
  restoreTmp = redirectTmp(temp);
  resetConverterCache();
  warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
  await app.call('methods.importDefinition', { definition: noteMethod() });
  projectId = (await app.call('projects.create', { name: 'Refonte intranet', code: 'PRJ', methodKey: NOTE_METHOD_KEY })).id;
});

afterEach(() => {
  Object.assign(fault, { libcxx: false, remaining: 0 });
  warn.mockRestore();
  for (const [k, v] of [[CONVERTER_ENV, saved.converter], ['FAKE_CONVERTER_MODE', saved.mode]] as const) {
    if (v === undefined) delete process.env[k];
    else process.env[k] = v;
  }
  restoreTmp();
  resetConverterCache();
  env.cleanup();
});

/** Modèle importé (métadonnées retirées par défaut), relié, publié : son fichier passe en lecture seule (0o444). */
async function publishedTemplate(): Promise<{ versionId: string; path: string; sha256: string }> {
  const t = await app.call('documents.importTemplate', { sourcePath: writeDocx(join(env.root, 'Note de lancement.docx')), name: 'Note de lancement', methodKey: NOTE_METHOD_KEY, typeKey: 'note' });
  const v = t.versions[0]!;
  await app.call('documents.setBindings', { versionId: v.id, bindings: NOTE_BINDINGS as unknown as Binding[] });
  const published = await app.call('documents.publishTemplateVersion', { versionId: v.id });
  const version = published.versions[0]!;
  // Préalable de l'essai : la version publiée est bien en lecture seule.
  expect(statSync(version.absolutePath).mode & 0o222).toBe(0);
  return { versionId: version.id, path: version.absolutePath, sha256: empreinteDe(version.absolutePath) };
}

/** Version 1 d'un document importé : fichier de version en lecture seule (0o444). */
async function documentVersion(): Promise<{ documentId: string; versionId: string; path: string }> {
  const d = await app.call('documents.importFile', { projectId, typeKey: 'note', sourcePath: join(CORPUS_DIR, 'texte/note.docx'), title: 'Note' });
  const v = d.versions[0]!;
  expect(statSync(v.absolutePath).mode & 0o222).toBe(0);
  return { documentId: d.item.id, versionId: v.id, path: v.absolutePath };
}

async function refusalOf(p: Promise<unknown>): Promise<PosError> {
  const e = await p.then(() => null, (error: unknown) => error);
  expect(PosError.is(e)).toBe(true);
  return e as PosError;
}

describe('B1 — export du fichier d’une version de modèle publiée (exportTemplateFile)', () => {
  it('rmSync du processus principal sous Windows imité, retrait des métadonnées demandé et rien à retirer : export réussi, mêmes octets, aucun dossier laissé ; export suivant possible', async () => {
    const v = await publishedTemplate();
    fault.libcxx = true;
    for (const name of ['modele-1.docx', 'modele-2.docx']) {
      const target = join(env.root, name);
      const out = await app.call('documents.exportTemplateFile', { versionId: v.versionId, targetPath: target, anonymize: true });
      expect(out).toMatchObject({ path: target, removed: [], sha256: v.sha256, replaced: false });
      expect(sha256(readFileSync(target))).toBe(v.sha256);
      expect(leftovers('project-os-modele-')).toEqual([]);
    }
    expect(traces()).toEqual([]);
  });

  it('parcours de l’audit : création d’une extension avec ce modèle, « Retirer les métadonnées » coché : extension écrite, aucun dossier laissé', async () => {
    const v = await publishedTemplate();
    const templateId = (await app.call('documents.listTemplates', {}))[0]!.id;
    fault.libcxx = true;
    const target = join(env.root, 'modeles.posext');
    const created = await app.call('extensions.create', { targetPath: target, id: 'partage.modeles', name: 'Modèles', version: '1.0.0', methods: [], templates: [{ templateId, anonymize: true }] });
    expect(created.path).toBe(target);
    expect(created.manifest.contributions).toEqual([expect.objectContaining({ kind: 'template', sha256: v.sha256 })]);
    expect(statSync(target).size).toBeGreaterThan(0);
    expect(leftovers('project-os-modele-')).toEqual([]);
    expect(traces()).toEqual([]);
  });

  it('verrou passager (deux refus) : repris, export réussi sans trace, dossier retiré', async () => {
    const v = await publishedTemplate();
    fault.remaining = 2;
    const out = await app.call('documents.exportTemplateFile', { versionId: v.versionId, targetPath: join(env.root, 'modele.docx'), anonymize: true });
    expect(out.sha256).toBe(v.sha256);
    expect(fault.calls).toBe(2);
    expect(leftovers('project-os-modele-')).toEqual([]);
    expect(traces()).toEqual([]);
  });

  it('retrait impossible : l’export réussi est rendu, le fichier écrit, et le dossier resté est tracé au journal par son chemin', async () => {
    const v = await publishedTemplate();
    fault.remaining = 1000;
    const target = join(env.root, 'modele.docx');
    const out = await app.call('documents.exportTemplateFile', { versionId: v.versionId, targetPath: target, anonymize: true });
    expect(out).toMatchObject({ path: target, removed: [], sha256: v.sha256 });
    expect(sha256(readFileSync(target))).toBe(v.sha256);
    expect(fault.calls).toBe(WORK_DIRECTORY_REMOVAL_ATTEMPTS);
    const left = leftovers('project-os-modele-');
    expect(left).toHaveLength(1);
    const lines = traces();
    expect(lines).toHaveLength(1);
    expect(lines[0]).toMatch(TEMPLATE_LEFTOVER);
    expect(lines[0]).toContain(left[0]);
  });

  it('refus d’origine (fichier de destination protégé en écriture) et retrait impossible : CONFLICT et détails gardés, message suivi de l’avertissement', async () => {
    const v = await publishedTemplate();
    const locked = join(env.root, 'protege.docx');
    writeFileSync(locked, 'à garder');
    chmodSync(locked, 0o444);
    fault.remaining = 1000;
    const e = await refusalOf(app.call('documents.exportTemplateFile', { versionId: v.versionId, targetPath: locked, anonymize: true, overwrite: true }));
    expect(e.code).toBe('CONFLICT');
    expect(e.details).toEqual({ target: locked });
    expect(e.message.startsWith('Le fichier est protégé en écriture : rien n’a été remplacé. Retirez la protection puis recommencez. ')).toBe(true);
    expect(e.message).toMatch(TEMPLATE_LEFTOVER);
    expect(readFileSync(locked, 'utf8')).toBe('à garder');
    expect(leftovers('project-os-modele-')).toHaveLength(1);
  });

  it('refus d’origine et verrou passager : refus inchangé, sans avertissement, dossier retiré', async () => {
    const v = await publishedTemplate();
    const locked = join(env.root, 'protege.docx');
    writeFileSync(locked, 'à garder');
    chmodSync(locked, 0o444);
    fault.remaining = 2;
    const e = await refusalOf(app.call('documents.exportTemplateFile', { versionId: v.versionId, targetPath: locked, anonymize: true, overwrite: true }));
    expect(e).toMatchObject({ code: 'CONFLICT', message: 'Le fichier est protégé en écriture : rien n’a été remplacé. Retirez la protection puis recommencez.' });
    expect(fault.calls).toBe(2);
    expect(leftovers('project-os-modele-')).toEqual([]);
  });
});

describe('M3 — conversion d’une version en lecture seule (convertFile : export et aperçu PDF)', () => {
  it('rmSync du processus principal sous Windows imité : export et aperçu PDF d’une version 0o444 réussis, aucun dossier de conversion laissé, aucune trace', async () => {
    const d = await documentVersion();
    await converterStatus();
    fault.libcxx = true;
    const target = join(env.root, 'note.pdf');
    const out = await app.call('documents.exportPdf', { documentId: d.documentId, versionId: d.versionId, targetPath: target });
    expect(readFileSync(target).subarray(0, 5).toString('latin1')).toBe('%PDF-');
    expect(out.path).toBe(target);
    expect(leftovers('project-os-conversion-')).toEqual([]);
    const preview = await app.call('documents.previewPdf', { documentId: d.documentId, versionId: d.versionId });
    expect(readFileSync(preview.path).subarray(0, 5).toString('latin1')).toBe('%PDF-');
    expect(leftovers('project-os-conversion-')).toEqual([]);
    expect(traces()).toEqual([]);
  });

  it('retrait impossible après une conversion réussie : le PDF est écrit, le dossier resté est tracé au journal par son chemin', async () => {
    const d = await documentVersion();
    await converterStatus();
    fault.remaining = 1000;
    const target = join(env.root, 'note.pdf');
    await app.call('documents.exportPdf', { documentId: d.documentId, versionId: d.versionId, targetPath: target });
    expect(readFileSync(target).subarray(0, 5).toString('latin1')).toBe('%PDF-');
    expect(fault.calls).toBe(WORK_DIRECTORY_REMOVAL_ATTEMPTS);
    const left = leftovers('project-os-conversion-');
    expect(left).toHaveLength(1);
    const lines = traces();
    expect(lines).toHaveLength(1);
    expect(lines[0]!.startsWith('[documents:nettoyage] Export PDF : ')).toBe(true);
    expect(lines[0]).toMatch(CONVERSION_LEFTOVER);
    expect(lines[0]).toContain(left[0]);
  });

  it('refus du convertisseur (aucun fichier produit) et retrait impossible : VALIDATION et détails gardés, message suivi de l’avertissement', async () => {
    const d = await documentVersion();
    process.env['FAKE_CONVERTER_MODE'] = 'fail';
    fault.remaining = 1000;
    const e = await refusalOf(convertFile(fake, d.path, 'pdf', 'Essai'));
    expect(e.code).toBe('VALIDATION');
    expect(e.details).toMatchObject({ produced: [] });
    expect(e.message.startsWith('Essai : le convertisseur n’a produit aucun fichier (Error: source file could not be loaded). ')).toBe(true);
    expect(e.message).toMatch(CONVERSION_LEFTOVER);
    expect(leftovers('project-os-conversion-')).toHaveLength(1);
  });

  it('refus du convertisseur et verrou passager (deux refus) : refus inchangé, sans avertissement, dossier retiré', async () => {
    const d = await documentVersion();
    process.env['FAKE_CONVERTER_MODE'] = 'fail';
    fault.remaining = 2;
    const e = await refusalOf(convertFile(fake, d.path, 'pdf', 'Essai'));
    expect(e).toMatchObject({ code: 'VALIDATION', message: 'Essai : le convertisseur n’a produit aucun fichier (Error: source file could not be loaded).' });
    expect(fault.calls).toBe(2);
    expect(leftovers('project-os-conversion-')).toEqual([]);
    expect(traces()).toEqual([]);
  });

  it('source introuvable (erreur système) et retrait impossible : INTERNAL avec l’avertissement, code système et erreur d’origine gardés', async () => {
    fault.remaining = 1000;
    const e = await refusalOf(convertFile(fake, join(env.root, 'absent.docx'), 'pdf', 'Essai'));
    expect(e).toMatchObject({ code: 'INTERNAL', details: { systemCode: 'ENOENT' } });
    expect(e.message.startsWith('Erreur interne inattendue. ')).toBe(true);
    expect(e.message).toMatch(CONVERSION_LEFTOVER);
    expect((e as PosError & { cause?: { code?: string } }).cause?.code).toBe('ENOENT');
  });

  it('conversion témoin et retrait impossible : état établi inchangé (sans avertissement mémorisé), dossier tracé au journal', async () => {
    fault.remaining = 1000;
    const status = await converterStatus(true);
    expect(status).toMatchObject({ state: 'available', path: fake });
    expect(status.detail).not.toMatch(/supprim/);
    const left = leftovers('project-os-conversion-');
    expect(left).toHaveLength(1);
    const lines = traces();
    expect(lines).toHaveLength(1);
    expect(lines[0]).toMatch(/^\[documents:nettoyage\] Conversion témoin : le dossier de travail temporaire n’a pas pu être supprimé \(fichiers témoins et profil jetable de LibreOffice, aucune donnée de l’Espace de travail ; EBUSY\) : supprimez-le \(.*project-os-conversion-/);
    expect(lines[0]).toContain(left[0]);
  });
});
