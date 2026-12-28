/**
 * NOV-01, point 5 (audit du 21/12/2026) — aller et retour réel dans LibreOffice (Linux seulement) : un document généré, ouvert et
 * réenregistré par LibreOffice dans son format, garde une rubrique vide « À compléter : … » reconnue comme vide ; aucun écart
 * n'est inventé. Même vérification avec l'ancien repère « [Valeur absente : …] » d'un document produit avant ce changement, et,
 * à l'inverse, le même texte tapé par une personne est montré comme sa saisie.
 * Classeur OpenDocument non essayé : LibreOffice Calc retire les signets des cellules, rien n'y est donc relu (déjà vrai avant).
 * Essai **ignoré avec sa raison** si LibreOffice manque. Word et Excel eux-mêmes ne sont pas essayés ici.
 */
import { spawnSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { extname, join } from 'node:path';
import { afterAll, afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { conversionArgs, CONVERTER_ENV, converterStatus, resetConverterCache } from '../../src/backend/modules/documents/converter';
import type { Binding } from '../../src/core/contracts/api/documents';
import { missingMarker, sheetMissingMarker } from '../../src/core/documents/missing-marker';
import { NOTE_BINDINGS, NOTE_METHOD_KEY, noteMethod } from '../fixtures/documents/method';
import { CORPUS_DIR } from '../fixtures/formats/corpus';
import { editZip } from '../fixtures/formats/odf-builder';
import { testEnv, type TestEnv } from '../helpers/backend';
import { exigerLibreOffice } from '../helpers/exigence-composants.mjs';

const onLinux = process.platform === 'linux';
const saved = process.env[CONVERTER_ENV];
delete process.env[CONVERTER_ENV];
const status = onLinux ? await converterStatus(true) : null;
if (saved !== undefined) process.env[CONVERTER_ENV] = saved;
resetConverterCache();
const available = onLinux && exigerLibreOffice(status?.state === 'available', status?.detail ?? 'LibreOffice non cherché');
const soffice = status?.path ?? 'soffice';

const dir = mkdtempSync(join(tmpdir(), 'nov01-lo-'));
afterAll(() => rmSync(dir, { recursive: true, force: true }));

let env: TestEnv;
let app: BackendApp;
let projectId: string;
beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Espace fictif' });
  await app.call('methods.importDefinition', { definition: noteMethod() });
  projectId = (await app.call('projects.create', { name: 'Refonte intranet', code: 'PRJ', methodKey: NOTE_METHOD_KEY, fields: { objectif: 'Moderniser intranet' } })).id;
  await app.call('items.create', { projectId, typeKey: 'action', title: 'Recenser les besoins' });
});
afterEach(() => env.cleanup());

/** Un classeur a ses propres signes (D-758) : le repère attendu dépend du fichier. */
const nouveau = (file: string) => (file.endsWith('.xlsx') ? sheetMissingMarker : missingMarker)('Projet — Responsable du projet');
const sansRepere = (file: string, par: string) => (x: string) => x.replace(nouveau(file), par);
const TAPE = 'À compléter : responsable du projet';

async function generated(file: string) {
  const t = await app.call('documents.importTemplate', { sourcePath: join(CORPUS_DIR, file), name: 'Note', methodKey: NOTE_METHOD_KEY, typeKey: 'note', metadata: 'keep' });
  await app.call('documents.setBindings', { versionId: t.versions[0]!.id, bindings: NOTE_BINDINGS as unknown as Binding[] });
  await app.call('documents.publishTemplateVersion', { versionId: t.versions[0]!.id });
  return app.call('documents.generate', { projectId, templateId: t.id, title: 'Note' });
}

/** Le fichier de travail, ouvert puis réenregistré par LibreOffice dans le même format. */
function resave(path: string): void {
  const work = mkdtempSync(join(dir, 'lo-'));
  const out = join(work, 'sortie');
  mkdirSync(out);
  const r = spawnSync(soffice, conversionArgs(join(work, 'profil'), extname(path).slice(1), out, [path]), { encoding: 'utf8', timeout: 120_000 });
  const produced = readdirSync(out);
  expect(produced, `${r.stderr} ${r.stdout}`).toHaveLength(1);
  copyFileSync(join(out, produced[0]!), path);
}

/**
 * Classeur : LibreOffice ne garde pas la note du nom défini, qui permet d'isoler une valeur mêlée à du texte dans sa cellule
 * (« Note — {{projet}} »). Ces cellules sont alors relues en entier : comportement d'avant ce changement, sans lien avec le repère.
 */
const COMPOSED = ['projet', 'reference', 'date', 'statut'];

async function reread(documentId: string, file: string) {
  expect(await app.call('documents.syncExternal', { projectId })).toEqual([expect.objectContaining({ documentId, version: 2 })]);
  const d = await app.call('documents.divergences', { documentId });
  expect(d.unavailable).toBeNull();
  const composed = file.endsWith('.xlsx') ? COMPOSED : [];
  return Object.fromEntries(d.divergences.filter((x) => !composed.includes(x.key)).map((x) => [x.key, x.documentValue]));
}

describe.skipIf(!available)(`LibreOffice réel : ${available ? status?.path : 'absent, ou hors Linux'}`, () => {
  it.each(['texte/note.docx', 'texte/note.odt', 'texte/note.rtf', 'tableur/note.xlsx'])('%s : réenregistré, les rubriques vides restent reconnues, aucun écart', async (file) => {
    const g = await generated(file);
    expect(g.report.missing.map((m) => m.label)).toContain('Projet — Responsable du projet');
    resave(g.document.workingPath!);
    expect(await reread(g.document.item.id, file)).toEqual({});
  }, 180_000);

  it.each(['texte/note.docx', 'tableur/note.xlsx'])('%s : ancien repère d’un document déjà produit, réenregistré, toujours reconnu', async (file) => {
    const g = await generated(file);
    editZip(g.document.workingPath!, sansRepere(file, '[Valeur absente : Projet — Responsable du projet]'));
    resave(g.document.workingPath!);
    expect(await reread(g.document.item.id, file)).toEqual({});
  }, 180_000);

  it.each(['texte/note.docx', 'tableur/note.xlsx'])('%s : le même texte tapé par une personne est sa saisie', async (file) => {
    const g = await generated(file);
    editZip(g.document.workingPath!, sansRepere(file, TAPE));
    resave(g.document.workingPath!);
    expect(await reread(g.document.item.id, file)).toEqual({ responsable: TAPE });
  }, 180_000);
});
