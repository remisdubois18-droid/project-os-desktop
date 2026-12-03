/**
 * BAO-22, relances 2 et 3 : modification concurrente d'une analyse sur deux postes et un point réels, en processus (forme de
 * `checklists-deux-postes`). Scénario de la relecture : B modifie l'analyse localement (rev 2) sans synchroniser ; A la
 * modifie sur la rev 1 et synchronise (acceptée au point) ; B synchronise : sa propre écriture est refusée au point
 * (l'ordre du point fait foi), et la modification de A, reçue, **doit s'appliquer sur B** malgré la révision locale décalée
 * — sinon refus `CONFLICT` au rejeu et postes divergents. Même chose quand B a archivé localement sans être retenu.
 * Preuve : contenu identique sur A, B et le point, aucune opération reçue en échec.
 */
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { MemorySecretStore } from '../../src/backend/app/secrets';
import { BACKEND_MODULES } from '../../src/backend/modules/registry';
import type { BackendModule, ModuleContext } from '../../src/backend/modules/types';
import { openPointWorkspace, PointAuthority } from '../../src/backend/sync-server/authority';
import { createSyncServer } from '../../src/backend/sync-server/server';
import { testEnv, type TestEnv } from '../helpers/backend';

const BOOT = 'jeton-d-amorcage-du-point-0123456789-abcdef';
const WS = { kind: 'workspace' } as const;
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

/** Application réelle dont on garde les contextes de modules (rejeu d'une opération reçue, comme le fait `sync`). */
function app(name: string): { x: BackendApp; contexts: Map<string, ModuleContext> } {
  const contexts = new Map<string, ModuleContext>();
  const modules: BackendModule[] = BACKEND_MODULES.map((m) =>
    m.createHandlers ? { ...m, createHandlers: (ctx: ModuleContext) => (contexts.set(m.id, ctx), m.createHandlers!(ctx)) } : m,
  );
  const x = env.makeApp({
    settingsDir: join(env.root, `reglages-${name}`),
    defaultWorkspacesDir: join(env.root, 'espaces'),
    defaultUserName: name,
    secrets: new MemorySecretStore(),
    modules,
  });
  return { x, contexts };
}

/** Ligne comparée d'un poste à l'autre : contenu, **révision**, auteur de la dernière écriture (relance 3), date et auteur de l'archivage (D-260). */
const ROW = (x: BackendApp, id: string) =>
  x.requireSession().db.get<{ title: string; data: string; archived_at: string | null; archived_by: string | null; rev: number; updated_at: string; updated_by: string }>(
    'SELECT title, data, archived_at, archived_by, rev, updated_at, updated_by FROM analyses WHERE id = ?',
    id,
  );
const failedHere = (x: BackendApp) => x.requireSession().db.all<{ method: string; error: string }>(`SELECT method, error FROM sync_received WHERE outcome = 'failed'`);

async function world() {
  env = testEnv();
  const root = env.root;
  const { x: a } = app('A');
  await a.call('workspace.create', { directory: join(root, 'espaces', 'A'), name: 'Équipe' });
  const camille = (await a.call('access.enableTeam', { confirm: true, accountName: 'Camille' })).currentAccount!;
  const nina = await a.call('access.createAccount', { name: 'Nina' });
  const archive = join(root, 'etat-initial.zip');
  await a.call('backup.create', { destination: archive });
  const { x: p } = app('Point');
  const pointDir = join(root, 'point');
  await openPointWorkspace(p, pointDir, archive);
  authority = new PointAuthority(p, pointDir);
  server = createSyncServer({ token: BOOT, host: '127.0.0.1', authority });
  await new Promise<void>((r) => server!.listen(0, '127.0.0.1', () => r()));
  const url = `http://127.0.0.1:${(server!.address() as AddressInfo).port}`;
  await a.call('sync.configure', { url, profile: 'poste' });
  await a.call('sync.setToken', { token: (await a.call('sync.issueAccountToken', { accountId: camille.id, bootstrapToken: BOOT })).token });
  await a.call('sync.register');
  const token = (await a.call('sync.issueAccountToken', { accountId: nina.id, bootstrapToken: BOOT })).token;
  const n = app('B');
  await n.x.call('sync.join', { url, profile: 'poste', token, directory: join(root, 'espaces', 'B') });
  await n.x.call('access.selectAccount', { accountId: nina.id });
  return { a, p, b: n.x, nina };
}

const SWOT = { strengths: ['Équipe stable'], weaknesses: [], opportunities: [], threats: [] };

async function shared(options: { suppression?: boolean } = {}) {
  const w = await world();
  const project = await w.a.call('projects.create', { name: 'Projet partagé', methodKey: 'builtin.simple' });
  await w.a.call('access.shareProject', { projectId: project.id, accountId: w.nina.id, level: 'write' });
  if (options.suppression !== false) await w.a.call('access.assign', { accountId: w.nina.id, roleId: 'systeme-suppression', scope: { kind: 'project', projectId: project.id } }); // S3a-1b : la Modification ne supprime plus ; l'essai garde son objet
  const analysis = await w.a.call('analysis.create', { projectId: project.id, kind: 'swot', title: 'Analyse partagée', data: SWOT });
  await w.a.call('sync.syncNow');
  await w.b.call('sync.syncNow');
  expect(ROW(w.b, analysis.id)).toEqual(ROW(w.a, analysis.id));
  return { ...w, projectId: project.id, id: analysis.id };
}

const settle = async (w: { a: BackendApp; b: BackendApp }) => {
  for (const x of [w.b, w.a, w.b, w.a]) expect(await x.call('sync.syncNow')).toMatchObject({ ok: true });
};

describe('BAO-22 : analyse modifiée en concurrence sur deux postes et un point', () => {
  it('B modifie localement (rev 2), puis reçoit la modification de A faite sur la rev 1 : appliquée, état final identique partout', async () => {
    const w = await shared();
    // B modifie sans synchroniser : rev 2 sur B seulement.
    const onB = await w.b.call('analysis.update', { projectId: w.projectId, id: w.id, rev: 1, title: 'Titre de B', data: { ...SWOT, weaknesses: ['Faiblesse de B'] } });
    expect(onB.rev).toBe(2);
    // A modifie sur la rev 1 et synchronise le premier : l'ordre du point retient A.
    await w.a.call('analysis.update', { projectId: w.projectId, id: w.id, rev: 1, title: 'Titre de A', data: { ...SWOT, threats: ['Menace de A'] } });
    await w.a.call('sync.syncNow');
    await settle(w);
    const atPoint = ROW(w.p, w.id)!;
    expect(atPoint.title).toBe('Titre de A');
    expect(JSON.parse(atPoint.data)).toEqual({ ...SWOT, threats: ['Menace de A'] });
    expect(failedHere(w.b)).toEqual([]);
    expect(failedHere(w.a)).toEqual([]);
    expect(ROW(w.b, w.id)).toEqual(atPoint);
    expect(ROW(w.a, w.id)).toEqual(atPoint);
    // L'écriture de B, périmée, a été refusée **au point** (l'ordre du point fait foi), pas appliquée par-dessus celle de A.
    expect(w.b.requireSession().db.all(`SELECT method, state FROM sync_ops WHERE method LIKE 'analysis.%'`)).toEqual([{ method: 'analysis.update', state: 'refused' }]);
  }, 240_000);

  it('B archive localement (non retenu), puis reçoit la modification de A faite sur la rev 1 : contenu de A appliqué sur B', async () => {
    const w = await shared();
    await w.b.call('analysis.archive', { projectId: w.projectId, id: w.id, rev: 1 });
    await w.a.call('analysis.update', { projectId: w.projectId, id: w.id, rev: 1, title: 'Titre de A', data: { ...SWOT, threats: ['Menace de A'] } });
    await w.a.call('sync.syncNow');
    await settle(w);
    const atPoint = ROW(w.p, w.id)!;
    expect(atPoint.title).toBe('Titre de A');
    expect(failedHere(w.b)).toEqual([]);
    const onB = ROW(w.b, w.id)!;
    expect({ title: onB.title, data: onB.data }).toEqual({ title: atPoint.title, data: atPoint.data });
    expect(ROW(w.a, w.id)).toEqual(atPoint);
    // Limite constatée (hors module, guide 06) : l'archivage de B, refusé au point, reste « refusé » sur B et l'analyse y reste
    // archivée ; il est présenté sur B comme opération refusée, jamais effacé en silence, et n'est pas renvoyé.
    expect(atPoint.archived_at).toBeNull();
    expect(onB.archived_at).not.toBeNull();
    expect(w.b.requireSession().db.all(`SELECT method, state FROM sync_ops WHERE method LIKE 'analysis.%'`)).toEqual([{ method: 'analysis.archive', state: 'refused' }]);
    // Révision de B réalignée sur celle du point (relance 3) : la restauration faite sur B, la seule voie offerte à la
    // personne (onglet « Analyses », « Archivées »), est acceptée au point ; ensuite les trois lignes concordent.
    expect(onB.rev).toBe(atPoint.rev);
    const restored = await w.b.call('analysis.restore', { projectId: w.projectId, id: w.id, rev: onB.rev });
    expect(restored.archived).toBe(false);
    await settle(w);
    const finalAtPoint = ROW(w.p, w.id)!;
    expect(finalAtPoint.archived_at).toBeNull();
    expect(ROW(w.b, w.id)).toEqual(finalAtPoint);
    expect(ROW(w.a, w.id)).toEqual(finalAtPoint);
    expect(failedHere(w.b)).toEqual([]);
    expect(failedHere(w.a)).toEqual([]);
    expect(w.b.requireSession().db.all(`SELECT method, state FROM sync_ops WHERE method LIKE 'analysis.%' AND state = 'refused'`)).toEqual([{ method: 'analysis.archive', state: 'refused' }]);
    // Archivée de nouveau sur B (geste dit au guide) : acceptée, archivée partout.
    await w.b.call('analysis.archive', { projectId: w.projectId, id: w.id, rev: ROW(w.b, w.id)!.rev });
    await settle(w);
    expect(ROW(w.p, w.id)!.archived_at).not.toBeNull();
    expect(ROW(w.b, w.id)).toEqual(ROW(w.p, w.id));
    expect(ROW(w.a, w.id)).toEqual(ROW(w.p, w.id));
    expect(w.b.requireSession().db.all(`SELECT method FROM sync_ops WHERE method LIKE 'analysis.%' AND state = 'refused'`)).toEqual([{ method: 'analysis.archive' }]);
  }, 240_000);

  it('B modifie de nouveau après le règlement : acceptée au point et appliquée partout, rien de perdu', async () => {
    const w = await shared();
    await w.b.call('analysis.update', { projectId: w.projectId, id: w.id, rev: 1, title: 'Titre de B', data: { ...SWOT, weaknesses: ['Faiblesse de B'] } });
    await w.a.call('analysis.update', { projectId: w.projectId, id: w.id, rev: 1, title: 'Titre de A', data: { ...SWOT, threats: ['Menace de A'] } });
    await w.a.call('sync.syncNow');
    await settle(w);
    // B reprend la version reçue (celle du point) et la modifie de nouveau, avec la révision que son écran lit.
    const seen = await w.b.call('analysis.get', { projectId: w.projectId, id: w.id });
    expect(seen.rev).toBe(ROW(w.p, w.id)!.rev);
    const again = { ...SWOT, threats: ['Menace de A'], opportunities: ['Idée de B après le règlement'] };
    await w.b.call('analysis.update', { projectId: w.projectId, id: w.id, rev: seen.rev, title: 'Titre de B, repris', data: again });
    await settle(w);
    const atPoint = ROW(w.p, w.id)!;
    expect(atPoint.title).toBe('Titre de B, repris');
    expect(JSON.parse(atPoint.data)).toEqual(again);
    expect(ROW(w.b, w.id)).toEqual(atPoint);
    expect(ROW(w.a, w.id)).toEqual(atPoint);
    expect(failedHere(w.b)).toEqual([]);
    expect(failedHere(w.a)).toEqual([]);
    // Seule la première écriture de B, périmée, est refusée ; la seconde est acceptée.
    expect(w.b.requireSession().db.all(`SELECT method, state FROM sync_ops WHERE method LIKE 'analysis.%' AND state = 'refused'`)).toEqual([{ method: 'analysis.update', state: 'refused' }]);
    // A modifie à son tour sur la révision reçue : acceptée, rien n'écrase la reprise de B.
    await w.a.call('analysis.update', { projectId: w.projectId, id: w.id, rev: ROW(w.a, w.id)!.rev, title: 'Titre de B, repris', data: { ...again, strengths: ['Équipe stable', 'Ajout de A'] } });
    await settle(w);
    expect(JSON.parse(ROW(w.p, w.id)!.data).opportunities).toEqual(['Idée de B après le règlement']);
    expect(ROW(w.b, w.id)).toEqual(ROW(w.p, w.id));
    expect(failedHere(w.a)).toEqual([]);
    expect(failedHere(w.b)).toEqual([]);
  }, 240_000);

  it('B et A archivent la même analyse, celle de B refusée au point : date et auteur de l’archivage du point partout (intégration D-260)', async () => {
    const w = await shared();
    // B archive sans synchroniser : rev 2 sur B seulement.
    await w.b.call('analysis.archive', { projectId: w.projectId, id: w.id, rev: 1 });
    // A modifie puis archive, et synchronise le premier : l'ordre du point retient A ; l'archivage de B arrive périmé.
    const updated = await w.a.call('analysis.update', { projectId: w.projectId, id: w.id, rev: 1, title: 'Titre de A', data: SWOT });
    await w.a.call('analysis.archive', { projectId: w.projectId, id: w.id, rev: updated.rev });
    await w.a.call('sync.syncNow');
    await settle(w);
    const atPoint = ROW(w.p, w.id)!;
    expect(atPoint.archived_at).not.toBeNull();
    expect(failedHere(w.b)).toEqual([]);
    expect(failedHere(w.a)).toEqual([]);
    // Avant D-260 : B gardait sa propre date et son propre nom d'archivage (archivage reçu alors que B l'avait déjà archivée).
    expect(ROW(w.b, w.id)).toEqual(atPoint);
    expect(ROW(w.a, w.id)).toEqual(atPoint);
  }, 240_000);
});

/**
 * S3a-1b, relance 2 (perte décidée par la bascule) : en « Partage : Modification » seule, sans « Partage : Suppression », le second compte
 * n'archive plus une analyse (`analysis.archive`). Essai à part, avec son propre montage : un refus laisse une trace `access.denied` sur le poste et fausserait
 * les comparaisons entre postes des essais ci-dessus.
 */
describe('S3a-1b : BAO-22, second compte en Modification seule', () => {
  it('archiver une analyse (analysis.archive) : FORBIDDEN, rien d’écrit', async () => {
    const w = await shared({ suppression: false });
    const before = ROW(w.b, w.id);
    const ops = () => w.b.requireSession().db.all<{ id: string }>('SELECT id FROM sync_ops').length;
    const opsBefore = ops();
    await expect(w.b.call('analysis.archive', { projectId: w.projectId, id: w.id, rev: 1 })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    expect(ops(), 'aucune opération écrite').toBe(opsBefore);
    expect(ROW(w.b, w.id)).toEqual(before);
    await settle(w);
    expect(ROW(w.p, w.id)).toEqual(before);
    expect(ROW(w.a, w.id)).toEqual(before);
  }, 240_000);
});
