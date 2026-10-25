/**
 * SCR-A1b (UC-10) : une condition de transition `linked` par genre de lien est évaluée dans le tableur avec les liens du
 * projet (`projectLinks`), comme à la transition (`items.transition`) : la ligne qui ferait passer la réunion à « tenue »
 * est refusée tant qu'une action à faire reste liée, acceptée ensuite.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { CSV_BOM, csvLines } from '../../src/core/domain/csv';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
let app: BackendApp;
const KIND = 'meetings.agenda_item';
beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
});
afterEach(() => env.cleanup());

describe('SCR-A1b : condition « objets liés » dans le tableur', () => {
  it('refuse la ligne tant qu’une action à faire est liée, l’accepte une fois l’action terminée', async () => {
    const draft = await app.call('methods.createDraft', { from: { key: 'builtin.simple', version: '1.2.0' }, key: 'org.lk', name: 'Liens' });
    const def: MethodDefinition = structuredClone(draft.definition);
    def.workflows.find((w) => w.key === 'reunion')!.transitions = [
      { from: ['planifiee'], to: 'tenue', conditions: [{ op: 'linked', typeKey: 'action', via: { link: KIND }, states: ['a_faire'], require: 'none', message: '{n} action(s) à faire restent liées.' }] },
      { from: '*', to: 'annulee' },
    ];
    await app.call('methods.updateDraft', { key: draft.key, version: draft.version, definition: def });
    await app.call('methods.publish', { key: draft.key, version: draft.version });
    const projectId = (await app.call('projects.create', { name: 'P', methodKey: 'org.lk' })).id;
    const m = await app.call('meetings.schedule', { projectId, title: 'Séance', date: '2026-10-10' });
    const a = await app.call('items.create', { projectId, typeKey: 'action', title: 'Liée' });
    await app.call('links.create', { projectId, fromId: m.meeting.id, toId: a.id, kind: KIND });

    const dir = join(env.root, 'echange');
    mkdirSync(dir, { recursive: true });
    const file = join(dir, 'reunions.csv');
    writeFileSync(file, CSV_BOM + csvLines([['Référence', 'Titre', 'État'], [m.meeting.ref, 'Séance', 'Tenue']]));
    const c = await app.call('connectors.create', {
      projectId,
      kind: 'spreadsheet',
      label: 'Réunions',
      filePath: file,
      spreadsheet: { typeKey: 'reunion', idColumn: 'Référence', fields: [{ target: 'title', column: 'Titre', master: 'file' }, { target: 'state', column: 'État', master: 'file' }] },
    });
    const blocked = await app.call('connectors.analyse', { id: c.id });
    expect(blocked.rows.flatMap((r) => r.errors).join(' ')).toContain('1 action(s) à faire restent liées.');

    await app.call('items.transition', { id: a.id, rev: a.rev, to: 'terminee' });
    const free = await app.call('connectors.analyse', { id: c.id });
    expect(free.rows.flatMap((r) => r.errors)).toEqual([]);
  });
});
