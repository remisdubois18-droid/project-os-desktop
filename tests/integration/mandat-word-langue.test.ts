/**
 * D-288, tranche word-langue (constat de Doc-F) — API réelle (base temporaire), DOCX fabriqué comme l'écrit Word quand le texte n'est
 * pas dans la langue par défaut du document (`w:lang` sur chaque run et sur la marque de paragraphe) :
 * - `documents.readNative` : titre, intertitre, champ, paragraphes, tableau modifiables ; seul le paragraphe à deux langues est
 *   verrouillé, avec son motif ;
 * - `documents.saveNativeVersion` : V2 dont les paragraphes modifiés gardent leur langue (texte et marque), le paragraphe à deux langues
 *   gardé à l'octet, la V1 intacte ; relue, la V2 est aussi modifiable ;
 * - panne : demande qui réécrit le paragraphe à deux langues refusée (`VALIDATION`), rien n'est écrit ;
 * - panne : version concurrente (base dépassée) refusée, la langue de la version arrivée reste intacte.
 */
import { createHash } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { NativeEditBlock } from '../../src/core/contracts/api/documents';
import { readPart, writeDocx } from '../fixtures/documents/docx-builder';
import { cell, EN, englishBody, mark, MIXED, run, runsOf } from '../fixtures/documents/word-langue';
import { methodePV } from '../fixtures/bao14/methode';
import { testEnv, type TestEnv } from '../helpers/backend';
import { readFileSync } from '../../src/backend/util/fs';

let env: TestEnv;
let app: BackendApp;
let projectId: string;
const KEY = 'test.recette';
const sha = (path: string) => createHash('sha256').update(readFileSync(path)).digest('hex');

beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
  await app.call('methods.importDefinition', { definition: methodePV(KEY) });
  projectId = (await app.call('projects.create', { name: 'Portail agents', code: 'POR', methodKey: KEY })).id;
});
afterEach(() => env.cleanup());

async function importEnglish() {
  mkdirSync(env.root, { recursive: true });
  const path = writeDocx(join(env.root, 'steering-committee.docx'), englishBody());
  const d = await app.call('documents.importFile', { projectId, typeKey: 'document', sourcePath: path, title: 'Steering committee' });
  return { documentId: d.item.id, v1: d.versions[0]! };
}

describe('DOCX dont Word a noté la langue : modifiable dans Project OS, langue gardée (word-langue)', () => {
  it('readNative : tout est modifiable sauf le paragraphe à deux langues, qui dit son motif', async () => {
    const { documentId } = await importEnglish();
    const doc = await app.call('documents.readNative', { documentId });
    expect(doc).toMatchObject({ editable: true, refusal: null });
    expect(doc.blocks.map((b) => (b.kind === 'locked' ? `locked: ${b.reason}` : b.kind))).toEqual(['title', 'heading', 'field', 'text', 'text', 'locked: plusieurs langues dans le paragraphe', 'table', 'text']);
    expect(doc.blocks[3]).toMatchObject({ kind: 'text', text: 'The budget is approved.', spans: [{ kind: 'text', text: 'The budget is ' }, { kind: 'strong', text: 'approved' }, { kind: 'text', text: '.' }] });
  });

  it('V2 enregistrée : paragraphes modifiés en anglais, tableau complété ; langue gardée partout, paragraphe à deux langues à l’octet', async () => {
    const { documentId, v1 } = await importEnglish();
    const v1Sha = sha(v1.absolutePath);
    const doc = await app.call('documents.readNative', { documentId });
    const edits: NativeEditBlock[] = doc.blocks.map((_, i) => ({ kind: 'keep', from: i }));
    edits[0] = { kind: 'title', text: 'Steering committee — 3 November', from: 0 };
    edits[2] = { kind: 'field', label: 'Owner', text: 'Marie Martin', from: 2 };
    edits[3] = { kind: 'text', text: 'The budget is **approved** by the board.', marks: true, from: 3 };
    edits[4] = { kind: 'text', text: 'Next meeting in February.', from: 4 };
    edits[6] = { kind: 'table', columns: ['Action', 'Owner'], rows: [{ cells: ['Test plan', 'Marie Martin'], from: 0 }, { cells: ['Go-live', 'Claire'] }], from: 6 };
    const saved = await app.call('documents.saveNativeVersion', { documentId, baseVersion: 1, blocks: edits, note: 'Compte rendu complété' });
    const v2 = saved.versions[1]!;
    const xml = readPart(v2.absolutePath);
    expect(xml).toContain(`<w:p><w:pPr><w:spacing w:after="240"/><w:outlineLvl w:val="0"/><w:rPr>${EN}</w:rPr></w:pPr>${run('Steering committee — 3 November', `<w:b/><w:sz w:val="32"/>${EN}`)}</w:p>`);
    expect(xml).toContain(`<w:p>${mark}${run('Owner : ', `<w:b/>${EN}`)}${run('Marie Martin', EN)}</w:p>`);
    expect(xml).toContain(`<w:p>${mark}${run('The budget is ', EN)}${run('approved', `<w:b/>${EN}`)}${run(' by the board.', EN)}</w:p>`);
    expect(xml).toContain(`<w:p>${mark}${run('Next meeting in February.', EN)}</w:p>`);
    expect(xml).toContain(`<w:tr>${cell('Go-live', EN)}${cell('Claire', EN)}</w:tr>`);
    expect(xml).toContain(MIXED);
    // Aucun run du texte ne perd sa langue : chaque run porte une langue (celle de l'anglais, ou le français du passage gardé).
    const runs = runsOf(xml);
    expect(runs.filter((r) => !r.includes('<w:lang '))).toEqual([]);
    expect(sha(v1.absolutePath)).toBe(v1Sha);
    // Relue, la V2 reste modifiable (rien ne se verrouille à l'enregistrement).
    const again = await app.call('documents.readNative', { documentId });
    expect(again.version).toBe(2);
    expect(again.blocks.map((b) => (b.kind === 'locked' ? 'locked' : b.kind))).toEqual(['title', 'heading', 'field', 'text', 'text', 'locked', 'table', 'text']);
    expect(again.blocks[4]).toMatchObject({ kind: 'text', text: 'Next meeting in February.' });
  });

  it('panne : réécrire le paragraphe à deux langues est refusé, rien n’est écrit', async () => {
    const { documentId, v1 } = await importEnglish();
    const v1Sha = sha(v1.absolutePath);
    const doc = await app.call('documents.readNative', { documentId });
    const edits: NativeEditBlock[] = doc.blocks.map((_, i) => ({ kind: 'keep', from: i }));
    edits[5] = { kind: 'text', text: 'Le comité valide le go-live', from: 5 };
    await expect(app.call('documents.saveNativeVersion', { documentId, baseVersion: 1, blocks: edits })).rejects.toMatchObject({ code: 'VALIDATION' });
    // Supprimer le passage verrouillé est refusé aussi.
    await expect(app.call('documents.saveNativeVersion', { documentId, baseVersion: 1, blocks: edits.filter((_, i) => i !== 5) })).rejects.toMatchObject({ code: 'VALIDATION' });
    expect((await app.call('documents.get', { documentId })).versions).toHaveLength(1);
    expect(sha(v1.absolutePath)).toBe(v1Sha);
  });

  it('panne : version concurrente (base dépassée) refusée ; la version arrivée garde sa langue', async () => {
    const { documentId } = await importEnglish();
    const doc = await app.call('documents.readNative', { documentId });
    const keep: NativeEditBlock[] = doc.blocks.map((_, i) => ({ kind: 'keep', from: i }));
    const theirs = [...keep];
    theirs[4] = { kind: 'text', text: 'Next meeting in March.', from: 4 };
    const v2 = (await app.call('documents.saveNativeVersion', { documentId, baseVersion: 1, blocks: theirs })).versions[1]!;
    const v2Sha = sha(v2.absolutePath);
    const mine = [...keep];
    mine[4] = { kind: 'text', text: 'Next meeting in April.', from: 4 };
    await expect(app.call('documents.saveNativeVersion', { documentId, baseVersion: 1, blocks: mine })).rejects.toMatchObject({ code: 'CONFLICT' });
    expect((await app.call('documents.get', { documentId })).versions).toHaveLength(2);
    expect(sha(v2.absolutePath)).toBe(v2Sha);
    expect(readPart(v2.absolutePath)).toContain(`<w:p>${mark}${run('Next meeting in March.', EN)}</w:p>`);
  });
});
