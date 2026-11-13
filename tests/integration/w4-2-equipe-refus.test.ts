/**
 * W4-2 (D-222, revue g47) : refus d’inscription du poste d’origine (`assertConcordance`).
 *  - equipe-1 : le geste dépend d’où est le point (sur ce poste : « Point sur ce poste » ; ailleurs : la personne qui
 *    l’héberge), le geste général « rejoindre depuis l’état du point » reste dit ;
 *  - equipe-3 : branche « dernier événement du point introuvable ici » en mots, avec le même geste ;
 *  - equipe-4 : les écritures faites après l’état du point sont nommées dans `details.writes`.
 * Point sur ce poste : `hosting.createLocal` réel (point du chantier K en processus séparé) ; point ailleurs : point
 * du chantier K lancé dans le processus d’essai (profil « serveur-local »).
 */
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { MemorySecretStore } from '../../src/backend/app/secrets';
import { stopAllLocalPoints } from '../../src/backend/modules/hosting';
import { createSyncServer } from '../../src/backend/sync-server/server';
import { openPointWorkspace, PointAuthority } from '../../src/backend/sync-server/authority';
import { testEnv, type TestEnv } from '../helpers/backend';

const BOOT = 'jeton-d-amorcage-du-point-0123456789-abcdef';
let build: string;
let env: TestEnv | null = null;
const servers: Server[] = [];

beforeAll(() => {
  build = mkdtempSync(join(tmpdir(), 'pos-point-build-'));
  execFileSync(process.execPath, ['scripts/build-point.mjs', join(build, 'point')], { stdio: 'pipe' });
  process.env.POS_POINT_ENTRY = join(build, 'point', 'point.js');
}, 120_000);
afterAll(() => {
  delete process.env.POS_POINT_ENTRY;
  rmSync(build, { recursive: true, force: true });
});
afterEach(async () => {
  for (const s of servers.splice(0)) {
    s.closeAllConnections?.();
    await new Promise<void>((r) => s.close(() => r()));
  }
  await stopAllLocalPoints();
  env?.cleanup();
  env = null;
});

type Refus = { code: string; message: string; details?: { differingTables?: string[]; writesAfterPointState?: number; writes?: string[] } };

async function team(): Promise<{ a: BackendApp; root: string; alphaId: string; camilleId: string }> {
  env = testEnv();
  const root = env.root;
  const a = env.makeApp({ secrets: new MemorySecretStore(), settingsDir: join(root, 'reglages-A'), defaultWorkspacesDir: join(root, 'espaces'), defaultUserName: 'Camille' });
  await a.call('workspace.create', { directory: join(root, 'espaces', 'A'), name: 'Équipe' });
  const alphaId = (await a.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' })).id;
  const camilleId = (await a.call('access.enableTeam', { confirm: true })).currentAccount!.id;
  return { a, root, alphaId, camilleId };
}

/** Point lancé dans ce processus, à partir d’une archive de A : un point « ailleurs » (profil serveur-local). */
async function pointAilleurs(a: BackendApp, root: string, camilleId: string, profile: 'serveur-local' | 'cloud' = 'serveur-local'): Promise<{ authority: PointAuthority }> {
  const archive = join(root, 'etat-initial.zip');
  await a.call('backup.create', { destination: archive });
  const p = env!.makeApp({ secrets: new MemorySecretStore(), settingsDir: join(root, 'reglages-P'), defaultWorkspacesDir: join(root, 'espaces'), defaultUserName: 'Point' });
  await openPointWorkspace(p, join(root, 'point'), archive);
  const authority = new PointAuthority(p, join(root, 'point'));
  const server = createSyncServer({ token: BOOT, host: '127.0.0.1', authority });
  servers.push(server);
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', () => r()));
  const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  await a.call('sync.configure', { url, profile });
  await a.call('sync.setToken', { token: (await a.call('sync.issueAccountToken', { accountId: camilleId, bootstrapToken: BOOT })).token });
  return { authority };
}

async function refus(a: BackendApp): Promise<Refus> {
  return (await a.call('sync.register').then(
    () => ({ code: 'AUCUN', message: '' }),
    (e: unknown) => e as Refus,
  )) as Refus;
}

/** Aucun nom de table, de méthode ni de clé technique à l’écran. */
const JARGON = /items|access_|[a-z]+_[a-z]+|\w+\.\w+_\w+|differingTables/;

describe('refus d’inscription : le geste dit où est le point (equipe-1)', () => {
  it('point d’un autre poste (serveur-local) : ni « Oublier ce point » ni « Point sur ce poste » ; la personne qui héberge refait l’état initial ; le geste général reste', async () => {
    const t = await team();
    await pointAilleurs(t.a, t.root, t.camilleId, 'serveur-local');
    await t.a.call('items.create', { projectId: t.alphaId, typeKey: 'action', title: 'Après l’archive' });
    const r = await refus(t.a);
    expect(r.code).toBe('VALIDATION');
    expect(r.message).toMatch(/1 écriture faite sur ce poste après l’état initial du point n’est pas au point/);
    expect(r.message).not.toContain('Oublier ce point');
    expect(r.message).not.toContain('Point sur ce poste');
    expect(r.message).toContain('personne qui héberge le point');
    expect(r.message).toContain('rejoignez l’espace depuis l’état du point');
    expect(r.message).not.toMatch(JARGON);
  }, 120_000);

  it('point sur ce poste : le geste actuel, complété par l’adresse à enregistrer et les jetons à émettre de nouveau', async () => {
    const t = await team();
    const created = await t.a.call('hosting.createLocal', { directory: join(t.root, 'point-local') });
    await t.a.call('sync.configure', { url: created.status.point!.url, profile: 'poste' });
    await t.a.call('sync.setToken', { token: (await t.a.call('sync.issueAccountToken', { accountId: t.camilleId, bootstrapToken: created.bootstrapToken })).token });
    await t.a.call('items.create', { projectId: t.alphaId, typeKey: 'action', title: 'Après le lancement du point' });
    const r = await refus(t.a);
    expect(r.code).toBe('VALIDATION');
    expect(r.message).toContain('Point sur ce poste');
    expect(r.message).toContain('Oublier ce point');
    expect(r.message).toMatch(/Mise en place de l’équipe/);
    expect(r.message).toMatch(/nouvelle adresse/);
    expect(r.message).toMatch(/jetons des comptes/);
    expect(r.message).toContain('rejoignez l’espace depuis l’état du point');
    expect(r.message).not.toMatch(JARGON);
  }, 120_000);
});

describe('refus d’inscription : écritures nommées dans les détails (equipe-4)', () => {
  it('details.writes liste les écritures faites après l’état du point, lisibles, sans rien changer à l’écran', async () => {
    const t = await team();
    await pointAilleurs(t.a, t.root, t.camilleId);
    await t.a.call('items.create', { projectId: t.alphaId, typeKey: 'action', title: 'Première écriture' });
    await t.a.call('projects.update', { id: t.alphaId, patch: { name: 'Alpha renommé' } }).catch(() => undefined);
    const r = await refus(t.a);
    expect(r.details?.writesAfterPointState).toBeGreaterThanOrEqual(1);
    expect(Array.isArray(r.details?.writes)).toBe(true);
    expect(r.details!.writes!.length).toBe(Math.min(r.details!.writesAfterPointState!, 20));
    // Lisible pour l'assistance : l'action et l'élément touché.
    expect(r.details!.writes!.join(' ')).toMatch(/created/);
    expect(r.details!.writes!.join(' ')).toMatch(/item/);
    expect(r.details?.differingTables).toEqual(expect.arrayContaining([expect.stringMatching(/items/)]));
  }, 120_000);
});

describe('refus d’inscription : dernier événement du point introuvable ici (equipe-3)', () => {
  it('message en mots (aucun nom de table), même geste, tables gardées dans les détails', async () => {
    const t = await team();
    const { authority } = await pointAilleurs(t.a, t.root, t.camilleId);
    await t.a.call('items.create', { projectId: t.alphaId, typeKey: 'action', title: 'Après l’archive' });
    // Décor dit : une copie de ce poste plus ancienne que le point (l'événement du point n'y est pas).
    const lastId = (authority as unknown as { lastContentEventId(): string | null }).lastContentEventId();
    expect(lastId).toBeTruthy();
    const db = t.a.requireSession().db;
    db.exec('DROP TRIGGER events_no_delete');
    db.run('DELETE FROM events WHERE id = ?', lastId);
    const r = await refus(t.a);
    expect(r.code).toBe('VALIDATION');
    expect(r.message).toMatch(/introuvable/);
    expect(r.message).not.toMatch(JARGON);
    expect(r.message).toContain('personne qui héberge le point');
    expect(r.message).toContain('rejoignez l’espace depuis l’état du point');
    expect(r.details?.differingTables).toEqual(expect.arrayContaining([expect.stringMatching(/items/)]));
  }, 120_000);
});
