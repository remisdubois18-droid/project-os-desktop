/**
 * Mandat D-288, tranche x-c-connecteurs (CH-388), S35-c : un refus de la décision d'accès au moment d'écrire (code
 * `FORBIDDEN`, texte quelconque) est inscrit à l'historique comme un refus de droits, durable. La cause est classée à
 * l'échec, avec le code d'origine, et rangée dans la trace (elle ne se relit pas seulement dans le texte).
 * Montage repris de `connectors-access.test.ts` (décision d'accès remplacée par un témoin).
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { BackendApp } from '../../src/backend/app/backend-app';
import { BACKEND_MODULES } from '../../src/backend/modules/registry';
import type { BackendModule, ModuleContext } from '../../src/backend/modules/types';
import { CSV_BOM, csvLines } from '../../src/core/domain/csv';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
let app: BackendApp;
let projectId: string;
let file: string;
const contexts = new Map<string, ModuleContext>();

const withContexts = (): BackendModule[] =>
  BACKEND_MODULES.map((m) => (m.createHandlers ? { ...m, createHandlers: (ctx: ModuleContext) => (contexts.set(m.id, ctx), m.createHandlers!(ctx)) } : m));
const setAuthorizer = (fn: Parameters<ModuleContext['writes']['setAuthorizer']>[0]) => contexts.get('access')!.writes.setAuthorizer(fn);

beforeEach(async () => {
  env = testEnv();
  contexts.clear();
  app = new BackendApp({
    settingsDir: join(env.root, 'settings'),
    appName: 'Project OS',
    appVersion: '0.0.0-test',
    platform: process.platform,
    desktop: false,
    defaultWorkspacesDir: env.workspacesDir,
    defaultUserName: 'Claire',
    modules: withContexts(),
    codeRequirement: 'off',
  });
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
  projectId = (await app.call('projects.create', { name: 'Déménagement des services', methodKey: 'builtin.simple' })).id;
  mkdirSync(join(env.root, 'echange'), { recursive: true });
  file = join(env.root, 'echange', 'suivi.csv');
  writeFileSync(file, CSV_BOM + csvLines([['Référence', 'Titre'], ['', 'Commander les badges'], ['', 'Réserver le monte-charge']]));
});
afterEach(() => {
  app.dispose();
  env.cleanup();
});

it('refus d’écriture imprévu (texte quelconque, code FORBIDDEN) : cause « droits », durable, dans l’historique et le résumé', async () => {
  const c = await app.call('connectors.create', { projectId, kind: 'spreadsheet', label: 'Suivi du prestataire', filePath: file, spreadsheet: { typeKey: 'action', idColumn: 'Référence', fields: [{ target: 'title', column: 'Titre', master: 'file' }] } });
  const a = await app.call('connectors.analyse', { id: c.id });
  // Permis pendant les simulations, refusé à l'écriture réelle (3e décision : analyse, analyse refaite par l'application, écriture).
  let n = 0;
  setAuthorizer((input) => (input.target.subject?.title === 'Réserver le monte-charge' && ++n >= 3 ? { allowed: false, message: 'Écriture non accordée.' } : { allowed: true }));
  await app.call('connectors.analyse', { id: c.id });
  await expect(app.call('connectors.apply', { id: c.id, fingerprint: a.fingerprint })).rejects.toMatchObject({ code: 'FORBIDDEN' });
  const [failed] = await app.call('connectors.syncs', { connectionId: c.id });
  expect(failed).toMatchObject({ outcome: 'failed', cause: { kind: 'rights', transient: false } });
  expect(failed!.error).toMatch(/Écriture non accordée/);
  expect((await app.call('connectors.get', { id: c.id })).lastSync?.cause).toEqual({ kind: 'rights', transient: false });
});
