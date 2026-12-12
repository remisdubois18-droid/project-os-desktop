/**
 * DATA-01 (audit du 2026-12-11, décision D-314) — lot atomique de l'écran : un geste en plusieurs appels s'enregistre en entier ou pas du tout.
 * Preuves : validation et annulation d'un lot par la porte de l'application (`invoke`) ; notifications après validation seulement ; un appel
 * ordinaire attend la fin du lot ; un appel marqué d'un lot fermé est refusé sans rien écrire ; un lot abandonné est annulé ; l'espace fermé
 * annule le lot ; la duplication de l'écran (`performProjectCopy` avec le vrai `withBatch`) arrêtée ou en échec ne laisse aucun projet ;
 * **critère d'acceptation** : un processus tué pendant une copie ne laisse, à la réouverture, aucun projet partiel (et un lot validé survit).
 */
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { BatchGate } from '../../src/backend/app/batch-gate';
import type { ApiResponse } from '../../src/core/contracts/api';
import type { ChangeNotice } from '../../src/core/contracts/entities';
import { performProjectCopy, type CopyCall } from '../../src/renderer/features/projects/project-copy/project-copy-run';
import { testEnv, type TestEnv } from '../helpers/backend';

// Chemin calculé : le client de l'écran tire les types du DOM, absents du projet node (import à l'exécution seulement).
const RUNTIME = { client: '../../src/renderer/api/client' };
type WithBatch = <T>(fn: (call: (m: string, p?: unknown) => Promise<unknown>) => Promise<T>, invoke: (m: string, p?: unknown, batch?: string) => Promise<unknown>) => Promise<T>;

let env: TestEnv;
afterEach(() => env?.cleanup());

async function open(): Promise<{ app: BackendApp; dir: string }> {
  env = testEnv();
  const app = env.makeApp();
  const dir = join(env.workspacesDir, 'ws');
  await app.call('workspace.create', { directory: dir, name: 'Espace' });
  return { app, dir };
}

const ok = <T>(r: ApiResponse): T => {
  if (!r.ok) throw Object.assign(new Error(r.error.message), { code: r.error.code, details: r.error.details });
  return r.data as T;
};
const names = async (app: BackendApp) => (await app.call('projects.list', { deleted: 'include' })).map((p) => p.name).sort();

/** `invoke` de l'écran vu de `withBatch` : lève sur un refus, comme le client. */
const invokeOf = (app: BackendApp) => async (m: string, p?: unknown, batch?: string): Promise<unknown> => ok(await app.invoke(m, p, batch === undefined ? undefined : { batch }));

describe('DATA-01 — lot atomique par la porte de l’application', () => {
  it('validé : tout est écrit, les changements ne sont notifiés qu’à la validation', async () => {
    const { app } = await open();
    const notices: ChangeNotice[][] = [];
    app.onChange((n) => notices.push(n));
    const { id } = ok<{ id: string }>(await app.invoke('batch.begin'));
    const p = ok<{ id: string }>(await app.invoke('projects.create', { name: 'Lot', methodKey: 'builtin.simple' }, { batch: id }));
    ok(await app.invoke('items.create', { projectId: p.id, typeKey: 'action', title: 'Une' }, { batch: id }));
    expect(notices).toEqual([]);
    ok(await app.invoke('batch.commit', { id }));
    expect(notices).toHaveLength(1);
    expect(notices[0]!.map((n) => n.entityKind)).toContain('project');
    expect(await names(app)).toEqual(['Lot']);
    expect(await app.call('items.list', { projectId: p.id })).toHaveLength(1);
  });

  it('annulé : rien n’est écrit, ni projet, ni élément, ni historique, ni notification', async () => {
    const { app } = await open();
    const events = (await app.call('history.list', {})).length;
    const notices: ChangeNotice[][] = [];
    app.onChange((n) => notices.push(n));
    const { id } = ok<{ id: string }>(await app.invoke('batch.begin'));
    const p = ok<{ id: string }>(await app.invoke('projects.create', { name: 'Annulé', methodKey: 'builtin.simple' }, { batch: id }));
    ok(await app.invoke('items.create', { projectId: p.id, typeKey: 'action', title: 'Une' }, { batch: id }));
    ok(await app.invoke('batch.abort', { id }));
    expect(notices).toEqual([]);
    expect(await names(app)).toEqual([]);
    expect((await app.call('history.list', {})).length).toBe(events);
  });

  it('un appel ordinaire de l’écran attend la fin du lot ; un second lot aussi', async () => {
    const { app } = await open();
    const { id } = ok<{ id: string }>(await app.invoke('batch.begin'));
    ok(await app.invoke('projects.create', { name: 'Dans le lot', methodKey: 'builtin.simple' }, { batch: id }));
    const order: string[] = [];
    const outside = app.invoke('projects.list', {}).then((r) => {
      order.push('lecture');
      return ok<{ name: string }[]>(r);
    });
    const second = app.invoke('batch.begin').then((r) => {
      order.push('second lot');
      return ok<{ id: string }>(r);
    });
    await new Promise((r) => setTimeout(r, 30));
    expect(order).toEqual([]);
    ok(await app.invoke('batch.commit', { id }));
    const seen = await outside;
    expect(seen.map((p) => p.name)).toEqual(['Dans le lot']);
    const { id: id2 } = await second;
    ok(await app.invoke('batch.abort', { id: id2 }));
    expect(order).toEqual(['lecture', 'second lot']);
  });

  it('appel marqué d’un lot fermé ou inconnu : refus CONFLICT, rien n’est écrit', async () => {
    const { app } = await open();
    const { id } = ok<{ id: string }>(await app.invoke('batch.begin'));
    ok(await app.invoke('batch.abort', { id }));
    const r = await app.invoke('projects.create', { name: 'Trop tard', methodKey: 'builtin.simple' }, { batch: id });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toMatchObject({ code: 'CONFLICT', details: { batch: 'gone' } });
    const commit = await app.invoke('batch.commit', { id });
    expect(commit.ok).toBe(false);
    expect(await names(app)).toEqual([]);
  });

  it('erreur dans le lot : le geste annulé par `withBatch` ne laisse rien, l’erreur est rendue', async () => {
    const { app } = await open();
    const { withBatch } = (await import(RUNTIME.client)) as { withBatch: WithBatch };
    await expect(
      withBatch(async (c) => {
        await c('projects.create', { name: 'Moitié', methodKey: 'builtin.simple' });
        await c('items.create', { projectId: 'inconnu', typeKey: 'action', title: 'x' });
      }, invokeOf(app)),
    ).rejects.toThrow();
    expect(await names(app)).toEqual([]);
    // La porte est libre : un appel ordinaire passe.
    expect(ok<unknown[]>(await app.invoke('projects.list', {}))).toEqual([]);
  });

  it('espace fermé pendant un lot : le lot est annulé, la porte est libérée', async () => {
    const { app, dir } = await open();
    const { id } = ok<{ id: string }>(await app.invoke('batch.begin'));
    ok(await app.invoke('projects.create', { name: 'Perdu', methodKey: 'builtin.simple' }, { batch: id }));
    app.closeWorkspace();
    await app.call('workspace.open', { directory: dir });
    expect(await names(app)).toEqual([]);
    expect((await app.invoke('projects.create', { name: 'Après', methodKey: 'builtin.simple' }, { batch: id })).ok).toBe(false);
    expect(ok<unknown[]>(await app.invoke('projects.list', {}))).toEqual([]);
  });
});

describe('DATA-01 — lot abandonné (porte seule, délai court)', () => {
  it('sans appel pendant le délai : annulé, les appels en attente reprennent', async () => {
    const { app } = await open();
    const session = app.requireSession();
    const gate = new BatchGate(() => session, 40);
    const { id } = gate.begin();
    session.tx(() => session.db.run(`UPDATE workspace_meta SET value = 'Renommé dans le lot' WHERE key = 'name'`));
    const waited = gate.run('projects.list', undefined, async () => ({ ok: true, data: 'passé' }));
    await new Promise((r) => setTimeout(r, 120));
    expect(gate.openId).toBeNull();
    expect(await waited).toEqual({ ok: true, data: 'passé' });
    expect(session.db.get<{ value: string }>(`SELECT value FROM workspace_meta WHERE key = 'name'`)!.value).toBe('Espace');
    expect(() => gate.commit(id)).toThrow();
  });

  it('un appel ordinaire déjà en cours finit avant que le lot s’ouvre (ses écritures n’y entrent pas)', async () => {
    const { app } = await open();
    const session = app.requireSession();
    const gate = new BatchGate(() => session);
    const order: string[] = [];
    let release!: () => void;
    const slow = gate.run('projects.list', undefined, async () => {
      await new Promise<void>((r) => (release = r));
      order.push('ordinaire fini');
      return { ok: true, data: null };
    });
    const begun = gate.run('batch.begin', undefined, async () => {
      order.push('lot ouvert');
      return { ok: true, data: gate.begin() };
    });
    await new Promise((r) => setTimeout(r, 20));
    expect(gate.openId).toBeNull();
    release();
    await slow;
    const r = (await begun) as { ok: true; data: { id: string } };
    expect(order).toEqual(['ordinaire fini', 'lot ouvert']);
    gate.abort(r.data.id);
    expect(gate.openId).toBeNull();
  });

  it('annulation pendant un appel du lot : faite à la fin de cet appel, les appels suivants du lot sont refusés', async () => {
    const { app } = await open();
    const session = app.requireSession();
    const gate = new BatchGate(() => session);
    const { id } = gate.begin();
    let release!: () => void;
    const inflight = gate.run('projects.create', id, async () => {
      await new Promise<void>((r) => (release = r));
      session.tx(() => session.db.run(`UPDATE workspace_meta SET value = 'Dans le lot' WHERE key = 'name'`));
      return { ok: true, data: null };
    });
    await new Promise((r) => setTimeout(r, 10));
    gate.abort(id);
    expect(gate.openId).toBe(id);
    expect(session.inBatch).toBe(true);
    const refused = await gate.run('projects.create', id, async () => ({ ok: true, data: 'jamais' }));
    expect(refused).toMatchObject({ ok: false, error: { code: 'CONFLICT', details: { batch: 'gone' } } });
    release();
    await inflight;
    expect(gate.openId).toBeNull();
    expect(session.inBatch).toBe(false);
    expect(session.db.get<{ value: string }>(`SELECT value FROM workspace_meta WHERE key = 'name'`)!.value).toBe('Espace');
  });

});

describe('DATA-01 — duplication d’un projet par l’écran, en entier ou pas du tout', () => {
  async function source(app: BackendApp): Promise<string> {
    const p = await app.call('projects.create', { name: 'Modèle', methodKey: 'builtin.simple' });
    for (let i = 0; i < 6; i++) await app.call('items.create', { projectId: p.id, typeKey: 'action', title: `Action ${i + 1}` });
    return p.id;
  }
  const atomicOf = async (app: BackendApp) => {
    const { withBatch } = (await import(RUNTIME.client)) as { withBatch: WithBatch };
    return <T>(fn: (call: CopyCall) => Promise<T>) => withBatch(fn, invokeOf(app));
  };
  const callOf = (app: BackendApp): CopyCall => (m, p) => (app.call as (m: string, p?: unknown) => Promise<unknown>)(m, p);

  it('complète : le projet copié a tous ses éléments', async () => {
    const { app } = await open();
    const sourceId = await source(app);
    const out = await performProjectCopy(callOf(app), { sourceId, name: 'Copie', typeKeys: ['action'], dates: { mode: 'keep' } }, await atomicOf(app));
    expect(out.result).toMatchObject({ complete: true, itemsDone: 6 });
    expect(out.result!.rolledBack).toBeUndefined();
    expect(await app.call('items.list', { projectId: out.result!.project!.id })).toHaveLength(6);
  });

  it('arrêtée en cours : aucun projet, le bilan le dit', async () => {
    const { app } = await open();
    const sourceId = await source(app);
    let progress = 0;
    const out = await performProjectCopy(
      callOf(app),
      { sourceId, name: 'Copie arrêtée', typeKeys: ['action'], dates: { mode: 'keep' }, shouldStop: () => progress >= 3, onProgress: (p) => (progress = p.itemsDone) },
      await atomicOf(app),
    );
    expect(out.result).toMatchObject({ project: null, stopped: true, rolledBack: true, complete: false });
    expect(await names(app)).toEqual(['Modèle']);
  });

  it('en échec au milieu : aucun projet', async () => {
    const { app } = await open();
    const sourceId = await source(app);
    let n = 0;
    const failing = async <T,>(fn: (call: CopyCall) => Promise<T>) =>
      (await atomicOf(app))((c) => fn((m, p) => (m === 'items.create' && ++n === 4 ? Promise.reject(Object.assign(new Error('Refus simulé.'), { code: 'VALIDATION' })) : c(m, p))));
    const out = await performProjectCopy(callOf(app), { sourceId, name: 'Copie en échec', typeKeys: ['action'], dates: { mode: 'keep' } }, failing);
    expect(out.result).toMatchObject({ project: null, rolledBack: true, failure: { message: 'Refus simulé.' } });
    expect(await names(app)).toEqual(['Modèle']);
  });
});

describe('DATA-01 — critère d’acceptation : copie interrompue par un processus tué', () => {
  // Le processus enfant est assemblé par esbuild (dépendance du dépôt) en un seul fichier JavaScript, lancé par le même Node que les essais.
  let script = '';
  beforeAll(async () => {
    const { buildSync } = await import('esbuild');
    // Rangé sous `node_modules` du dépôt : les paquets externes s'y résolvent.
    script = join(mkdtempSync(join(__dirname, '../../node_modules/.cache-pos-data01-')), 'enfant.mjs');
    buildSync({ entryPoints: [join(__dirname, 'data01-processus-enfant.ts')], bundle: true, platform: 'node', format: 'esm', packages: 'external', outfile: script, logLevel: 'silent' });
  });
  afterAll(() => {
    if (script) rmSync(dirname(script), { recursive: true, force: true });
  });
  const child = (args: string[]) =>
    new Promise<{ kill: () => Promise<void> }>((resolve, reject) => {
      const p = spawn(process.execPath, [script, ...args], { stdio: ['ignore', 'pipe', 'pipe'] });
      let err = '';
      p.stderr.on('data', (d) => (err += String(d)));
      p.on('exit', (code) => {
        if (code !== null) reject(new Error(`processus enfant terminé (${code}) : ${err}`));
      });
      p.stdout.on('data', (d) => {
        if (String(d).includes('prêt'))
          resolve({
            kill: () =>
              new Promise<void>((done) => {
                p.removeAllListeners('exit');
                p.on('exit', () => done());
                p.kill('SIGKILL');
              }),
          });
      });
    });

  it.skipIf(process.platform === 'win32')('lot non validé : à la réouverture, le projet copié n’existe pas (ni ses éléments)', async () => {
    const { app, dir } = await open();
    app.closeWorkspace();
    const c = await child([env.settingsDir, env.workspacesDir, dir, '25']);
    await c.kill();
    await app.call('workspace.open', { directory: dir });
    expect(await names(app)).toEqual([]);
    expect(app.requireSession().db.get<{ n: number }>(`SELECT COUNT(*) AS n FROM items`)!.n).toBe(0);
  }, 60_000);

  it.skipIf(process.platform === 'win32')('témoin : lot validé avant le processus tué, le projet copié est complet', async () => {
    const { app, dir } = await open();
    app.closeWorkspace();
    const c = await child([env.settingsDir, env.workspacesDir, dir, '25', 'valider']);
    await c.kill();
    await app.call('workspace.open', { directory: dir });
    const [p] = await app.call('projects.list', {});
    expect(p!.name).toBe('Copie interrompue');
    expect(await app.call('items.list', { projectId: p!.id })).toHaveLength(25);
  }, 60_000);
});
