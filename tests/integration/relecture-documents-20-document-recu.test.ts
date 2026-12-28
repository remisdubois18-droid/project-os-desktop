/** Relecture de la version 2, documents-20 : un document Word reçu donne le texte entier de ses passages verrouillés ; l'enregistrement les garde sans les renvoyer. */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { packageBytes } from '../../src/backend/modules/documents/package';
import { initialDraft, nativeEdits } from '../../src/core/documents/native-draft';
import { minimalPackageParts, W_NS } from '../../src/core/documents/wordml-build';
import { typesWithTrait } from '../../src/core/domain/method-model';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
let app: BackendApp;
beforeAll(() => {
  env = testEnv();
  app = env.makeApp();
});
afterAll(() => env.cleanup());

it('long paragraphe et tableau fusionné : lus en entier, gardés à l’enregistrement, exportés comme avant', async () => {
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
  const project = await app.call('projects.create', { name: 'Portail', code: 'POR', methodKey: 'builtin.simple' });
  const typeKey = typesWithTrait((await app.call('projects.get', { id: project.id })).method.definition, 'document')[0]!.key;
  const out = join(env.root, 'dehors');
  mkdirSync(out);
  const long = 'phrase '.repeat(230).trim();
  const p = (text: string, props = '') => `<w:p><w:r>${props}<w:t xml:space="preserve">${text}</w:t></w:r></w:p>`;
  const cell = (text: string, props = '') => `<w:tc>${props}${p(text)}</w:tc>`;
  const xml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="${W_NS}"><w:body><w:p><w:r><w:rPr><w:rFonts w:ascii="Arial"/></w:rPr><w:t xml:space="preserve">Grand </w:t></w:r><w:r><w:t>${long}</w:t></w:r></w:p><w:tbl><w:tr>${cell('fusionnée', '<w:tcPr><w:gridSpan w:val="2"/></w:tcPr>')}</w:tr><w:tr>${cell('x')}${cell('y')}</w:tr></w:tbl>${p('Fin')}</w:body></w:document>`;
  const sourcePath = join(out, 'recu.docx');
  writeFileSync(sourcePath, packageBytes(minimalPackageParts(xml).map((x) => ({ name: x.name, data: Buffer.from(x.text, 'utf8') })), ['[Content_Types].xml']));
  const doc = await app.call('documents.importFile', { projectId: project.id, typeKey, sourcePath, title: 'Reçu' });

  const read = await app.call('documents.readNative', { documentId: doc.item.id });
  expect(read.blocks).toMatchObject([{ kind: 'locked', full: `Grand ${long}` }, { kind: 'locked', full: 'fusionnée\t\nx\ty' }, { kind: 'text', text: 'Fin' }]);

  const draft = initialDraft(read);
  draft.push({ key: 'n', from: null, dirty: true, block: { kind: 'text', text: 'Ajout', links: [], spans: [{ kind: 'text', text: 'Ajout' }] } });
  await app.call('documents.saveNativeVersion', { documentId: doc.item.id, baseVersion: 1, blocks: nativeEdits(draft) });
  const next = await app.call('documents.readNative', { documentId: doc.item.id });
  expect(next.version).toBe(2);
  expect(next.blocks.slice(0, 3)).toEqual(read.blocks);

  const target = await app.call('documents.exportNative', { documentId: doc.item.id, format: 'txt', targetPath: join(out, 'recu.txt') });
  const text = readFileSync(target.path, 'utf8');
  expect(text).toContain(long);
  expect(text).toContain('x ; y');
});
