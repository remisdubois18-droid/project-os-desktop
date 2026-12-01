/**
 * Chantier CONN-S2a — garde « compte partiel » des connecteurs : un compte qui ne lit pas tous les objets du type
 * ne crée rien par une synchronisation (tableur local, WebDAV, agenda ICS entrant, source entrante : tous passent par
 * le même point de création) ; les mises à jour d'objets qu'il peut modifier restent permises ; un compte complet est
 * inchangé.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { AccessPermission } from '../../src/core/contracts/api/access';
import type { SpreadsheetConfig } from '../../src/core/contracts/api/connectors';
import { CSV_BOM, csvLines } from '../../src/core/domain/csv';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
afterEach(() => env?.cleanup());

const WS = { kind: 'workspace' } as const;
const cap = (method: string, scope: AccessPermission['scope'] = WS, rule?: AccessPermission['rule']): AccessPermission => ({ grant: { kind: 'capability', method }, scope, ...(rule ? { rule } : {}) });

async function setup(roleFor: (readRule: AccessPermission['rule']) => AccessPermission[]) {
  env = testEnv();
  const app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Équipe' });
  const p = await app.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' });
  const visible = await app.call('items.create', { projectId: p.id, typeKey: 'action', title: 'Visible' });
  await app.call('items.create', { projectId: p.id, typeKey: 'action', title: 'Cachée' });
  mkdirSync(join(env.root, 'echange'), { recursive: true });
  const file = join(env.root, 'echange', 'suivi.csv');
  const write = (rows: string[][]) => writeFileSync(file, CSV_BOM + csvLines([['Référence', 'Titre'], ...rows], ';'));
  write([['A-1', 'Visible'], ['A-2', 'Cachée']]);
  const config: SpreadsheetConfig = { typeKey: 'action', idColumn: 'Référence', fields: [{ target: 'title', column: 'Titre', master: 'file' }] };
  const conn = await app.call('connectors.create', { projectId: p.id, kind: 'spreadsheet', label: 'Suivi', filePath: file, spreadsheet: config });
  const first = await app.call('connectors.analyse', { id: conn.id });
  await app.call('connectors.apply', { id: conn.id, fingerprint: first.fingerprint });
  const owner = (await app.call('access.enableTeam', { confirm: true })).currentAccount!;
  const coline = await app.call('access.createAccount', { name: 'Coline' });
  const role = await app.call('access.createRole', { name: 'Rôle', permissions: roleFor({ op: 'eq', field: 'title', value: 'Visible' }) });
  await app.call('access.assign', { accountId: coline.id, roleId: role.id, scope: WS });
  return { app, p, visible, conn, write, owner, coline };
}

const PARTIAL = (rule: AccessPermission['rule']): AccessPermission[] => [
  { grant: { kind: 'group', group: 'connectors' }, scope: WS },
  cap('items.get', WS, rule),
  cap('items.list'),
  cap('items.create'),
  cap('items.update'),
  cap('items.transition'),
];
const FULL = (): AccessPermission[] => [{ grant: { kind: 'group', group: 'connectors' }, scope: WS }, { grant: { kind: 'nature', nature: 'read' }, scope: WS }, cap('items.create'), cap('items.update'), cap('items.transition')];
const titles = async (t: Awaited<ReturnType<typeof setup>>) => {
  await t.app.call('access.selectAccount', { accountId: t.owner.id });
  return (await t.app.call('items.list', { projectId: t.p.id })).map((i) => i.title).sort();
};

describe('connecteurs : compte partiel', () => {
  it('compte partiel : la création est refusée avec un motif en français, rien n’est créé, la mise à jour permise est appliquée', async () => {
    const t = await setup(PARTIAL);
    t.write([['A-1', 'Visible modifiée'], ['A-2', 'Cachée'], ['', 'Nouvelle']]);
    const hidden = (await t.app.call('items.list', { projectId: t.p.id })).find((i) => i.title === 'Cachée')!;
    await t.app.call('access.selectAccount', { accountId: t.coline.id });
    // EQUIPE-DROITS 1b (D-274) : la liste de Coline ne rend que ce qu'elle lit ; l'élément caché n'y est pas.
    expect((await t.app.call('items.list', { projectId: t.p.id })).map((i) => i.title)).toEqual(['Visible']);
    await expect(t.app.call('items.get', { id: hidden.id })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    const a = await t.app.call('connectors.analyse', { id: t.conn.id });
    const created = a.rows.find((r) => r.line === 4)!;
    expect(created.status).toBe('error');
    expect(created.errors.join(' ')).toContain('ne voit pas tous les objets');
    expect(created.errors.join(' ')).toContain('aucun objet n’est créé');
    expect(JSON.stringify(a)).not.toContain('Cachée');
    expect(a.rows.find((r) => r.line === 2)).toMatchObject({ status: 'update' });
    await t.app.call('connectors.apply', { id: t.conn.id, fingerprint: a.fingerprint });
    expect(await titles(t)).toEqual(['Cachée', 'Visible modifiée']);
  }, 60_000);

  it('compte complet : la création est inchangée', async () => {
    const t = await setup(FULL);
    t.write([['A-1', 'Visible'], ['A-2', 'Cachée'], ['', 'Nouvelle']]);
    await t.app.call('access.selectAccount', { accountId: t.coline.id });
    const a = await t.app.call('connectors.analyse', { id: t.conn.id });
    expect(a.rows.find((r) => r.line === 4)).toMatchObject({ status: 'create', errors: [] });
    await t.app.call('connectors.apply', { id: t.conn.id, fingerprint: a.fingerprint });
    expect(await titles(t)).toEqual(['Cachée', 'Nouvelle', 'Visible']);
  }, 60_000);

  it('politique enregistrée par un compte partiel, lancée par la propriétaire : la création reste refusée (compte de la politique)', async () => {
    const t = await setup(PARTIAL);
    await t.app.call('access.selectAccount', { accountId: t.coline.id });
    const cur = await t.app.call('connectors.get', { id: t.conn.id });
    await t.app.call('connectors.setPolicy', { id: t.conn.id, rev: cur.rev, policy: { mode: 'policy', toProject: true, toFile: true, createItems: true } });
    t.write([['A-1', 'Visible modifiée'], ['A-2', 'Cachée'], ['', 'Nouvelle']]);
    await t.app.call('access.selectAccount', { accountId: t.owner.id });
    const run = await t.app.call('connectors.run', { id: t.conn.id });
    expect(run.applied).toBe(true);
    expect(await titles(t)).toEqual(['Cachée', 'Visible modifiée']);
  }, 60_000);
});
