/**
 * Relecture de la version 2, documents-28 : une page exportée en Word, enregistrée en OpenDocument par LibreOffice (24.2, fichier réel de
 * `fixtures/documents`), puis reprise : son titre, ses cases, sa citation, son encadré, son code et son trait reviennent.
 */
import { join } from 'node:path';
import { afterAll, beforeAll, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
let app: BackendApp;
beforeAll(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
});
afterAll(() => env.cleanup());

it('page écrite par LibreOffice : chaque genre est reconnu, rien n’est perdu', async () => {
  const page = await app.call('documents.readPageFile', { sourcePath: join(__dirname, '../fixtures/documents/page-libreoffice.odt') });
  const t = (text: string, more: object = {}) => ({ kind: 'text', text, spans: [{ kind: 'text', text }], ...more });
  expect(page.title).toBe('Guide des agents');
  expect(page.blocks).toEqual([
    t('Bonjour'),
    { kind: 'heading', text: 'Étapes', level: 1 },
    t('un', { role: 'number' }), t('deux', { role: 'number' }),
    t('puce', { role: 'bullet' }), t('sous', { role: 'bullet', depth: 1 }),
    t('A faire', { role: 'todo' }), t('Fait', { role: 'done', depth: 1 }),
    t('Une citation', { role: 'quote' }), t('Un encadré', { role: 'callout' }), t('npm run x\nligne 2', { role: 'code' }),
    { kind: 'divider' },
    t('trois', { role: 'number' }), t('Fin'),
  ]);
  expect(page.losses).toEqual([]);
});
