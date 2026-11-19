/**
 * BAO-7, étape 1, résultat 4 (UC-15) : points d'avancement sur deux postes et un point réels, en processus (montage de
 * `checklists-deux-postes.test.ts`). Preuves : un point créé sur A arrive sur N **avec le cliché de A** (le rejeu ne le
 * recalcule pas : un élément créé sur N et pas encore envoyé n'y entre pas) ; l'opération envoyée est `report.record` ;
 * deux mises à jour concurrentes de la météo : la règle de révision commune s'applique (la seconde est refusée au point,
 * la table reste identique au point et sur A, sans rejeu divergent).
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



const ROWS = (x: BackendApp) =>
  x.requireSession().db.all<{ id: string; project_id: string; report_date: string; weather: string; weather_note: string; snapshot: string; created_by: string; updated_by: string; rev: number }>(
    `SELECT id, project_id, report_date, weather, weather_note, snapshot, created_by, updated_by, rev FROM progress_reports ORDER BY id`,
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
  const n = app('N');
  await n.x.call('sync.join', { url, profile: 'poste', token, directory: join(root, 'espaces', 'N') });
  await n.x.call('access.selectAccount', { accountId: nina.id });
  return { a, p, n: n.x, nina };
}

const sync = async (x: BackendApp) => {
  const run = await x.call('sync.syncNow');
  expect(run).toMatchObject({ ok: true, receivedFailed: 0 });
  expect(run.realigned ?? false).toBe(false);
  expect(failedHere(x)).toEqual([]);
  return run;
};

describe('BAO-7 : points d’avancement sur deux postes et un point', () => {
  it('cliché voyageant dans l’opération, puis mises à jour concurrentes sous la règle de révision', async () => {
    const w = await world();
    const project = await w.a.call('projects.create', { name: 'Projet partagé', methodKey: 'builtin.simple' });
    await w.a.call('access.shareProject', { projectId: project.id, accountId: w.nina.id, level: 'write' });
    const seen = await w.a.call('items.create', { projectId: project.id, typeKey: 'action', title: 'Vue par A', fields: { echeance: '2026-12-01' } });
    await sync(w.a);
    await sync(w.n);

    // N crée un élément sans l'envoyer ; A pose un point : son cliché n'a que ce que A voit.
    const onlyN = await w.n.call('items.create', { projectId: project.id, typeKey: 'action', title: 'Seulement sur N' });
    const r = await w.a.call('report.create', { projectId: project.id, reportDate: '2026-11-19', weather: 'watch', weatherNote: 'Comité jeudi' });
    expect(r.snapshot.map((s) => s.id)).toEqual([seen.id]);
    const sent = w.a.requireSession().db.all<{ method: string }>(`SELECT method FROM sync_ops WHERE method LIKE 'report.%'`).map((o) => o.method);
    expect(sent).toEqual(['report.record']);
    await sync(w.a);
    await sync(w.n);
    await sync(w.a);
    expect(ROWS(w.p)).toEqual(ROWS(w.a));
    expect(ROWS(w.n)).toEqual(ROWS(w.a));
    const onN = await w.n.call('report.get', { id: r.id });
    expect(onN.snapshot.map((s) => s.id)).toEqual([seen.id]);
    expect(onN.snapshot.some((s) => s.id === onlyN.id)).toBe(false);
    expect(onN).toMatchObject({ weather: 'watch', weatherNote: 'Comité jeudi', createdBy: 'Camille' });

    // Mises à jour concurrentes de la même révision : A d'abord au point, N refusée (CONFLICT au rejeu du point).
    await w.a.call('report.update', { id: r.id, weather: 'bad', weatherNote: 'Fournisseur absent', rev: 1 });
    await w.n.call('report.update', { id: r.id, weather: 'good', weatherNote: 'Tout va bien', rev: 1 });
    await sync(w.a);
    const runN = await w.n.call('sync.syncNow');
    expect(runN).toMatchObject({ ok: true, refused: 1 });
    expect(failedHere(w.p)).toEqual([]);
    const atPoint = ROWS(w.p).find((x) => x.id === r.id)!;
    expect(atPoint).toMatchObject({ weather: 'bad', weather_note: 'Fournisseur absent', rev: 2, updated_by: 'Camille' });
    expect(ROWS(w.a)).toEqual(ROWS(w.p));
  }, 240_000);

  it('relance 1 — garde « trop gros » du service : en équipe journalisée, un point de plus de 4 Mo est refusé avant toute écriture', async () => {
    const w = await world();
    const project = await w.a.call('projects.create', { name: 'Projet volumineux', methodKey: 'builtin.simple' });
    // 2 200 éléments aux titres de 1 000 « é » (2 000 octets chacun) : cliché d'environ 4,5 Mo (écriture directe, essai de taille).
    const db = w.a.requireSession().db;
    const at = new Date().toISOString();
    const long = 'é'.repeat(1000);
    db.transaction(() => {
      for (let i = 0; i < 2200; i++) {
        db.run(
          `INSERT INTO items (id, project_id, type_key, ref, seq, title, state, fields, created_at, created_by, updated_at, updated_by) VALUES (?, ?, 'action', ?, ?, ?, NULL, '{}', ?, 'Camille', ?, 'Camille')`,
          `01900000-0000-7000-8000-${String(i).padStart(12, '0')}`,
          project.id,
          `GROS-${i}`,
          10_000 + i,
          long,
          at,
          at,
        );
      }
    });
    const opsBefore = db.get<{ n: number }>(`SELECT COUNT(*) AS n FROM sync_ops WHERE method LIKE 'report.%'`)!.n;
    const error = await w.a.call('report.create', { projectId: project.id, reportDate: '2026-11-19', weather: 'bad', weatherNote: '' }).then(
      () => null,
      (e: { code: string; message: string }) => e,
    );
    expect(error).toMatchObject({ code: 'VALIDATION' });
    expect(error!.message).toMatch(/trop volumineux pour être partagé avec l’équipe .*limite 4 Mo.*Rien n’a été enregistré/);
    expect(ROWS(w.a).filter((r) => r.project_id === project.id)).toEqual([]);
    expect(db.get<{ n: number }>(`SELECT COUNT(*) AS n FROM sync_ops WHERE method LIKE 'report.%'`)!.n).toBe(opsBefore);
    expect(db.get<{ n: number }>(`SELECT COUNT(*) AS n FROM events WHERE entity_kind = 'report'`)!.n).toBe(0);
  }, 120_000);
});
