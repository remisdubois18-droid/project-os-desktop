/**
 * FMT-PPTX (UC-28) — étape 1 de la fiche, éprouvée avec le vrai LibreOffice Impress : une présentation produite par
 * Project OS, **ouverte, modifiée au clavier (UNO) et enregistrée en .pptx par Impress**, garde ses repères ; les écarts
 * relus sont exactement ceux de la saisie (aucun écart inventé par l'enregistrement, qui fusionne les runs et renomme les
 * espaces réservés), avec leur provenance, et le report confirmé écrit la donnée de référence. Une saisie qui écrase la
 * fin d'une valeur fait refuser la relecture (repère coupé), sans écart.
 *
 * **Limité à Linux** et ignoré proprement si LibreOffice ou le module Python `uno` manque (exigé si
 * `PROJECT_OS_REQUIRE_LIBREOFFICE=1`, comme `formats-libreoffice.test.ts`). **PowerPoint n'est pas essayé** (absent du
 * poste) : la conservation des repères par PowerPoint reste une limite de preuve.
 */
import { spawnSync } from 'node:child_process';
import { copyFileSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { CONVERTER_ENV, converterStatus, resetConverterCache } from '../../src/backend/modules/documents/converter';
import type { Binding } from '../../src/core/contracts/api/documents';
import { NOTE_BINDINGS, NOTE_METHOD_KEY, noteMethod } from '../fixtures/documents/method';
import { CORPUS_DIR } from '../fixtures/formats/corpus';
import { testEnv, type TestEnv } from '../helpers/backend';
import { exigerLibreOffice } from '../helpers/exigence-composants.mjs';

const onLinux = process.platform === 'linux';
const saved = process.env[CONVERTER_ENV];
delete process.env[CONVERTER_ENV];
const status = onLinux ? await converterStatus(true) : null;
if (saved !== undefined) process.env[CONVERTER_ENV] = saved;
resetConverterCache();
const uno = onLinux && spawnSync('python3', ['-c', 'import uno'], { encoding: 'utf8' }).status === 0;
const available = onLinux && exigerLibreOffice(status?.state === 'available' && uno, `${status?.detail ?? 'LibreOffice non cherché'} ; module Python uno ${uno ? 'présent' : 'absent'}`);

const SCRIPT = join(__dirname, '..', 'fixtures', 'documents', 'pptx-divergence', 'impress-edit.py');
const dir = mkdtempSync(join(tmpdir(), 'fmt-pptx-lo-'));
afterAll(() => rmSync(dir, { recursive: true, force: true }));

/** Modifie `file` dans Impress (gestes de `impress-edit.py`) et l'enregistre à sa place. */
function impress(file: string, edits: [string, string, 'valeur' | 'jusqu-fin'][]): void {
  const work = mkdtempSync(join(dir, 'lo-'));
  const spec = join(work, 'edits.json');
  writeFileSync(spec, JSON.stringify(edits));
  const out = join(work, 'sortie.pptx');
  const r = spawnSync('python3', [SCRIPT, join(work, 'profil'), file, out, spec], { encoding: 'utf8', timeout: 180_000 });
  expect(r.status, `${r.stdout}\n${r.stderr}`).toBe(0);
  copyFileSync(out, file);
}

let env: TestEnv;
let app: BackendApp;
let projectId: string;

beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
  await app.call('methods.importDefinition', { definition: noteMethod() });
  projectId = (await app.call('projects.create', { name: 'Refonte intranet', code: 'PRJ', methodKey: NOTE_METHOD_KEY, fields: { objectif: 'Moderniser l’intranet' } })).id;
});
afterEach(() => env.cleanup());

async function generated() {
  const t = await app.call('documents.importTemplate', { sourcePath: join(CORPUS_DIR, 'presentation', 'note.pptx'), name: 'Note', methodKey: NOTE_METHOD_KEY, typeKey: 'note' });
  await app.call('documents.setBindings', { versionId: t.versions[0]!.id, bindings: NOTE_BINDINGS as unknown as Binding[] });
  await app.call('documents.publishTemplateVersion', { versionId: t.versions[0]!.id });
  const action = await app.call('items.create', { projectId, typeKey: 'action', title: 'Recenser les besoins' });
  const g = await app.call('documents.generate', { projectId, templateId: t.id, title: 'Présentation de lancement' });
  return { documentId: g.document.item.id, path: g.document.workingPath!, actionRef: action.ref };
}

describe.skipIf(!available)('LibreOffice Impress (Linux) : repères d’une présentation produite', () => {
  it('enregistrée sans modification : aucun écart ; modifiée au clavier : les seuls écarts saisis, provenance, report confirmé', async () => {
    const { documentId, path, actionRef } = await generated();
    impress(path, []);
    await app.call('documents.syncExternal', { projectId });
    let div = await app.call('documents.divergences', { documentId });
    expect(div.unavailable).toBeNull();
    expect(div.version).toBe(2);
    expect(div.divergences).toEqual([]);

    impress(path, [
      ['Moderniser l’intranet', 'Objectif revu en séance', 'valeur'],
      ['Recenser les besoins', 'Recenser et prioriser', 'valeur'],
    ]);
    await app.call('documents.syncExternal', { projectId });
    div = await app.call('documents.divergences', { documentId });
    expect(div.unavailable).toBeNull();
    expect(div.version).toBe(3);
    expect(div.divergences.map((d) => [d.key, d.kind, d.documentValue]).sort()).toEqual(
      [
        ['objectif', 'document_changed', 'Objectif revu en séance'],
        [`actions[${actionRef}].titre`, 'document_changed', 'Recenser et prioriser'],
      ].sort(),
    );
    expect(div.divergences.find((d) => d.key === 'objectif')!.provenance).toBe('Champ « Objectif » du projet PRJ « Refonte intranet »');
    await app.call('documents.applyDivergence', { documentId, versionId: div.versionId, key: 'objectif' });
    expect((await app.call('projects.get', { id: projectId })).project.fields.objectif).toBe('Objectif revu en séance');
  }, 240_000);

  it('saisie qui écrase la fin d’une valeur (repère coupé) : relecture refusée et dite, aucun écart', async () => {
    const { documentId, path } = await generated();
    impress(path, [['l’intranet', 'le portail', 'jusqu-fin']]);
    await app.call('documents.syncExternal', { projectId });
    const div = await app.call('documents.divergences', { documentId });
    expect(div.divergences).toEqual([]);
    expect(div.unavailable).toMatch(/les repères de la valeur « objectif » ont été coupés/);
  }, 240_000);
});

it.skipIf(available)('LibreOffice Impress ou le module Python uno absent : essai ignoré (raison écrite)', () => {
  expect(available).toBe(false);
});
