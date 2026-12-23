/**
 * Copies de travail du module Documents depuis des fichiers **réellement** en lecture seule (aucune imitation ; audit du
 * 2026-10-16, constats B1 et M3) : version de modèle publiée (0o444), version de document (0o444), modèle de la personne
 * protégé en écriture. Rejoué par la recette Windows sous le Node d'Electron (processus principal, lié à libc++), avec le
 * montage du rejeu qui y rend au produit le convertisseur simulé (`tests/setup-rejeu-electron.ts` ; sans lui, le produit
 * se croit installé et ignore PROJECT_OS_CONVERTER, CH-79) : `POS_TEST_REJEU_ELECTRON=1` et `ELECTRON_RUN_AS_NODE=1`,
 * puis `node_modules\electron\dist\electron.exe node_modules\vitest\vitest.mjs run <ce fichier>`. Convertisseur simulé :
 * la chaîne du produit est éprouvée (copie d'entrée, dossier de travail, retrait), jamais une conversion réelle.
 *
 * Ce qui est éprouvé :
 * - la copie « rien à retirer » d'un modèle (`anonymizedCopy`, `package.ts`) et la copie d'entrée du convertisseur
 *   (`convertFile`) sont inscriptibles, aux mêmes octets, quelle que soit la protection de la source. Sous Linux
 *   (exécuté), `copyFileSync` reportait le mode 0o444 de la source (libuv) ; sous Windows, que `CopyFileW` reporte
 *   l'attribut lecture seule est une hypothèse forte (documentation Win32) que ce fichier vérifie une fois rejoué ;
 * - l'export du fichier d'un modèle publié, l'export et l'aperçu PDF d'une version réussissent et ne laissent aucun
 *   dossier de travail (sous Windows dans Electron, avant correction : EPERM, ou dossier resté).
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { chmodSync, mkdtempSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { Binding } from '../../src/core/contracts/api/documents';
import { adapterOf } from '../../src/backend/modules/documents/adapters';
import { CONVERTER_ENV, resetConverterCache } from '../../src/backend/modules/documents/converter';
import { sha256 } from '../../src/backend/util/hash';
import { writeDocx } from '../fixtures/documents/docx-builder';
import { NOTE_BINDINGS, NOTE_METHOD_KEY, noteMethod } from '../fixtures/documents/method';
import { CORPUS_DIR } from '../fixtures/formats/corpus';
import { windowsLauncher } from '../fixtures/formats/fake-converter';
import { redirectTmp } from '../fixtures/formats/private-tmp';
import { testEnv, type TestEnv } from '../helpers/backend';
import { copyFileSync, existsSync, readFileSync, statSync } from '../../src/backend/util/fs';

/**
 * Convertisseur simulé qui relève, pour chaque entrée reçue, si elle est inscriptible (`FAKE_RECORD`, une ligne JSON par
 * entrée), puis produit un PDF minimal ; `--version` comme LibreOffice. Lancement comme `fake-converter.ts` (script
 * `#!/bin/sh`, ou `soffice.cmd` sous Windows).
 */
const RECORDING = String.raw`
const fs = require('node:fs');
const path = require('node:path');
const args = process.argv.slice(2);
if (args.includes('--version')) { process.stdout.write('LibreOffice 24.8.0.1 abcdef (simulé)\n'); process.exit(0); }
const outDir = args[args.indexOf('--outdir') + 1];
for (const input of args.slice(args.indexOf('--outdir') + 2)) {
  if (process.env.FAKE_RECORD && /[\\/]entree[\\/]source\./.test(input)) fs.appendFileSync(process.env.FAKE_RECORD, JSON.stringify({ input, writable: (fs.statSync(input).mode & 0o200) !== 0 }) + '\n');
  fs.writeFileSync(path.join(outDir, path.basename(input).replace(/\.[^.]+$/, '') + '.pdf'), '%PDF-1.4\n% simulé\n%%EOF\n');
}
`;
function recordingConverter(dir: string): string {
  const js = join(dir, 'faux-soffice.cjs');
  writeFileSync(js, RECORDING);
  if (process.platform === 'win32') {
    const launcher = join(dir, 'soffice.cmd');
    writeFileSync(launcher, windowsLauncher(process.execPath));
    return launcher;
  }
  const launcher = join(dir, 'soffice');
  writeFileSync(launcher, `#!/bin/sh\nexec "${process.execPath}" "${js}" "$@"\n`);
  chmodSync(launcher, 0o755);
  return launcher;
}

let env: TestEnv;
let app: BackendApp;
let projectId: string;
let temp: string;
let record: string;
let restoreTmp: () => void = () => {};
const saved = { converter: process.env[CONVERTER_ENV], record: process.env['FAKE_RECORD'] };
const writable = (path: string) => (statSync(path).mode & 0o200) !== 0;
const leftovers = () => readdirSync(temp).filter((name) => /^project-os-(modele|conversion)-/.test(name));
const recorded = (): { input: string; writable: boolean }[] => (existsSync(record) ? readFileSync(record, 'utf8').trim().split('\n').map((l) => JSON.parse(l) as { input: string; writable: boolean }) : []);

beforeEach(async () => {
  env = testEnv();
  temp = mkdtempSync(join(env.root, 'tmp-'));
  record = join(env.root, 'entrees.log');
  process.env[CONVERTER_ENV] = recordingConverter(mkdtempSync(join(env.root, 'conv-')));
  process.env['FAKE_RECORD'] = record;
  restoreTmp = redirectTmp(temp);
  resetConverterCache();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
  await app.call('methods.importDefinition', { definition: noteMethod() });
  projectId = (await app.call('projects.create', { name: 'Refonte intranet', code: 'PRJ', methodKey: NOTE_METHOD_KEY })).id;
});

afterEach(() => {
  for (const [k, v] of [[CONVERTER_ENV, saved.converter], ['FAKE_RECORD', saved.record]] as const) {
    if (v === undefined) delete process.env[k];
    else process.env[k] = v;
  }
  restoreTmp();
  resetConverterCache();
  env.cleanup();
});

describe('copie « rien à retirer » d’un modèle protégé en écriture (anonymizedCopy, package.ts)', () => {
  it.each([
    ['docx', () => writeDocx(join(env.root, 'source.docx'))],
    ['odt', () => join(CORPUS_DIR, 'texte/note.odt')],
  ] as const)('%s : copie aux mêmes octets, inscriptible ; la source reste protégée', (format, source) => {
    const adapter = adapterOf(format);
    // Premier passage : métadonnées retirées ; le second n'a plus rien à retirer (cas d'un modèle importé puis publié).
    const clean = join(env.root, `propre.${format}`);
    adapter.anonymizedCopy(source(), clean);
    chmodSync(clean, 0o444);
    expect(writable(clean)).toBe(false);
    const copy = join(env.root, `copie.${format}`);
    expect(adapter.anonymizedCopy(clean, copy)).toEqual([]);
    expect(sha256(readFileSync(copy))).toBe(sha256(readFileSync(clean)));
    expect(writable(copy)).toBe(true);
    expect(writable(clean)).toBe(false);
  });
});

describe('export du fichier d’une version de modèle publiée (exportTemplateFile, B1)', () => {
  it('retrait des métadonnées demandé, rien à retirer : export réussi aux octets de la version, fichier inscriptible, aucun dossier de travail laissé', async () => {
    const t = await app.call('documents.importTemplate', { sourcePath: writeDocx(join(env.root, 'Note de lancement.docx')), name: 'Note de lancement', methodKey: NOTE_METHOD_KEY, typeKey: 'note' });
    await app.call('documents.setBindings', { versionId: t.versions[0]!.id, bindings: NOTE_BINDINGS as unknown as Binding[] });
    const v = (await app.call('documents.publishTemplateVersion', { versionId: t.versions[0]!.id })).versions[0]!;
    expect(writable(v.absolutePath)).toBe(false);
    for (const anonymize of [true, false]) {
      const target = join(env.root, `modele-${anonymize}.docx`);
      const out = await app.call('documents.exportTemplateFile', { versionId: v.id, targetPath: target, anonymize });
      expect(out).toMatchObject({ path: target, removed: [], sha256: sha256(readFileSync(v.absolutePath)) });
      expect(writable(target)).toBe(true);
      expect(leftovers()).toEqual([]);
    }
  });
});

describe('conversion d’une version de document (convertFile, M3)', () => {
  it('export et aperçu PDF d’une version 0o444 : la copie d’entrée remise au convertisseur est inscriptible, aucun dossier de travail laissé', async () => {
    const d = await app.call('documents.importFile', { projectId, typeKey: 'note', sourcePath: join(CORPUS_DIR, 'texte/note.docx'), title: 'Note' });
    const v = d.versions[0]!;
    expect(writable(v.absolutePath)).toBe(false);
    const target = join(env.root, 'note.pdf');
    await app.call('documents.exportPdf', { documentId: d.item.id, versionId: v.id, targetPath: target });
    expect(readFileSync(target).subarray(0, 5).toString('latin1')).toBe('%PDF-');
    await app.call('documents.previewPdf', { documentId: d.item.id, versionId: v.id });
    expect(recorded()).toEqual([expect.objectContaining({ writable: true }), expect.objectContaining({ writable: true })]);
    expect(leftovers()).toEqual([]);
    // La version de l'espace reste protégée et intacte.
    expect(writable(v.absolutePath)).toBe(false);
    expect(sha256(readFileSync(v.absolutePath))).toBe(v.sha256);
  });

  it('fichier de la personne protégé en écriture (conversion témoin comprise) : copie d’entrée inscriptible, original intact', async () => {
    const source = join(env.root, 'ancien.docx');
    copyFileSync(join(CORPUS_DIR, 'texte/note.docx'), source);
    chmodSync(source, 0o444);
    const { convertFile, requireConverter } = await import('../../src/backend/modules/documents/converter');
    const converter = await requireConverter('text', 'Essai');
    const pdf = await convertFile(converter.path, source, 'pdf', 'Essai');
    expect(pdf.subarray(0, 5).toString('latin1')).toBe('%PDF-');
    expect(recorded()).toEqual([expect.objectContaining({ writable: true })]);
    expect(writable(source)).toBe(false);
    expect(leftovers()).toEqual([]);
  });
});
