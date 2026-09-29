/**
 * Pré-câblages P3-1 (capture et rejeu des opérations, D3-2) et P3-2 (décision d'accès des écritures de service, D3-3)
 * du moment A des missions 3, sur l'application réelle (SQLite temporaire) : opération = appel de premier niveau
 * (appels imbriqués compris), crochet appelé dans chaque transaction puis à la fin de l'appel, annulation sans trace,
 * méthodes jamais captées, rejeu sous le compte auteur avec identifiants imposés et divergence, ports réservés à `sync`
 * et à `access`, refus par objet présentés à l'analyse de l'import, mode individuel inchangé.
 */
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { BackendApp } from '../../src/backend/app/backend-app';
import { BACKEND_MODULES } from '../../src/backend/modules/registry';
import type { BackendModule, CaptureCallEnd, CaptureTransaction, ModuleContext, ServiceWriteInput } from '../../src/backend/modules/types';
import { runInCall } from '../../src/backend/workspace/call-context';
import { PosError } from '../../src/core/contracts/errors';
import { encodeWindows1252 } from '../../src/core/imports';
import { testEnv, type TestEnv } from '../helpers/backend';
import { pilotageSimpleMethod } from '../fixtures/example-methods';

let env: TestEnv;
const contexts = new Map<string, ModuleContext>();

/** Modules réels, dont on garde le contexte (pour les ports réservés) sans rien changer à leur comportement. */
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

function makeApp(name: string): BackendApp {
  return new BackendApp({
    settingsDir: join(env.root, `settings-${name}`),
    appName: 'Project OS',
    appVersion: '0.0.0-test',
    platform: process.platform,
    desktop: false,
    defaultWorkspacesDir: env.workspacesDir,
    defaultUserName: `Profil ${name}`,
    modules: withContexts(),
  });
}

const apps: BackendApp[] = [];
async function openApp(name: string): Promise<BackendApp> {
  contexts.clear();
  const app = makeApp(name);
  apps.push(app);
  await app.call('workspace.create', { directory: join(env.workspacesDir, name), name });
  await app.call('methods.importDefinition', { definition: pilotageSimpleMethod() });
  return app;
}

function recorder(): { txs: CaptureTransaction[]; ends: CaptureCallEnd[]; hook: { onTransaction(t: CaptureTransaction): void; onCallEnd(e: CaptureCallEnd): void } } {
  const txs: CaptureTransaction[] = [];
  const ends: CaptureCallEnd[] = [];
  return { txs, ends, hook: { onTransaction: (t) => txs.push(t), onCallEnd: (e) => ends.push(e) } };
}

beforeEach(() => {
  env = testEnv();
});
afterEach(() => {
  for (const a of apps.splice(0)) a.dispose();
  env.cleanup();
});

describe('P3-1 : capture des opérations', () => {
  it('sans crochet, rien ne change ; avec crochet, une création est signalée dans sa transaction puis à la fin de l’appel', async () => {
    const app = await openApp('a');
    const before = await app.call('projects.create', { name: 'Sans crochet', methodKey: 'exemple.simple_pilotage' });
    expect(before.id).toBeTruthy();
    const syncCtx = contexts.get('sync')!;
    const r = recorder();
    syncCtx.capture.setHook(r.hook);
    const project = await app.call('projects.create', { name: 'Refonte', methodKey: 'exemple.simple_pilotage' });
    expect(r.txs).toHaveLength(1);
    const tx = r.txs[0]!;
    expect(tx).toMatchObject({ method: 'projects.create', uncaptured: null, replayed: false, txIndex: 0, createdIds: [project.id] });
    expect(tx.params).toEqual({ name: 'Refonte', methodKey: 'exemple.simple_pilotage' });
    expect(tx.operationId).toMatch(/^[0-9a-f]{8}-/);
    expect(tx.actor.name).toBe('Profil a');
    expect(r.ends).toEqual([expect.objectContaining({ operationId: tx.operationId, method: 'projects.create', ok: true, transactions: 1, createdIds: [project.id] })]);
    // Lecture : aucune transaction qui écrit, aucun signal.
    await app.call('projects.get', { id: project.id });
    expect(r.txs).toHaveLength(1);
    expect(r.ends).toHaveLength(1);
  });

  it('appels imbriqués : une seule opération, identifiants créés dans l’ordre, une transaction signalée par écriture', async () => {
    const app = await openApp('a');
    const project = await app.call('projects.create', { name: 'P', methodKey: 'exemple.simple_pilotage' });
    // Gestionnaire d'essai (sur cette application seulement) : un appel de premier niveau qui en imbrique deux.
    app.registerHandlers(
      {
        'links.create': async (p: { projectId: string }) => {
          const a = await app.call('items.create', { projectId: p.projectId, typeKey: 'action', title: 'Première' });
          const b = await app.call('items.create', { projectId: p.projectId, typeKey: 'action', title: 'Seconde' });
          return { id: 'essai', projectId: p.projectId, fromId: a.id, toId: b.id, kind: 'depends_on', createdAt: '', createdBy: '' };
        },
      },
      { override: true },
    );
    const r = recorder();
    contexts.get('sync')!.capture.setHook(r.hook);
    const link = await app.call('links.create', { projectId: project.id, fromId: project.id, toId: project.id, kind: 'depends_on' });
    expect(r.txs.map((t) => [t.method, t.txIndex, t.createdIds])).toEqual([
      ['links.create', 0, [link.fromId]],
      ['links.create', 1, [link.toId]],
    ]);
    expect(new Set(r.txs.map((t) => t.operationId)).size).toBe(1);
    expect(r.ends).toEqual([expect.objectContaining({ method: 'links.create', ok: true, transactions: 2, createdIds: [link.fromId, link.toId] })]);
  });

  it('transaction annulée par le crochet : rien n’est écrit, l’appel échoue, aucune fin d’opération signalée', async () => {
    const app = await openApp('a');
    const project = await app.call('projects.create', { name: 'P', methodKey: 'exemple.simple_pilotage' });
    const ends: CaptureCallEnd[] = [];
    contexts.get('sync')!.capture.setHook({
      onTransaction: () => {
        throw new PosError('CONFLICT', 'Journal indisponible.');
      },
      onCallEnd: (e) => ends.push(e),
    });
    await expect(app.call('items.create', { projectId: project.id, typeKey: 'action', title: 'Refusée' })).rejects.toMatchObject({ code: 'CONFLICT' });
    contexts.get('sync')!.capture.setHook(null);
    expect(await app.call('items.list', { projectId: project.id })).toHaveLength(0);
    expect(ends).toHaveLength(0);
  });

  it('appel interrompu entre deux transactions : la première reste, la seconde est annulée sans trace, fin signalée en échec', async () => {
    const app = await openApp('a');
    const project = await app.call('projects.create', { name: 'P', methodKey: 'exemple.simple_pilotage' });
    app.registerHandlers(
      {
        'links.create': async (p: { projectId: string }) => {
          await app.call('items.create', { projectId: p.projectId, typeKey: 'action', title: 'Validée' });
          await app.call('items.create', { projectId: p.projectId, typeKey: 'action', title: 'Annulée' });
          return null;
        },
      },
      { override: true },
    );
    const ends: CaptureCallEnd[] = [];
    const txs: CaptureTransaction[] = [];
    contexts.get('sync')!.capture.setHook({
      onTransaction: (t) => {
        if (t.txIndex === 1) throw new PosError('CONFLICT', 'Journal plein.');
        txs.push(t);
      },
      onCallEnd: (e) => ends.push(e),
    });
    await expect(app.call('links.create', { projectId: project.id, fromId: project.id, toId: project.id, kind: 'depends_on' })).rejects.toMatchObject({ code: 'CONFLICT' });
    const items = await app.call('items.list', { projectId: project.id });
    expect(items.map((i) => i.title)).toEqual(['Validée']);
    expect(ends).toEqual([expect.objectContaining({ method: 'links.create', ok: false, transactions: 1, createdIds: [items[0]!.id] })]);
    expect(txs.map((t) => t.createdIds)).toEqual([[items[0]!.id]]);
  });

  it('méthodes jamais captées : méthodes du poste, déclarées, chemins locaux, octets', async () => {
    const app = await openApp('a');
    const d = app.dispatcher;
    expect(d.uncapturedReason('shell.openPath', { path: '/tmp/x' })).toBe('station');
    expect(d.uncapturedReason('backup.restore', { path: '/tmp/x', directory: '/tmp/y' })).toBe('station');
    expect(d.uncapturedReason('sync.configure', { url: 'https://x', profile: 'lan' })).toBe('station');
    expect(d.uncapturedReason('imports.execute', { sourcePath: '/tmp/a.csv' })).toBe('local-path');
    expect(d.uncapturedReason('documents.exportTemplateFile', { versionId: 'v', targetPath: '/tmp/b' })).toBe('local-path');
    expect(d.uncapturedReason('recordings.appendChunk', { captureId: 'c', chunk: new Uint8Array([1, 2]) })).toBe('binary');
    expect(d.uncapturedReason('items.create', { projectId: 'p', typeKey: 'action', title: 'x' })).toBeNull();
    d.setUncapturedMethods(['access.selectAccount', 'essai.*']);
    expect(d.uncapturedReason('access.selectAccount', { accountId: 'a' })).toBe('declared');
    expect(d.uncapturedReason('essai.tout', {})).toBe('declared');
  });

  it('opération non capturable qui écrit : signalée avec sa raison (jamais rejouée)', async () => {
    const app = await openApp('a');
    const project = await app.call('projects.create', { name: 'P', methodKey: 'exemple.simple_pilotage' });
    const r = recorder();
    contexts.get('sync')!.capture.setHook(r.hook);
    const csv = join(env.root, 'actions.csv');
    writeFileSync(csv, encodeWindows1252('Intitulé;Statut\r\nPremière action;À faire\r\n'));
    const preview = await app.call('imports.preview', { target: { projectId: project.id }, sourcePath: csv, typeKey: 'action' });
    expect(r.txs).toHaveLength(0); // simulation annulée : aucune transaction validée
    await app.call('imports.execute', { target: { projectId: project.id }, sourcePath: csv, typeKey: 'action', fingerprint: preview.fingerprint });
    expect(r.txs.length).toBeGreaterThan(0);
    expect(r.txs.every((t) => t.method === 'imports.execute' && t.uncaptured === 'local-path')).toBe(true);
    expect(r.ends).toEqual([expect.objectContaining({ method: 'imports.execute', uncaptured: 'local-path', ok: true })]);
  });
});

describe('P3-1 : rejeu sous le compte auteur, identifiants imposés', () => {
  it('rejoue sur un autre espace : mêmes identifiants, historique au nom du compte auteur, profil du poste inchangé', async () => {
    const a = await openApp('a');
    const r = recorder();
    contexts.get('sync')!.capture.setHook(r.hook);
    const project = await a.call('projects.create', { name: 'Partagé', methodKey: 'exemple.simple_pilotage' });
    const item = await a.call('items.create', { projectId: project.id, typeKey: 'action', title: 'Action partagée' });
    const ops = r.ends.map((e) => ({ id: e.operationId, method: e.method, params: e.params, createdIds: e.createdIds, accountId: 'compte-camille', accountName: 'Camille' }));
    expect(ops.map((o) => o.method)).toEqual(['projects.create', 'items.create']);

    const b = await openApp('b');
    const syncB = contexts.get('sync')!;
    const rb = recorder();
    syncB.capture.setHook(rb.hook);
    for (const op of ops) expect(await syncB.capture.replay(op)).toMatchObject({ ok: true });
    const replayedItem = (await b.call('items.list', { projectId: project.id }))[0]!;
    expect(replayedItem.id).toBe(item.id);
    expect(replayedItem.title).toBe('Action partagée');
    const history = await b.call('history.list', { projectId: project.id, limit: 50 });
    const authored = history.filter((h) => h.entityId === project.id || h.entityId === item.id);
    expect(authored.length).toBeGreaterThanOrEqual(2);
    expect(authored.every((h) => h.actorName === 'Camille')).toBe(true);
    // Le rejeu est signalé comme tel ; l'auteur des appels suivants redevient le profil du poste.
    expect(rb.txs.every((t) => t.replayed && t.actor.name === 'Camille')).toBe(true);
    await b.call('items.create', { projectId: project.id, typeKey: 'action', title: 'Locale' });
    expect((await b.call('history.list', { projectId: project.id, limit: 1 }))[0]!.actorName).toBe('Profil b');
  });

  it('rejeu lancé depuis un appel de `sync` : nouvelle opération, jamais imbriquée dans l’appel qui rejoue', async () => {
    const a = await openApp('a');
    const r = recorder();
    contexts.get('sync')!.capture.setHook(r.hook);
    const project = await a.call('projects.create', { name: 'P', methodKey: 'exemple.simple_pilotage' });
    const op = r.ends[0]!;
    const b = await openApp('b');
    const syncB = contexts.get('sync')!;
    const rb = recorder();
    syncB.capture.setHook(rb.hook);
    // Comme le fera K : une méthode `sync.*` (du poste, jamais captée) rejoue les opérations reçues.
    b.registerHandlers(
      {
        'sync.test': async () => {
          const res = await syncB.capture.replay({ id: op.operationId, method: op.method, params: op.params, createdIds: op.createdIds, accountId: 'c', accountName: 'Camille' });
          return { ok: res.ok } as never;
        },
      },
      { override: true },
    );
    await b.call('sync.test');
    expect((await b.call('projects.list', {}))[0]!.id).toBe(project.id);
    expect(rb.txs).toEqual([expect.objectContaining({ operationId: op.operationId, method: 'projects.create', uncaptured: null, replayed: true, createdIds: [project.id] })]);
    expect(rb.txs[0]!.actor.name).toBe('Camille');
  });

  it('contrôles d’accès appliqués au compte auteur pendant le rejeu', async () => {
    const a = await openApp('a');
    const r = recorder();
    contexts.get('sync')!.capture.setHook(r.hook);
    await a.call('projects.create', { name: 'P', methodKey: 'exemple.simple_pilotage' });
    const op = r.ends[0]!;
    const b = await openApp('b');
    const seen: string[] = [];
    b.dispatcher.setGuards([
      () => {
        const who = b.requireSession().actor.name;
        seen.push(who);
        if (who === 'Refusé') throw new PosError('FORBIDDEN', 'Permission manquante pour ce compte.');
      },
    ]);
    const syncB = contexts.get('sync')!;
    const refused = await syncB.capture.replay({ id: op.operationId, method: op.method, params: op.params, createdIds: op.createdIds, accountId: 'x', accountName: 'Refusé' });
    expect(refused).toMatchObject({ ok: false, error: { code: 'FORBIDDEN' } });
    expect(await b.call('projects.list', {})).toHaveLength(0);
    expect(seen).toContain('Refusé');
  });

  it('divergence : plus d’identifiants demandés qu’imposés → annulé ; moins → CONFLICT rendu à la fin', async () => {
    const a = await openApp('a');
    const r = recorder();
    contexts.get('sync')!.capture.setHook(r.hook);
    await a.call('projects.create', { name: 'P', methodKey: 'exemple.simple_pilotage' });
    const op = r.ends[0]!;
    const b = await openApp('b');
    const syncB = contexts.get('sync')!;
    const base = { id: op.operationId, method: op.method, params: op.params, accountId: 'c', accountName: 'Camille' };
    expect(await syncB.capture.replay({ ...base, createdIds: [] })).toMatchObject({ ok: false, error: { code: 'CONFLICT' } });
    expect(await b.call('projects.list', {})).toHaveLength(0);
    const fewer = await syncB.capture.replay({ ...base, createdIds: [...op.createdIds, '01900000-0000-7000-8000-000000000000'] });
    expect(fewer).toMatchObject({ ok: false, error: { code: 'CONFLICT', details: { imposed: 2, used: 1, transactions: 1 } } });
    // Transaction déjà validée : le projet existe, la divergence est rendue pour être présentée (jamais ignorée).
    expect(await b.call('projects.list', {})).toHaveLength(1);
  });

  it('rejeu refusé pour une méthode jamais captée ; identifiants jamais imposés hors rejeu', async () => {
    const a = await openApp('a');
    const syncA = contexts.get('sync')!;
    const refused = await syncA.capture.replay({ id: 'x', method: 'shell.openPath', params: { path: '/tmp' }, createdIds: [], accountId: 'c', accountName: 'Camille' });
    expect(refused).toMatchObject({ ok: false, error: { code: 'VALIDATION' } });
    // Un appel direct ne peut pas imposer d'identifiant : le paramètre n'existe pas dans le contrat.
    const direct = await a.invoke('projects.create', { name: 'P', methodKey: 'exemple.simple_pilotage', id: '01900000-0000-7000-8000-000000000000' });
    expect(direct.ok).toBe(false);
  });

  it('auteur propre à chaque appel : un rejeu en attente ne change pas l’auteur d’un appel concurrent', async () => {
    const a = await openApp('a');
    const s = a.requireSession();
    let release!: () => void;
    const gate = new Promise<void>((resolve) => (release = resolve));
    const replaying = runInCall(
      {
        method: 'items.create',
        depth: 0,
        service: null,
        operation: { id: 'op', method: 'items.create', params: {}, uncaptured: null, createdIds: [], transactions: 0, replay: { actor: { id: 'c', name: 'Camille' }, imposedIds: [], next: 0 } },
      },
      async () => {
        await gate;
        return s.actor.name;
      },
    );
    expect(s.actor.name).toBe('Profil a');
    release();
    expect(await replaying).toBe('Camille');
    expect(s.actor.name).toBe('Profil a');
  });
});

describe('Ports réservés', () => {
  it('seul `sync` capte et rejoue ; seul `access` installe la décision des écritures de service', async () => {
    await openApp('a');
    const documents = contexts.get('documents')!;
    expect(() => documents.capture.setHook(null)).toThrow(/réservé à la synchronisation/);
    expect(() => documents.capture.replay({ id: 'x', method: 'items.create', params: {}, createdIds: [], accountId: 'c', accountName: 'C' })).toThrow(PosError);
    expect(() => documents.writes.setAuthorizer(null)).toThrow(/réservé au contrôle d’accès/);
    expect(() => contexts.get('sync')!.writes.setAuthorizer(null)).toThrow(PosError);
    expect(() => contexts.get('access')!.capture.setHook(null)).toThrow(PosError);
  });
});

describe('P3-2 : décision d’accès des écritures de service', () => {
  it('import : refus par objet présenté dans l’aperçu, lignes permises importées, compte de l’opération transmis ; appel direct non concerné', async () => {
    const app = await openApp('a');
    const project = await app.call('projects.create', { name: 'P', methodKey: 'exemple.simple_pilotage' });
    const seen: ServiceWriteInput[] = [];
    contexts.get('access')!.writes.setAuthorizer((input) => {
      seen.push(input);
      return input.target.subject?.title.includes('interdite') ? { allowed: false, message: 'Écriture refusée pour ce compte : création d’une action.' } : { allowed: true };
    });
    // Appel direct (déjà contrôlé par le dispatcher) : la décision des écritures de service n'est pas appelée.
    await app.call('items.create', { projectId: project.id, typeKey: 'action', title: 'Action interdite directe' });
    expect(seen).toHaveLength(0);

    const csv = join(env.root, 'actions.csv');
    writeFileSync(csv, encodeWindows1252('Intitulé;Statut\r\nAction permise;À faire\r\nAction interdite;À faire\r\n'));
    const preview = await app.call('imports.preview', { target: { projectId: project.id }, sourcePath: csv, typeKey: 'action' });
    const refused = preview.rows.find((row) => row.title === 'Action interdite')!;
    expect(refused.status).toBe('error');
    expect(JSON.stringify(refused.errors)).toContain('Écriture refusée pour ce compte');
    expect(preview.rows.find((row) => row.title === 'Action permise')!.status).toBe('create');
    expect(seen.every((i) => i.operation.kind === 'import' && i.operation.accountName === 'Profil a' && i.method === 'items.create' && i.action === 'create')).toBe(true);

    await app.call('imports.execute', { target: { projectId: project.id }, sourcePath: csv, typeKey: 'action', fingerprint: preview.fingerprint });
    const titles = (await app.call('items.list', { projectId: project.id })).map((i) => i.title).sort();
    expect(titles).toEqual(['Action interdite directe', 'Action permise']);
  });

  it('refus inattendu à l’application : rien n’est importé', async () => {
    const app = await openApp('a');
    const project = await app.call('projects.create', { name: 'P', methodKey: 'exemple.simple_pilotage' });
    const csv = join(env.root, 'actions.csv');
    writeFileSync(csv, encodeWindows1252('Intitulé;Statut\r\nPremière;À faire\r\nSeconde;À faire\r\n'));
    const preview = await app.call('imports.preview', { target: { projectId: project.id }, sourcePath: csv, typeKey: 'action' });
    contexts.get('access')!.writes.setAuthorizer((input) => (input.target.subject?.title === 'Seconde' ? { allowed: false, message: 'Refus.' } : { allowed: true }));
    await expect(app.call('imports.execute', { target: { projectId: project.id }, sourcePath: csv, typeKey: 'action', fingerprint: preview.fingerprint })).rejects.toBeInstanceOf(PosError);
    expect(await app.call('items.list', { projectId: project.id })).toHaveLength(0);
  });

  it('décision à blanc et opération de service hors appel ; sans décision installée, tout est permis', async () => {
    const app = await openApp('a');
    const s = app.requireSession();
    const project = await app.call('projects.create', { name: 'P', methodKey: 'exemple.simple_pilotage' });
    const operation = { kind: 'connector' as const, operationId: 'sync-1', accountId: 'compte-1', accountName: 'Camille' };
    const input: ServiceWriteInput = { operation, action: 'delete', method: 'items.delete', target: { projectId: project.id, objectId: 'x' } };
    expect(s.checkServiceWrite(input)).toEqual({ allowed: true });
    const item = s.runServiceOperation(operation, () => s.items.create({ projectId: project.id, typeKey: 'action', title: 'Par un connecteur' }));
    contexts.get('access')!.writes.setAuthorizer((i) => (i.operation.accountId === 'compte-1' && i.action === 'delete' ? { allowed: false, message: 'Suppression refusée.', details: { why: 'essai' } } : { allowed: true }));
    expect(s.checkServiceWrite(input)).toEqual({ allowed: false, message: 'Suppression refusée.', details: { why: 'essai' } });
    expect(() => s.runServiceOperation(operation, () => s.items.delete({ id: item.id, rev: item.rev }))).toThrow(/Suppression refusée/);
    expect((await app.call('items.get', { id: item.id })).deletedAt).toBeNull();
    // Hors opération de service : non concerné.
    s.items.delete({ id: item.id, rev: item.rev });
    expect((await app.call('items.get', { id: item.id })).deletedAt).not.toBeNull();
  });
});
