/**
 * Audit du 21/12/2026, V-07 (suite de FDP-05) : une conversion en cours quand l'espace se ferme, se verrouille ou laisse la
 * place à un autre n'écrit plus rien en clair. API réelle, convertisseur simulé qui attend un signal avant de rendre son
 * résultat ; tout le dossier temporaire de l'essai est relu à la fin.
 */
import { copyFileSync, cpSync, existsSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { CONVERTER_ENV, resetConverterCache } from '../../src/backend/modules/documents/converter';
import { PreviewStore } from '../../src/backend/modules/documents/conversions';
import { NOTE_METHOD_KEY, noteMethod } from '../fixtures/documents/method';
import { p as para, writeDocx } from '../fixtures/documents/docx-builder';
import { CORPUS_DIR } from '../fixtures/formats/corpus';
import { writeFakeConverter } from '../fixtures/formats/fake-converter';
import { redirectTmp } from '../fixtures/formats/private-tmp';
import { testEnv, type TestEnv } from '../helpers/backend';

const VARS = [CONVERTER_ENV, 'FAKE_CONVERTER_MODE', 'FAKE_CONVERTER_LOG', 'FAKE_CONVERTER_GATE'] as const;
const saved = Object.fromEntries(VARS.map((k) => [k, process.env[k]]));
let env: TestEnv;
let app: BackendApp;
let temp: string;
let gate: string;
let log: string;
let projectId: string;
let restoreTmp: () => void = () => {};

beforeEach(async () => {
  env = testEnv();
  temp = mkdtempSync(join(env.root, 'tmp-'));
  gate = join(env.root, 'signal');
  log = join(env.root, 'convertisseur.log');
  process.env[CONVERTER_ENV] = writeFakeConverter(mkdtempSync(join(env.root, 'conv-')));
  process.env['FAKE_CONVERTER_LOG'] = log;
  process.env['FAKE_CONVERTER_GATE'] = gate;
  delete process.env['FAKE_CONVERTER_MODE'];
  restoreTmp = redirectTmp(temp);
  resetConverterCache();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
  await app.call('methods.importDefinition', { definition: noteMethod() });
  projectId = (await app.call('projects.create', { name: 'Refonte intranet', code: 'PRJ', methodKey: NOTE_METHOD_KEY })).id;
  // Conversion témoin faite et mémorisée ; les suivantes attendent le signal.
  await app.call('documents.converterStatus', {});
});

afterEach(() => {
  for (const k of VARS) {
    if (saved[k] === undefined) delete process.env[k];
    else process.env[k] = saved[k];
  }
  restoreTmp();
  resetConverterCache();
  env.cleanup();
});

const launches = () => (existsSync(log) ? readFileSync(log, 'utf8').trim().split('\n').length : 0);

/** Lance `job`, attend que le convertisseur travaille, fait `during`, puis laisse la conversion finir ; rend l'issue de `job`. */
async function interrupted<T>(job: () => Promise<T>, during: () => Promise<unknown>): Promise<{ ok: T } | { error: unknown }> {
  process.env['FAKE_CONVERTER_MODE'] = 'wait';
  const before = launches();
  const outcome = job().then((ok) => ({ ok }), (error: unknown) => ({ error }));
  await expect.poll(launches, { timeout: 15_000 }).toBe(before + 1);
  await during();
  writeFileSync(gate, '');
  return outcome;
}

const importNote = async () => (await app.call('documents.importFile', { projectId, typeKey: 'note', sourcePath: join(CORPUS_DIR, 'texte/note.docx'), title: 'Note' })).item.id;
const CLOSED = { error: { code: 'CONFLICT', message: expect.stringContaining('n’est plus ouvert') } };

describe('V-07 : rien en clair après la fermeture de l’espace', () => {
  it('aperçu fidèle, espace fermé pendant la conversion : refus dit, dossier temporaire vide', async () => {
    const documentId = await importNote();
    // Un premier aperçu existe déjà : son dossier privé est vidé par la fermeture et n'est pas recréé.
    const first = await app.call('documents.previewPdf', { documentId });
    expect(existsSync(first.path)).toBe(true);
    expect(await interrupted(() => app.call('documents.previewPdf', { documentId }), () => app.call('workspace.close'))).toMatchObject(CLOSED);
    expect(readdirSync(temp)).toEqual([]);
  });

  it('aperçu fidèle, autre espace ouvert pendant la conversion : rien n’est écrit, l’autre espace garde ses aperçus', async () => {
    const documentId = await importNote();
    expect(
      await interrupted(
        () => app.call('documents.previewPdf', { documentId }),
        () => app.call('workspace.create', { directory: join(env.workspacesDir, 'autre'), name: 'Autre' }),
      ),
    ).toMatchObject(CLOSED);
    expect(readdirSync(temp)).toEqual([]);
  });

  it('diapositives d’une réunion, espace fermé pendant la conversion : rien n’est écrit', async () => {
    const { meeting } = await app.call('meetings.schedule', { projectId, title: 'Copil', date: '2026-10-12' });
    const src = join(env.root, 'presentation.pptx');
    copyFileSync(join(CORPUS_DIR, 'presentation/note.pptx'), src);
    const piece = await app.call('meetings.addAttachment', { meetingId: meeting.id, sourcePath: src });
    expect(await interrupted(() => app.call('meetings.slideDeck', { id: piece.id }), () => app.call('workspace.close'))).toMatchObject(CLOSED);
    expect(readdirSync(temp)).toEqual([]);
  });

  it('compte rendu en PDF : jamais rangé dans l’espace qui a remplacé le sien, même copie du premier', async () => {
    const meetingId = (await app.call('meetings.schedule', { projectId, title: 'Revue', date: '2026-11-02' })).meeting.id;
    await app.call('meetings.updateNotes', { meetingId, generalNotes: 'Notes' });
    await app.call('meetings.generateMinutes', { meetingId });
    await app.call('meetings.publishMinutes', { meetingId });
    const t = await app.call('documents.importTemplate', { sourcePath: writeDocx(join(env.root, 'cr.docx'), `${para('{{ref}}')}<w:sectPr/>`, 'CR'), name: 'CR' });
    const versionId = t.versions[0]!.id;
    await app.call('documents.setBindings', { versionId, bindings: t.versions[0]!.slots.map((s) => ({ slot: s.slot, kind: 'scalar', source: 'reunion.ref', label: 'Réunion — Référence' })) });
    await app.call('documents.publishTemplateVersion', { versionId });
    // Copie de l'espace (mêmes identifiants), ouverte à la place du premier pendant la conversion.
    const first = join(env.workspacesDir, 'ws');
    const copy = join(env.workspacesDir, 'copie');
    await app.call('workspace.close');
    cpSync(first, copy, { recursive: true });
    await app.call('workspace.open', { directory: first });
    const out = await interrupted(
      () => app.call('meetings.exportMinutes', { meetingId, version: 1, templateId: t.id, format: 'pdf' }),
      () => app.call('workspace.open', { directory: copy }),
    );
    expect(out).toMatchObject(CLOSED);
    expect((await app.call('workspace.current'))!.directory).toBe(copy);
    expect((await app.call('meetings.get', { meetingId })).attachments).toEqual([]);
    expect(readdirSync(temp)).toEqual([]);
  });

  it('un export choisi par la personne va au bout', async () => {
    const documentId = await importNote();
    const targetPath = join(env.root, 'choisi.pdf');
    expect(await interrupted(() => app.call('documents.exportPdf', { documentId, targetPath }), () => app.call('workspace.close'))).toMatchObject({ ok: { path: targetPath } });
    expect(readFileSync(targetPath).subarray(0, 5).toString('latin1')).toBe('%PDF-');
    expect(readdirSync(temp)).toEqual([]);
  });

  it('dossier des aperçus libéré : plus aucune écriture possible', () => {
    const store = new PreviewStore();
    store.write('a.pdf', Buffer.from('%PDF-'));
    store.dispose();
    expect(() => store.write('b.pdf', Buffer.from('%PDF-'))).toThrow(/n’est plus ouvert/);
    expect(store.directory).toBeNull();
    expect(readdirSync(temp)).toEqual([]);
  });
});
