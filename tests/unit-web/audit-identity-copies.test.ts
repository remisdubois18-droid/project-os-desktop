/** UX-004 : chargeur réel de Mon travail, API backend et copies persistées, avec témoin réel dans le même espace. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ApiMethod, ApiParams, ApiResult } from '../../src/core/contracts/api';

// Le runner Vitest exécute le backend réel. Son import reste dynamique pour garder les programmes
// TypeScript Node et DOM séparés ; l'interface de test ne décrit que le pont consommé par ce scénario.
interface BackendApp {
  call<M extends ApiMethod>(method: M, params?: ApiParams<M>): Promise<ApiResult<M>>;
  requireSession(): { db: {
    run(sql: string, ...params: (string | number)[]): unknown;
    get<T>(sql: string): T | undefined;
  } };
}
interface TestEnv { workspacesDir: string; makeApp(): BackendApp; cleanup(): void; }
const backendHelper = '../helpers/backend';
const { testEnv } = await import(backendHelper) as { testEnv(): TestEnv };

let app: BackendApp;
let env: TestEnv;
let realId: string;
let realItemId: string;
let restrictedId: string;
let corruptAfterList = false;
const seen: Array<{ method: string; params: unknown }> = [];
vi.mock('../../src/renderer/api/client', async () => (await import('../helpers/client-pin-mock')).withPinned({
  call: async (method: string, params?: unknown) => {
    seen.push({ method, params });
    const result = await (app.call as (method: string, params?: unknown) => Promise<unknown>)(method, params);
    if (method === 'projects.list' && corruptAfterList) app.requireSession().db.run("UPDATE sync_copy_documents SET document = '{' WHERE kind = 'project' AND id = 'copie-projet'");
    return result;
  },
}));
const { loadMyWork } = await import('../../src/renderer/features/my-work/data');

function copy(kind: 'project' | 'item', id: string, document: unknown) {
  app.requireSession().db.run('INSERT INTO sync_copy_documents (kind, id, seq, document, received_at) VALUES (?, ?, 1, ?, ?)', kind, id, JSON.stringify(document), '2026-10-12T10:00:00Z');
}

beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: `${env.workspacesDir}/ws`, name: 'Espace mixte' });
  const real = await app.call('projects.create', { name: 'Projet réel', methodKey: 'builtin.simple' });
  realId = real.id;
  realItemId = (await app.call('items.create', { projectId: realId, typeKey: 'action', title: 'Action réelle en retard', fields: { echeance: '2020-01-01' } })).id;
  await app.call('access.enableTeam', { confirm: true });
  restrictedId = (await app.call('access.createAccount', { name: 'Lecteur' })).id;
  const role = await app.call('access.createRole', { name: 'Lecture du projet réel', permissions: [{ grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'project', projectId: realId } }] });
  await app.call('access.assign', { accountId: restrictedId, roleId: role.id, scope: { kind: 'project', projectId: realId } });
  copy('project', 'copie-projet', { projectId: 'copie-projet', name: 'Projet en copie', methodPart: { key: 'builtin.simple' } });
  copy('item', 'copie-action', { id: 'copie-action', projectId: 'copie-projet', ref: 'COP-1', typeKey: 'action', title: 'Action copiée en retard', state: 'a_faire', fields: { echeance: '2020-01-01' }, rev: 1, updatedAt: '2026-10-12T10:00:00Z' });
  seen.length = 0;
  corruptAfterList = false;
});
afterEach(() => env?.cleanup());

for (const identity of ['restricted', 'administrator'] as const) {
  it(`Mon travail assemble projet réel et copie, ${identity}, sans appel refusé ni droits supplémentaires`, async () => {
    if (identity === 'restricted') await app.call('access.selectAccount', { accountId: restrictedId });
    const db = app.requireSession().db;
    const before = db.get<{ n: number }>("SELECT count(*) AS n FROM events WHERE action = 'access.denied'")!.n;
    const work = await loadMyWork();
    expect(work.activeCount).toBe(2);
    const copied = work.projects.find((p) => p.project.id === 'copie-projet')!;
    const real = work.projects.find((p) => p.project.id === realId)!;
    expect(copied.failed).toEqual([]);
    expect(copied.skipped.sort()).toEqual(['meetings.list', 'proposals.list']);
    expect(copied.overdue.map((i) => i.id)).toEqual(['copie-action']);
    expect(real.failed).toEqual([]);
    expect(real.overdue.map((i) => i.id)).toEqual([realItemId]);
    expect(seen.some((c) => ['meetings.list', 'proposals.list'].includes(c.method) && (c.params as { projectId?: string })?.projectId === 'copie-projet')).toBe(false);
    expect(db.get<{ n: number }>("SELECT count(*) AS n FROM events WHERE action = 'access.denied'")!.n).toBe(before);
    const rights = await app.call('access.myPermissions', { projectId: 'copie-projet' });
    expect(rights.target).toMatchObject({ projectName: 'Projet en copie' });
    expect(rights.capabilities.find((c) => c.method === 'items.create')?.decision).toBe('denied');
    expect(rights.capabilities.find((c) => c.method === 'items.list')?.decision).toBe('granted');
    await expect(app.call('items.update', { id: 'copie-action', rev: 1, title: 'Écriture interdite' })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    if (identity === 'restricted') {
      // Fuite 2 (D-268, COORD-FUITES-D268, accordé par la coordination) : pour un compte qui ne liste pas tous les projets, un projet
      // inexistant reçoit le même aperçu qu'un projet qu'il ne voit pas, au lieu d'une erreur « introuvable » qui dirait qu'il n'existe pas.
      const ghost = await app.call('access.myPermissions', { projectId: 'jamais-detenu' });
      expect(ghost.target).toMatchObject({ kind: 'project', projectName: '(projet non visible)' });
      expect(ghost.capabilities.find((c) => c.method === 'items.list')?.decision).not.toBe('granted');
    } else await expect(app.call('access.myPermissions', { projectId: 'jamais-detenu' })).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });
}

describe('bornes de l’aperçu', () => {
  it('une erreur de lecture sur une copie après la liste conserve le projet réel et signale la lecture incomplète', async () => {
    await app.call('access.selectAccount', { accountId: restrictedId });
    corruptAfterList = true;
    const work = await loadMyWork();
    expect(work.projects.find((p) => p.project.id === realId)?.overdue.map((i) => i.id)).toEqual([realItemId]);
    expect(work.projects.find((p) => p.project.id === 'copie-projet')?.failed).toEqual(['projects.get', 'items.list', 'meetings.list', 'proposals.list']);
  });

  it('le réel prime sur un document copié du même identifiant ; le compte absent ne gagne rien', async () => {
    copy('project', realId, { projectId: realId, name: 'Faux doublon', methodPart: null });
    const rights = await app.call('access.myPermissions', { projectId: realId });
    expect(rights.target).toMatchObject({ projectName: 'Projet réel' });
    expect(rights.capabilities.find((c) => c.method === 'items.create')?.decision).toBe('granted');
    await app.call('access.leaveAccount');
    const noAccount = await app.call('access.myPermissions', { projectId: 'copie-projet' });
    expect(noAccount.capabilities.find((c) => c.method === 'items.list')?.decision).toBe('denied');
  });
});
