/**
 * Chantier M, mission 3, point 7 (D3-3, A3-M-1 ; pré-câblage P3-2, réserve P31-15) : les écritures d'une
 * synchronisation de tableur passent par la décision d'accès des écritures de service, au nom du compte qui confirme
 * ou de celui qui a configuré la politique. Deux séries : décision **simulée** (port `writes` du module `access`, cas
 * fins par ligne) et décision **réelle** du module `access` (point 4 de K, intégré). Un refus est présenté à l'analyse,
 * sur sa ligne ; les lignes permises s'appliquent ; un refus imprévu à l'application garde le code FORBIDDEN.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { BackendApp } from '../../src/backend/app/backend-app';
import { BACKEND_MODULES } from '../../src/backend/modules/registry';
import type { BackendModule, ModuleContext, ServiceWriteInput } from '../../src/backend/modules/types';
import type { AccessPermission } from '../../src/core/contracts/api/access';
import type { SpreadsheetConfig } from '../../src/core/contracts/api/connectors';
import { CSV_BOM, csvLines } from '../../src/core/domain/csv';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
let app: BackendApp;
let projectId: string;
let file: string;
const contexts = new Map<string, ModuleContext>();

const CONFIG: SpreadsheetConfig = {
  typeKey: 'action',
  idColumn: 'Référence',
  fields: [
    { target: 'title', column: 'Titre', master: 'file' },
    { target: 'field:responsable', column: 'Responsable', master: 'file' },
  ],
};

function withContexts(): BackendModule[] {
  return BACKEND_MODULES.map((m) =>
    m.createHandlers
      ? {
          ...m,
          createHandlers: (ctx: ModuleContext) => {
            contexts.set(m.id, ctx);
            return m.createHandlers!(ctx);
          },
        }
      : m,
  );
}

const writeSheet = (rows: string[][]) => writeFileSync(file, CSV_BOM + csvLines([['Référence', 'Titre', 'Responsable'], ...rows]));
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
    defaultUserName: 'Camille',
    modules: withContexts(),
    // Hors objet : la sélection de compte reste libre (le défaut produit est `by-team`, D-50).
    codeRequirement: 'off',
  });
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
  projectId = (await app.call('projects.create', { name: 'P', methodKey: 'builtin.simple' })).id;
  mkdirSync(join(env.root, 'echange'), { recursive: true });
  file = join(env.root, 'echange', 'suivi.csv');
});
afterEach(() => {
  app.dispose();
  env.cleanup();
});

describe('écritures des connecteurs sous la décision d’accès (D3-3)', () => {
  it('refus par objet présenté à l’analyse ; lignes permises appliquées ; compte de l’opération transmis', async () => {
    writeSheet([
      ['', 'Action permise', 'Alice'],
      ['', 'Action interdite', 'Bob'],
      ['', 'Autre action permise', 'Chloé'],
    ]);
    const c = await app.call('connectors.create', { projectId, kind: 'spreadsheet', label: 'Suivi', filePath: file, spreadsheet: CONFIG });
    const seen: ServiceWriteInput[] = [];
    setAuthorizer((input) => {
      seen.push(input);
      return input.target.subject?.title?.includes('interdite') ? { allowed: false, message: 'Création refusée pour ce compte.' } : { allowed: true };
    });
    const a = await app.call('connectors.analyse', { id: c.id });
    const refused = a.rows.find((r) => r.title === 'Action interdite')!;
    expect(refused.status).toBe('error');
    expect(refused.errors.join(' ')).toMatch(/Écriture refusée pour le compte « Camille » : .*Création refusée pour ce compte/);
    expect(a.counts).toMatchObject({ toProject: 2, errors: 1 });
    // L'analyse n'a rien écrit (simulation annulée).
    expect(await app.call('items.list', { projectId })).toEqual([]);
    const sync = await app.call('connectors.apply', { id: c.id, fingerprint: a.fingerprint });
    expect(sync.counts).toMatchObject({ toProject: 2, errors: 1 });
    expect((await app.call('items.list', { projectId })).map((i) => i.title).sort()).toEqual(['Action permise', 'Autre action permise']);
    const actor = (await app.call('profile.get')).id;
    expect(seen.length).toBeGreaterThan(0);
    expect(seen.every((x) => x.operation.kind === 'connector' && x.operation.accountId === actor && x.operation.accountName === 'Camille')).toBe(true);
  });

  it('refus imprévu à l’application (décision changée après l’analyse de l’application) : code FORBIDDEN gardé, rien appliqué', async () => {
    writeSheet([
      ['', 'Première', 'Alice'],
      ['', 'Seconde', 'Bob'],
    ]);
    const c = await app.call('connectors.create', { projectId, kind: 'spreadsheet', label: 'Suivi', filePath: file, spreadsheet: CONFIG });
    const a = await app.call('connectors.analyse', { id: c.id });
    // Permis pendant les simulations, refusé à l'écriture réelle (3e décision pour « Seconde » : analyse, analyse refaite
    // par l'application, écriture).
    let n = 0;
    setAuthorizer((input) => (input.target.subject?.title === 'Seconde' && ++n >= 3 ? { allowed: false, message: 'Refus tardif.' } : { allowed: true }));
    await expect(app.call('connectors.analyse', { id: c.id })).resolves.toMatchObject({ fingerprint: a.fingerprint });
    await expect(app.call('connectors.apply', { id: c.id, fingerprint: a.fingerprint })).rejects.toMatchObject({ code: 'FORBIDDEN', message: expect.stringMatching(/Ligne 3 : .*Refus tardif.*Rien n’a été modifié/) });
    expect(await app.call('items.list', { projectId })).toEqual([]);
    expect((await app.call('connectors.syncs', { connectionId: c.id }))[0]).toMatchObject({ outcome: 'failed' });
  });

  it('application par politique : écritures au nom du compte qui a configuré la politique, pas du compte actif', async () => {
    writeSheet([['', 'Initiale', 'Alice']]);
    const c = await app.call('connectors.create', { projectId, kind: 'spreadsheet', label: 'Suivi', filePath: file, spreadsheet: CONFIG });
    // Première synchronisation : toujours confirmée.
    const first = await app.call('connectors.analyse', { id: c.id });
    await app.call('connectors.apply', { id: c.id, fingerprint: first.fingerprint });
    const owner = (await app.call('access.enableTeam', { confirm: true })).currentAccount!;
    const conn = await app.call('connectors.get', { id: c.id });
    await app.call('connectors.setPolicy', { id: c.id, rev: conn.rev, policy: { mode: 'policy', toProject: true, toFile: true, createItems: true } });
    const other = await app.call('access.createAccount', { name: 'Rémi' });
    const role = await app.call('access.createRole', {
      name: 'Tout',
      permissions: [
        { grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'workspace' } },
        { grant: { kind: 'nature', nature: 'write' }, scope: { kind: 'workspace' } },
        { grant: { kind: 'nature', nature: 'admin' }, scope: { kind: 'workspace' } },
      ],
    });
    await app.call('access.assign', { accountId: other.id, roleId: role.id, scope: { kind: 'workspace' } });
    await app.call('access.selectAccount', { accountId: other.id });
    const seen: ServiceWriteInput[] = [];
    setAuthorizer((input) => (seen.push(input), { allowed: true }));
    const current = await app.call('items.list', { projectId });
    writeSheet([
      [current[0]!.ref, 'Initiale', 'Alice'],
      ['', 'Ajoutée par le fichier', 'Bob'],
    ]);
    const run = await app.call('connectors.run', { id: c.id });
    expect(run.reasons).toEqual([]);
    expect(run.applied).toBe(true);
    expect(seen.length).toBeGreaterThan(0);
    expect(seen.every((x) => x.operation.kind === 'connector' && x.operation.accountId === owner.id && x.operation.accountName === owner.name)).toBe(true);
    expect((await app.call('items.list', { projectId })).map((i) => i.title)).toContain('Ajoutée par le fichier');
  });

  it('politique enregistrée sans le compte qui l’a configurée (avant la mission 3) : rien appliqué, reconfirmation demandée', async () => {
    writeSheet([['', 'Initiale', 'Alice']]);
    const c = await app.call('connectors.create', { projectId, kind: 'spreadsheet', label: 'Suivi', filePath: file, spreadsheet: CONFIG });
    const first = await app.call('connectors.analyse', { id: c.id });
    await app.call('connectors.apply', { id: c.id, fingerprint: first.fingerprint });
    const conn = await app.call('connectors.get', { id: c.id });
    await app.call('connectors.setPolicy', { id: c.id, rev: conn.rev, policy: { mode: 'policy', toProject: true, toFile: true, createItems: true } });
    const session = (app as unknown as { requireSession(): { db: { get<T>(sql: string, ...p: unknown[]): T | undefined; run(sql: string, ...p: unknown[]): unknown } } }).requireSession();
    const stored = JSON.parse(session.db.get<{ policy: string }>('SELECT policy FROM connector_connections WHERE id = ?', c.id)!.policy) as Record<string, unknown>;
    delete stored.configuredById;
    session.db.run('UPDATE connector_connections SET policy = ? WHERE id = ?', JSON.stringify(stored), c.id);
    const items = await app.call('items.list', { projectId });
    writeSheet([
      [items[0]!.ref, 'Initiale', 'Alice'],
      ['', 'Nouvelle', 'Bob'],
    ]);
    const run = await app.call('connectors.run', { id: c.id });
    expect(run).toMatchObject({ applied: false, reasons: [expect.stringMatching(/reconfirmez-la/)] });
    expect((await app.call('items.list', { projectId })).map((i) => i.title)).toEqual(['Initiale']);
  });
});

describe('décision réelle du module access (K, point 4) : écritures d’une synchronisation', () => {
  it('compte autorisé à appliquer sans droit d’écrire les objets : refus par ligne à l’analyse, rien écrit ; compte en écriture : appliqué', async () => {
    writeSheet([
      ['', 'Première', 'Alice'],
      ['', 'Seconde', 'Bob'],
    ]);
    const c = await app.call('connectors.create', { projectId, kind: 'spreadsheet', label: 'Suivi', filePath: file, spreadsheet: CONFIG });
    const owner = (await app.call('access.enableTeam', { confirm: true })).currentAccount!;
    const WS = { kind: 'workspace' } as const;
    const make = async (name: string, permissions: AccessPermission[]) => {
      await app.call('access.selectAccount', { accountId: owner.id });
      const acc = await app.call('access.createAccount', { name });
      const role = await app.call('access.createRole', { name: `Rôle ${name}`, permissions });
      await app.call('access.assign', { accountId: acc.id, roleId: role.id, scope: WS });
      return acc;
    };
    const read: AccessPermission = { grant: { kind: 'nature', nature: 'read' }, scope: WS };
    const cap = await make('Cap', [read, { grant: { kind: 'capability', method: 'connectors.apply' }, scope: WS }]);
    const lou = await make('Lou', [read, { grant: { kind: 'nature', nature: 'write' }, scope: WS }]);

    await app.call('access.selectAccount', { accountId: cap.id });
    const a = await app.call('connectors.analyse', { id: c.id });
    expect(a.rows.every((r) => r.status === 'error')).toBe(true);
    expect(a.rows[0]!.errors.join(' ')).toMatch(/Écriture refusée pour le compte « Cap » : .*Écriture refusée/);
    expect(a.counts).toMatchObject({ toProject: 0, errors: 2 });
    await app.call('connectors.apply', { id: c.id, fingerprint: a.fingerprint });
    await app.call('access.selectAccount', { accountId: owner.id });
    expect(await app.call('items.list', { projectId })).toEqual([]);

    await app.call('access.selectAccount', { accountId: lou.id });
    const b = await app.call('connectors.analyse', { id: c.id });
    expect(b.counts).toMatchObject({ toProject: 2, errors: 0 });
    await app.call('connectors.apply', { id: c.id, fingerprint: b.fingerprint });
    expect((await app.call('items.list', { projectId })).map((i) => i.title).sort()).toEqual(['Première', 'Seconde']);
  });

  it('LM3-5 : permission retirée entre l’analyse et l’application : refus (analyse refaite, empreinte changée), rien écrit ; politique appliquée au nom de son auteur', async () => {
    writeSheet([['', 'Initiale', 'Alice']]);
    const c = await app.call('connectors.create', { projectId, kind: 'spreadsheet', label: 'Suivi', filePath: file, spreadsheet: CONFIG });
    const first = await app.call('connectors.analyse', { id: c.id });
    await app.call('connectors.apply', { id: c.id, fingerprint: first.fingerprint });
    const owner = (await app.call('access.enableTeam', { confirm: true })).currentAccount!;
    const WS = { kind: 'workspace' } as const;
    const read: AccessPermission = { grant: { kind: 'nature', nature: 'read' }, scope: WS };
    const applyCap: AccessPermission = { grant: { kind: 'capability', method: 'connectors.apply' }, scope: WS };
    const lou = await app.call('access.createAccount', { name: 'Lou' });
    const role = await app.call('access.createRole', { name: 'Écriture', permissions: [read, { grant: { kind: 'nature', nature: 'write' }, scope: WS }] });
    await app.call('access.assign', { accountId: lou.id, roleId: role.id, scope: WS });
    const items = await app.call('items.list', { projectId });
    writeSheet([
      [items[0]!.ref, 'Initiale', 'Alice'],
      ['', 'Ajoutée', 'Bob'],
    ]);
    await app.call('access.selectAccount', { accountId: lou.id });
    const a = await app.call('connectors.analyse', { id: c.id });
    expect(a.counts).toMatchObject({ toProject: 1, errors: 0 });
    // Le propriétaire retire l'écriture des objets (garde le droit d'appliquer) avant l'application.
    await app.call('access.selectAccount', { accountId: owner.id });
    const r = (await app.call('access.roles')).find((x) => x.id === role.id)!;
    await app.call('access.updateRole', { id: role.id, rev: r.rev, permissions: [read, applyCap] });
    await app.call('access.selectAccount', { accountId: lou.id });
    // L'application refait l'analyse sous la décision courante : la ligne est désormais refusée, l'empreinte change.
    await expect(app.call('connectors.apply', { id: c.id, fingerprint: a.fingerprint })).rejects.toMatchObject({ code: 'CONFLICT' });
    const again = await app.call('connectors.analyse', { id: c.id });
    expect(again.rows.find((x) => x.title === 'Ajoutée')!.errors.join(' ')).toMatch(/Écriture refusée pour le compte « Lou »/);
    await app.call('access.selectAccount', { accountId: owner.id });
    expect((await app.call('items.list', { projectId })).map((i) => i.title)).toEqual(['Initiale']);

    // Politique configurée par le propriétaire, exécutée depuis le compte « Run » sans droit d'écrire les objets :
    // les écritures sont faites au nom du propriétaire (compte de la politique), donc permises.
    const conn = await app.call('connectors.get', { id: c.id });
    await app.call('connectors.setPolicy', { id: c.id, rev: conn.rev, policy: { mode: 'policy', toProject: true, toFile: true, createItems: true } });
    const runner = await app.call('access.createAccount', { name: 'Run' });
    const runRole = await app.call('access.createRole', { name: 'Exécution', permissions: [read, { grant: { kind: 'capability', method: 'connectors.run' }, scope: WS }] });
    await app.call('access.assign', { accountId: runner.id, roleId: runRole.id, scope: WS });
    await app.call('access.selectAccount', { accountId: runner.id });
    const run = await app.call('connectors.run', { id: c.id });
    expect(run).toMatchObject({ applied: true, reasons: [] });
    await app.call('access.selectAccount', { accountId: owner.id });
    expect((await app.call('items.list', { projectId })).map((i) => i.title).sort()).toEqual(['Ajoutée', 'Initiale']);
  });
});
