/**
 * stu-T7-b — Contrôle des éléments de départ par le noyau, jamais au rejeu : un poste plus ancien (sans ce contrôle, simulé
 * ici en le désactivant le temps de la publication sur A) publie une méthode dont un élément de départ nomme une personne ; le
 * point, qui a le contrôle, applique quand même la publication rejouée (pas de divergence), et B la reçoit.
 */
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { openPointWorkspace, PointAuthority } from '../../src/backend/sync-server/authority';
import { createSyncServer } from '../../src/backend/sync-server/server';
import { STARTER_MODULE_ID } from '../../src/core/contracts/method';
import { testEnv, type TestEnv } from '../helpers/backend';

/** Interrupteur du contrôle : coupé seulement pendant la publication sur A (poste « plus ancien »). */
const control = vi.hoisted(() => ({ off: false }));
vi.mock('../../src/core/studio/starter-items', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../src/core/studio/starter-items')>();
  return { ...actual, starterPublicationIssues: (def: Parameters<typeof actual.starterPublicationIssues>[0]) => (control.off ? [] : actual.starterPublicationIssues(def)) };
});

let env: TestEnv;
let server: Server | null = null;
let authority: PointAuthority | null = null;
afterEach(async () => {
  if (server) {
    server.closeAllConnections?.();
    await new Promise<void>((r) => server!.close(() => r()));
  }
  server = null;
  authority?.close();
  authority = null;
  env?.cleanup();
});

const BOOT = 'jeton-d-amorcage-du-point-0123456789-abcdef';

describe('stu-T7-b : pas de contrôle des éléments de départ au rejeu', () => {
  it('publication d’un poste plus ancien rejouée : appliquée au point, reçue par B', async () => {
    env = testEnv();
    const app = (name: string) => env.makeApp({ settingsDir: join(env.root, `reglages-${name}`), defaultWorkspacesDir: join(env.root, 'espaces'), defaultUserName: name });
    const a = app('Camille');
    await a.call('workspace.create', { directory: join(env.root, 'espaces', 'A'), name: 'Équipe' });
    const camille = (await a.call('access.enableTeam', { confirm: true, accountName: 'Camille' })).currentAccount!;
    const lou = await a.call('access.createAccount', { name: 'Lou' });
    const rw = await a.call('access.createRole', {
      name: 'Lecture et écriture',
      permissions: [
        { grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'workspace' } },
        { grant: { kind: 'nature', nature: 'write' }, scope: { kind: 'workspace' } },
      ],
    });
    await a.call('access.assign', { accountId: lou.id, roleId: rw.id, scope: { kind: 'workspace' } });
    const archive = join(env.root, 'etat-initial.zip');
    await a.call('backup.create', { destination: archive });
    const p = app('Point');
    await openPointWorkspace(p, join(env.root, 'point'), archive);
    authority = new PointAuthority(p, join(env.root, 'point'));
    server = createSyncServer({ token: BOOT, host: '127.0.0.1', authority });
    await new Promise<void>((r) => server!.listen(0, '127.0.0.1', () => r()));
    const url = `http://127.0.0.1:${(server!.address() as AddressInfo).port}`;
    await a.call('sync.configure', { url, profile: 'poste' });
    await a.call('sync.setToken', { token: (await a.call('sync.issueAccountToken', { accountId: camille.id, bootstrapToken: BOOT })).token });
    await a.call('sync.register');
    const b = app('B');
    await b.call('sync.join', { url, profile: 'poste', token: (await a.call('sync.issueAccountToken', { accountId: lou.id, bootstrapToken: BOOT })).token, directory: join(env.root, 'espaces', 'B') });
    await b.call('access.selectAccount', { accountId: lou.id });

    const draft = await a.call('methods.createDraft', { from: { key: 'builtin.phases', version: '1.0.0' }, key: 'user.ancienne', name: 'Ancienne' });
    const bad = { items: [{ key: 'action', typeKey: 'action', title: 'Recenser', fields: { responsable: 'Jean Dupont' } }] };
    const definition = { ...draft.definition, modules: { ...(draft.definition.modules ?? {}), [STARTER_MODULE_ID]: bad } };
    await a.call('methods.updateDraft', { key: draft.key, version: draft.version, definition });
    // Témoin : avec le contrôle, la publication locale est refusée.
    await expect(a.call('methods.publish', { key: draft.key, version: draft.version })).rejects.toMatchObject({ code: 'VALIDATION' });
    control.off = true;
    try {
      await a.call('methods.publish', { key: draft.key, version: draft.version });
    } finally {
      control.off = false;
    }
    expect(await a.call('sync.syncNow')).toMatchObject({ ok: true, refused: 0 });
    expect(p.requireSession().db.get<{ status: string }>(`SELECT status FROM method_versions WHERE method_key = 'user.ancienne'`)?.status).toBe('published');
    await b.call('sync.syncNow');
    expect((await b.call('methods.get', { key: 'user.ancienne', version: draft.version })).status).toBe('published');
  });
});
