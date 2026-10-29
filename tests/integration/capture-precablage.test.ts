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
import { dispatcherOf } from '../helpers/backend-internals';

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
    // Hors objet : la sélection de compte reste libre (le défaut produit est `by-team`, D-50).
    codeRequirement: 'off',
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
    // K-LIBRE : le crochet du module `boards` crée les 5 colonnes de départ de la « Méthode simple » par `newEntityId()` : leurs
    // identifiants suivent celui du projet dans la même opération.
    const startColumnIds = Array.from({ length: 5 }, () => expect.stringMatching(/^[0-9a-f]{8}-[0-9a-f]{4}-/));
    expect(tx).toMatchObject({ method: 'projects.create', uncaptured: null, replayed: false, txIndex: 0, createdIds: [project.id, ...startColumnIds] });
    expect(tx.params).toEqual({ name: 'Refonte', methodKey: 'exemple.simple_pilotage' });
    expect(tx.operationId).toMatch(/^[0-9a-f]{8}-/);
    expect(tx.actor.name).toBe('Profil a');
    expect(r.ends).toEqual([expect.objectContaining({ operationId: tx.operationId, method: 'projects.create', ok: true, transactions: 1, createdIds: [project.id, ...startColumnIds] })]);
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
    expect(ends).toEqual([expect.objectContaining({ method: 'links.create', ok: false, transactions: 1, createdIds: [items[0]!.id], error: expect.objectContaining({ code: 'CONFLICT' }) })]);
    expect(txs.map((t) => t.createdIds)).toEqual([[items[0]!.id]]);
  });

  it('méthodes jamais captées : secrets, octets, poste, chemins locaux, déclarées, externes, modules sans déclaration', async () => {
    const app = await openApp('a');
    const d = dispatcherOf(app);
    expect(d.uncapturedReason('shell.openPath', { path: '/tmp/x' })).toBe('station');
    expect(d.uncapturedReason('backup.restore', { path: '/tmp/x', directory: '/tmp/y' })).toBe('station');
    expect(d.uncapturedReason('sync.configure', { url: 'https://x', profile: 'lan' })).toBe('station');
    expect(d.uncapturedReason('imports.execute', { sourcePath: '/tmp/a.csv' })).toBe('local-path');
    expect(d.uncapturedReason('documents.exportTemplateFile', { versionId: 'v', targetPath: '/tmp/b' })).toBe('local-path');
    expect(d.uncapturedReason('recordings.appendChunk', { captureId: 'c', chunk: new Uint8Array([1, 2]) })).toBe('binary');
    // Secrets (revue P31-1) : par la méthode ou par le nom d'un paramètre, avant toute autre règle.
    expect(d.uncapturedReason('providers.setKey', { id: 'p', key: 'sk-x' })).toBe('secret');
    expect(d.uncapturedReason('connectors.setSecret', { id: 'c', secret: 'x' })).toBe('secret');
    expect(d.uncapturedReason('sync.setToken', { token: 'x' })).toBe('secret');
    expect(d.uncapturedReason('recordings.redeemSendConsent', { consentToken: 'x' })).toBe('secret');
    // Capture sur déclaration explicite (revue P31-2) : le noyau déclare sa réplication, un module sans déclaration non.
    // Exemple pris dans un module de la coordination resté sans `replication` (réponse M-19 : `providers` peut
    // déclarer ses tables propres au poste) ; l'essai vérifie qu'il l'est encore. Finance et portefeuille déclarent la
    // leur depuis la tranche T6 (`sync-capacites-equipe.test.ts`) ; `imports` depuis REP-IMP (2026-10-26) : `execute` se
    // journalise sous `imports.apply`, `revert` est rejouée (`imports-replication-deux-postes.test.ts`).
    expect(BACKEND_MODULES.find((m) => m.id === 'risks')!.replication, 'risks').toBeUndefined();
    expect(d.uncapturedReason('items.create', { projectId: 'p', typeKey: 'action', title: 'x' })).toBeNull();
    expect(d.uncapturedReason('risks.config', { projectId: 'p' })).toBe('undeclared');
    expect(d.uncapturedReason('portfolio.setCapacity', { resource: 'r', unit: 'h', period: 'week', capacity: 1 })).toBeNull();
    expect(d.uncapturedReason('finance.setCapacity', { projectId: 'p', resource: 'r', capacity: 1 })).toBeNull();
    d.setCapturePolicy({ declaredModules: ['core', 'providers'], uncaptured: ['access.selectAccount', 'essai.*'], external: ['providers.run', '*.test'] });
    expect(d.uncapturedReason('access.selectAccount', { accountId: 'a' })).toBe('declared');
    expect(d.uncapturedReason('essai.tout', {})).toBe('declared');
    expect(d.uncapturedReason('providers.run', { projectId: 'p' })).toBe('external');
    expect(d.uncapturedReason('providers.test', { id: 'p' })).toBe('external');
    expect(d.uncapturedReason('providers.setKey', { id: 'p', key: 'sk-x' })).toBe('secret');
    expect(d.uncapturedReason('providers.update', { id: 'p' })).toBeNull();
  });

  it('secret : jamais capté, paramètres jamais transmis au crochet (transactions et fin d’appel)', async () => {
    const app = await openApp('a');
    const r = recorder();
    contexts.get('sync')!.capture.setHook(r.hook);
    const provider = await app.call('providers.create', { providerId: 'openai', baseUrl: 'https://api.exemple', model: 'm' } as never);
    await app.call('providers.setKey', { id: (provider as { id: string }).id, key: 'sk-SECRET-DE-TEST-123456' });
    const secretTxs = r.txs.filter((t) => t.method === 'providers.setKey');
    const secretEnds = r.ends.filter((e) => e.method === 'providers.setKey');
    expect(secretTxs.length + secretEnds.length).toBeGreaterThan(0);
    for (const t of [...secretTxs, ...secretEnds]) expect(t).toMatchObject({ uncaptured: 'secret', params: null });
    expect(JSON.stringify([r.txs, r.ends], (k, v) => (k === 'session' ? undefined : v))).not.toContain('sk-SECRET-DE-TEST');
  });

  it('appel imbriqué non capturable : toute l’opération devient non capturable ; une lecture d’un module non déclaré ne change rien', async () => {
    const app = await openApp('a');
    const project = await app.call('projects.create', { name: 'P', methodKey: 'exemple.simple_pilotage' });
    let nested: 'station' | 'read' = 'station';
    app.registerHandlers(
      {
        'links.create': async (p: { projectId: string }) => {
          await app.call('items.create', { projectId: p.projectId, typeKey: 'action', title: 'Avant' });
          if (nested === 'station') await app.call('app.info');
          else await app.call('finance.budget', { projectId: p.projectId });
          return null as never;
        },
      },
      { override: true },
    );
    const r = recorder();
    contexts.get('sync')!.capture.setHook(r.hook);
    const params = { projectId: project.id, fromId: project.id, toId: project.id, kind: 'depends_on' };
    await app.call('links.create', params);
    // La transaction validée avant l'appel du poste était capturable ; l'état final (fin d'appel) fait foi.
    expect(r.txs.map((t) => t.uncaptured)).toEqual([null]);
    expect(r.ends).toEqual([expect.objectContaining({ method: 'links.create', uncaptured: 'station', ok: true })]);
    nested = 'read';
    await app.call('links.create', params);
    expect(r.ends[1]).toMatchObject({ method: 'links.create', uncaptured: null, ok: true });
  });

  it('refus du contrôle d’accès réel : la trace du refus est hors opération ; aucune fin d’opération signalée (revue P31-3)', async () => {
    const app = await openApp('a');
    const project = await app.call('projects.create', { name: 'P', methodKey: 'exemple.simple_pilotage' });
    await app.call('access.enableTeam', { confirm: true });
    const lou = await app.call('access.createAccount', { name: 'Lou' });
    await app.call('access.selectAccount', { accountId: lou.id });
    const r = recorder();
    contexts.get('sync')!.capture.setHook(r.hook);
    await expect(app.call('items.create', { projectId: project.id, typeKey: 'action', title: 'Refusée' })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    expect(r.txs.length).toBeGreaterThan(0); // la trace du refus est bien écrite…
    expect(r.txs.every((t) => t.operationId === null && t.uncaptured === 'outside-call')).toBe(true); // … hors de toute opération
    expect(r.ends).toHaveLength(0);
  });

  it('écriture hors opération : `session.outsideOperation` et écriture tardive après la fin de l’appel (revue P31-4)', async () => {
    const app = await openApp('a');
    const s = app.requireSession();
    const project = await app.call('projects.create', { name: 'P', methodKey: 'exemple.simple_pilotage' });
    let late!: Promise<string>;
    app.registerHandlers(
      {
        'links.create': async (p: { projectId: string }) => {
          s.outsideOperation(() => s.items.create({ projectId: p.projectId, typeKey: 'action', title: 'Hors opération' }));
          late = new Promise((resolve) => setTimeout(() => resolve(s.items.create({ projectId: p.projectId, typeKey: 'action', title: 'Tardive' }).id), 5));
          return null as never;
        },
      },
      { override: true },
    );
    const r = recorder();
    contexts.get('sync')!.capture.setHook(r.hook);
    await app.call('links.create', { projectId: project.id, fromId: project.id, toId: project.id, kind: 'depends_on' });
    const lateId = await late;
    expect(r.txs).toHaveLength(2);
    expect(r.txs.every((t) => t.operationId === null && t.uncaptured === 'outside-call' && t.createdIds.length === 0)).toBe(true);
    expect(r.txs[1]!.notices).toEqual([expect.objectContaining({ entityKind: 'item', entityId: lateId, action: 'created' })]);
    expect(r.ends).toHaveLength(0); // aucune transaction dans l'opération : pas de fin signalée
    expect(s.callInfo().operationId).toBeNull();
  });

  it('transaction sans historique mais qui modifie des lignes : signalée avec `changes` (revue P31-11)', async () => {
    const app = await openApp('a');
    const s = app.requireSession();
    const r = recorder();
    contexts.get('sync')!.capture.setHook(r.hook);
    s.tx(() => s.db.run("UPDATE workspace_meta SET value = value WHERE key = 'name'"));
    s.tx(() => s.db.run("UPDATE workspace_meta SET value = value WHERE key = 'inexistante'"));
    expect(r.txs).toHaveLength(1);
    expect(r.txs[0]).toMatchObject({ events: 0, uncaptured: 'outside-call', notices: [] });
    expect(r.txs[0]!.changes).toBeGreaterThan(0);
  });

  it('opération non capturable qui écrit : signalée avec sa raison (jamais rejouée) ; un import se journalise sous imports.apply', async () => {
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
    // REP-IMP : l'exécution (chemin local) se journalise sous `imports.apply` (plan converti, capturable).
    expect(r.txs.every((t) => t.method === 'imports.apply' && t.uncaptured === null)).toBe(true);
    expect(r.ends).toEqual([expect.objectContaining({ method: 'imports.apply', uncaptured: null, ok: true })]);
  });
});

describe('P3-1 : vérification de levée (LP31-1 à LP31-4, LP31-8)', () => {
  it('écrivain imbriqué d’une méthode déclarée non captée : opération non capturable (N5)', async () => {
    const app = await openApp('a');
    const project = await app.call('projects.create', { name: 'P', methodKey: 'exemple.simple_pilotage' });
    // Écrivain imbriqué d'un module dont la capture n'est pas possible : les enregistrements restent propres au poste et
    // rangent toutes leurs méthodes parmi les « déclarées non captées » (`documents.addFromLibrary`, qui servait d'exemple, est
    // répliqué depuis DOC-2 : les modèles voyagent).
    expect(BACKEND_MODULES.find((m) => m.id === 'recordings')!.replication?.uncapturedMethods, 'recordings').toContain('recordings.*');
    app.registerHandlers(
      {
        'links.create': async (p: { projectId: string }) => {
          await app.call('items.create', { projectId: p.projectId, typeKey: 'action', title: 'Avant' });
          await app.call('recordings.setRetention', { kind: 'audio', days: 30, justification: 'Essai de capture' });
          return null as never;
        },
      },
      { override: true },
    );
    const r = recorder();
    contexts.get('sync')!.capture.setHook(r.hook);
    await app.call('links.create', { projectId: project.id, fromId: project.id, toId: project.id, kind: 'depends_on' });
    expect(r.ends).toEqual([expect.objectContaining({ method: 'links.create', uncaptured: 'declared', ok: true })]);
  });

  it('filtre de résultat qui écrit : hors opération (N8)', async () => {
    const app = await openApp('a');
    const s = app.requireSession();
    const project = await app.call('projects.create', { name: 'P', methodKey: 'exemple.simple_pilotage' });
    dispatcherOf(app).setResultFilters([
      (call, data) => {
        if (call.method === 'items.create') s.tx(() => s.record({ projectId: project.id, entityKind: 'essai', entityId: 'filtre', action: 'trace' }));
        return data;
      },
    ]);
    const r = recorder();
    contexts.get('sync')!.capture.setHook(r.hook);
    await app.call('items.create', { projectId: project.id, typeKey: 'action', title: 'Filtrée' });
    expect(r.txs.map((t) => [t.method, t.uncaptured])).toEqual([
      ['items.create', null],
      [null, 'outside-call'],
    ]);
    expect(r.ends).toEqual([expect.objectContaining({ method: 'items.create', transactions: 1 })]);
  });

  it('appel d’API lancé depuis un contrôle : hors de l’opération, aucun identifiant imposé consommé (LP31-1)', async () => {
    const b = await openApp('b');
    const project = await b.call('projects.create', { name: 'P', methodKey: 'exemple.simple_pilotage' });
    let inGuard = false;
    dispatcherOf(b).setGuards([
      async ({ method }) => {
        if (method !== 'items.create' || inGuard) return;
        inGuard = true;
        try {
          await b.call('items.create', { projectId: project.id, typeKey: 'action', title: 'Écrite par le contrôle' });
        } finally {
          inGuard = false;
        }
      },
    ]);
    const r = recorder();
    contexts.get('sync')!.capture.setHook(r.hook);
    const imposed = '01900000-0000-7000-8000-0000000000c1';
    const res = await contexts
      .get('sync')!
      .capture.replay({ id: '01900000-0000-7000-8000-0000000000c0', method: 'items.create', params: { projectId: project.id, typeKey: 'action', title: 'Rejouée' }, createdIds: [imposed], accountId: 'c', accountName: 'Camille' });
    expect(res).toMatchObject({ ok: true });
    expect((await b.call('items.get', { id: imposed })).title).toBe('Rejouée');
    expect(r.txs.filter((t) => t.operationId !== null).map((t) => t.createdIds)).toEqual([[imposed]]);
    expect(r.ends).toEqual([expect.objectContaining({ transactions: 1, uncaptured: null, ok: true })]);
  });

  it('`outsideOperation` garde l’opération de service et refuse une transaction ouverte (LP31-2, LP31-3)', async () => {
    const app = await openApp('a');
    const s = app.requireSession();
    const project = await app.call('projects.create', { name: 'P', methodKey: 'exemple.simple_pilotage' });
    contexts.get('access')!.writes.setAuthorizer(() => ({ allowed: false, message: 'Refus LP31-2.' }));
    const operation = { kind: 'connector' as const, operationId: 'op-2', accountId: 'c', accountName: 'Camille' };
    expect(() => s.runServiceOperation(operation, () => s.outsideOperation(() => s.items.create({ projectId: project.id, typeKey: 'action', title: 'X' })))).toThrow('Refus LP31-2.');
    contexts.get('access')!.writes.setAuthorizer(null);
    expect(() => s.tx(() => s.outsideOperation(() => null))).toThrow(/transaction ouverte/);
    expect(await app.call('items.list', { projectId: project.id })).toHaveLength(0);
  });

  it('rejeu : heure d’origine dans le gestionnaire seulement, validée ; écriture tardive sous le compte du poste (LP31-4, N9)', async () => {
    const a = await openApp('a');
    const r = recorder();
    contexts.get('sync')!.capture.setHook(r.hook);
    await a.call('projects.create', { name: 'P', methodKey: 'exemple.simple_pilotage' });
    const op = r.ends[0]!;
    const b = await openApp('b');
    const s = b.requireSession();
    const syncB = contexts.get('sync')!;
    const base = { id: op.operationId, method: op.method, params: op.params, createdIds: op.createdIds, accountId: 'c', accountName: 'Camille' };
    expect(await syncB.capture.replay({ ...base, at: 'hier' })).toMatchObject({ ok: false, error: { code: 'VALIDATION' } });
    const seen: string[] = [];
    dispatcherOf(b).setGuards([() => void seen.push(s.now())]);
    let late!: Promise<string>;
    b.registerHandlers(
      {
        'links.create': async (p: { projectId: string }) => {
          late = new Promise((resolve) => setTimeout(() => resolve(s.items.create({ projectId: p.projectId, typeKey: 'action', title: 'Tardive' }).id), 5));
          return null as never;
        },
      },
      { override: true },
    );
    const at = '2026-01-02T03:04:05.000Z';
    expect(await syncB.capture.replay({ ...base, at })).toMatchObject({ ok: true });
    expect(seen.every((t) => t !== at)).toBe(true); // contrôle : heure du poste
    expect((await b.call('projects.get', { id: op.createdIds[0]! })).project.createdAt).toBe(at);
    const projectId = op.createdIds[0]!;
    await syncB.capture.replay({ id: '01900000-0000-7000-8000-0000000000d0', method: 'links.create', params: { projectId, fromId: projectId, toId: projectId, kind: 'depends_on' }, createdIds: [], accountId: 'c', accountName: 'Camille', at });
    const lateId = await late;
    const ev = (await b.call('history.list', { entityId: lateId }))[0]!;
    expect(ev.actorName).toBe('Profil b');
    expect(ev.at).not.toBe(at);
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
    expect(rb.txs).toEqual([expect.objectContaining({ operationId: op.operationId, method: 'projects.create', uncaptured: null, replayed: true, createdIds: op.createdIds })]);
    // K-LIBRE : le projet, puis les 5 colonnes de départ du crochet de `boards`.
    expect(op.createdIds).toHaveLength(6);
    expect(op.createdIds[0]).toBe(project.id);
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
    dispatcherOf(b).setGuards([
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
    expect(fewer).toMatchObject({ ok: false, error: { code: 'CONFLICT', details: { imposed: op.createdIds.length + 1, used: op.createdIds.length, transactions: 1 } } });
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

  it('heure imposée au rejeu : dates des entités et de l’historique égales à celles de l’opération d’origine (revue P31-7)', async () => {
    const a = await openApp('a');
    const r = recorder();
    contexts.get('sync')!.capture.setHook(r.hook);
    const project = await a.call('projects.create', { name: 'P', methodKey: 'exemple.simple_pilotage' });
    const op = r.ends[0]!;
    await openApp('b');
    const b = apps[apps.length - 1]!;
    const at = '2026-01-02T03:04:05.000Z';
    expect(await contexts.get('sync')!.capture.replay({ id: op.operationId, method: op.method, params: op.params, createdIds: op.createdIds, accountId: 'c', accountName: 'Camille', at })).toMatchObject({ ok: true });
    const replayed = (await b.call('projects.get', { id: project.id })).project;
    expect(replayed.createdAt).toBe(at);
    expect((await b.call('history.list', { entityId: project.id }))[0]!.at).toBe(at);
    // Hors rejeu, l'heure du poste revient.
    expect((await b.call('projects.create', { name: 'Local', methodKey: 'exemple.simple_pilotage' })).createdAt).not.toBe(at);
  });

  it('identifiants imposés pour les liens ; rang rétabli quand une transaction est annulée (mutations M2 et M12)', async () => {
    const a = await openApp('a');
    const r = recorder();
    contexts.get('sync')!.capture.setHook(r.hook);
    const project = await a.call('projects.create', { name: 'P', methodKey: 'exemple.simple_pilotage' });
    const x = await a.call('items.create', { projectId: project.id, typeKey: 'action', title: 'X' });
    const y = await a.call('items.create', { projectId: project.id, typeKey: 'action', title: 'Y' });
    const link = await a.call('links.create', { projectId: project.id, fromId: x.id, toId: y.id, kind: 'depends_on' });
    const ops = r.ends.map((e) => ({ id: e.operationId, method: e.method, params: e.params, createdIds: e.createdIds, accountId: 'c', accountName: 'Camille' }));
    const b = await openApp('b');
    const syncB = contexts.get('sync')!;
    for (const op of ops) expect(await syncB.capture.replay(op)).toMatchObject({ ok: true });
    expect((await b.call('links.list', { projectId: project.id }))[0]!.id).toBe(link.id);

    // Une transaction annulée rend son identifiant imposé : l'appel suivant le reprend, rien ne diverge.
    const s = b.requireSession();
    b.registerHandlers(
      {
        'items.create': async (p: { projectId: string; typeKey: string; title: string }) => {
          try {
            s.tx(() => {
              s.newEntityId();
              throw new Error('annulée');
            });
          } catch {
            /* transaction annulée */
          }
          return s.items.create({ projectId: p.projectId, typeKey: p.typeKey, title: p.title });
        },
      },
      { override: true },
    );
    const imposed = '01900000-0000-7000-8000-00000000000a';
    const res = await syncB.capture.replay({ id: '01900000-0000-7000-8000-0000000000aa', method: 'items.create', params: { projectId: project.id, typeKey: 'action', title: 'Z' }, createdIds: [imposed], accountId: 'c', accountName: 'Camille' });
    expect(res).toMatchObject({ ok: true });
    expect((await b.call('items.get', { id: imposed })).title).toBe('Z');
  });

  it('divergence rattrapée par le gestionnaire : le rejeu finit quand même en CONFLICT (revue P31-10)', async () => {
    const b = await openApp('b');
    const project = await b.call('projects.create', { name: 'P', methodKey: 'exemple.simple_pilotage' });
    b.registerHandlers(
      {
        'links.create': async (p: { projectId: string }) => {
          await b.call('items.create', { projectId: p.projectId, typeKey: 'action', title: 'Première' });
          try {
            await b.call('items.create', { projectId: p.projectId, typeKey: 'action', title: 'Seconde' });
          } catch {
            /* identifiant manquant : erreur rattrapée */
          }
          return null as never;
        },
      },
      { override: true },
    );
    const res = await contexts.get('sync')!.capture.replay({
      id: '01900000-0000-7000-8000-0000000000bb',
      method: 'links.create',
      params: { projectId: project.id, fromId: project.id, toId: project.id, kind: 'depends_on' },
      createdIds: ['01900000-0000-7000-8000-00000000000b'],
      accountId: 'c',
      accountName: 'Camille',
    });
    expect(res).toMatchObject({ ok: false, error: { code: 'CONFLICT', details: { imposed: 1, used: 1 } } });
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
        operation: { id: 'op', method: 'items.create', params: {}, uncaptured: null, createdIds: [], transactions: 0, replay: { actor: { id: 'c', name: 'Camille' }, imposedIds: [], at: null, next: 0, diverged: false }, ended: false, session: null },
        phase: 'handler',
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
    // Chantier SEC : l'import décide aussi « à blanc » les lectures du compte (`items.get` / `projects.get`, module
    // `imports/reads.ts`) par la même décision ; seules les écritures sont examinées ici.
    const writes = seen.filter((i) => i.method !== 'items.get' && i.method !== 'projects.get');
    expect(writes.length).toBeGreaterThan(0);
    expect(writes.every((i) => i.operation.kind === 'import' && i.operation.accountName === 'Profil a' && i.method === 'items.create' && i.action === 'create')).toBe(true);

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

  it('toutes les écritures du noyau passent par la décision dans une opération de service (revue P31-13, mutations M3 et M8)', async () => {
    const app = await openApp('a');
    const s = app.requireSession();
    const project = await app.call('projects.create', { name: 'P', methodKey: 'exemple.simple_pilotage' });
    const x = await app.call('items.create', { projectId: project.id, typeKey: 'action', title: 'X' });
    const y = await app.call('items.create', { projectId: project.id, typeKey: 'action', title: 'Y' });
    const w = await app.call('items.create', { projectId: project.id, typeKey: 'action', title: 'W' });
    const toDelete = await app.call('items.create', { projectId: project.id, typeKey: 'action', title: 'Supprimé' });
    const gone = await app.call('items.delete', { id: toDelete.id, rev: toDelete.rev });
    const link = await app.call('links.create', { projectId: project.id, fromId: x.id, toId: y.id, kind: 'depends_on' });
    const proposal = await app.call('proposals.create', { projectId: project.id, sourceKind: 'connector', targetTypeKey: 'action', payload: { title: 'Proposée', fields: {} } });
    const phased = await app.call('projects.create', { name: 'Par phases', methodKey: 'builtin.phases' });
    const phase = (await app.call('phases.overview', { projectId: phased.id })).phases[0]!;
    const to = (await app.call('items.availableTransitions', { id: x.id })).find((t) => t.allowed)!.to;
    const seen: ServiceWriteInput[] = [];
    contexts.get('access')!.writes.setAuthorizer((input) => {
      seen.push(input);
      return { allowed: false, message: `Refusé : ${input.method}.` };
    });
    const operation = { kind: 'connector' as const, operationId: 'op-1', accountId: 'compte-1', accountName: 'Camille' };
    const attempts: [string, () => unknown][] = [
      ['projects.create', () => s.projects.create({ name: 'Q', methodKey: 'exemple.simple_pilotage' })],
      ['items.transition', () => s.items.transition({ id: x.id, rev: x.rev, to })],
      ['links.create', () => s.links.create({ projectId: project.id, fromId: w.id, toId: x.id, kind: 'depends_on' })],
      ['links.delete', () => s.links.delete(link.id)],
      ['proposals.create', () => s.proposals.create({ projectId: project.id, sourceKind: 'extension', targetTypeKey: 'action', payload: { title: 'Autre', fields: {} } })],
      // Acceptation par une politique (une décision humaine est refusée dans une opération de service, LP36-1).
      ['proposals.accept', () => s.proposals.applyByPolicy({ id: proposal.id, policyRef: 'Politique du connecteur' })],
      ['baselines.capture', () => s.baselines.capture({ projectId: project.id, label: 'Référence' })],
      ['projects.migrate', () => s.projectMigrations.migrate({ id: project.id, rev: project.rev, toVersion: '9.9.9' })],
      ['projects.revertMigration', () => s.projectMigrations.revert({ id: project.id, rev: project.rev, migrationId: 'inconnue' })],
      ['projects.close', () => s.phases.close({ id: project.id, rev: project.rev, kind: 'approved', comment: 'Bilan' })],
      ['projects.update', () => s.projects.update({ id: project.id, rev: project.rev, name: 'Renommé' })],
      ['items.restore', () => s.items.restore({ id: gone.id, rev: gone.rev })],
    ];
    attempts.push(['phases.plan', () => s.phases.plan({ projectId: phased.id, phaseKey: phase.key, plannedEnd: '2026-12-31' })]);
    attempts.push(['phases.decide', () => s.phases.decide({ projectId: phased.id, rev: phased.rev, phaseKey: phase.key, kind: 'approved' })]);
    for (const [method, attempt] of attempts) {
      expect(() => s.runServiceOperation(operation, attempt as () => void), method).toThrow(`Refusé : ${method}.`);
    }
    expect(() => s.runServiceOperation(operation, () => s.proposals.reject({ id: proposal.id }))).toThrow(/opération de service/);
    // Statuts d'un projet clos puis archivé (état posé directement : la clôture réelle exige ses jalons).
    s.db.run("UPDATE projects SET status = 'closed' WHERE id = ?", project.id);
    const closed = (await app.call('projects.get', { id: project.id })).project;
    expect(() => s.runServiceOperation(operation, () => s.phases.reopen({ id: project.id, rev: closed.rev, reason: 'Motif' }))).toThrow('Refusé : projects.reopen.');
    expect(() => s.runServiceOperation(operation, () => s.phases.archive({ id: project.id, rev: closed.rev }))).toThrow('Refusé : projects.archive.');
    s.db.run("UPDATE projects SET status = 'archived' WHERE id = ?", project.id);
    expect(() => s.runServiceOperation(operation, () => s.phases.unarchive({ id: project.id, rev: closed.rev }))).toThrow('Refusé : projects.unarchive.');
    expect(seen.find((i) => i.method === 'links.delete')!.target).toEqual({ projectId: project.id, typeKey: 'action', objectId: x.id });
    expect(seen.every((i) => i.operation.accountId === 'compte-1')).toBe(true);
    // Rien n'a changé.
    contexts.get('access')!.writes.setAuthorizer(null);
    expect((await app.call('projects.list', {})).map((p) => p.name).sort()).toEqual(['P', 'Par phases']);
    expect((await app.call('items.get', { id: gone.id })).deletedAt).not.toBeNull();
    expect((await app.call('phases.overview', { projectId: phased.id })).phases[0]!.plannedEnd ?? null).toBeNull();
    expect((await app.call('items.get', { id: x.id })).state).toBe(x.state);
    expect(await app.call('links.list', { projectId: project.id })).toHaveLength(1);
    expect((await app.call('proposals.list', { projectId: project.id })).map((p) => p.status)).toEqual(['pending']);
    expect(await app.call('baselines.list', { projectId: project.id })).toHaveLength(0);
  });

  it('import : un refus de la décision d’accès empêche l’annulation du lot, visible avant l’annulation (revue P31-14)', async () => {
    const app = await openApp('a');
    const project = await app.call('projects.create', { name: 'P', methodKey: 'exemple.simple_pilotage' });
    const csv = join(env.root, 'actions.csv');
    writeFileSync(csv, encodeWindows1252('Intitulé;Statut\r\nPremière;À faire\r\n'));
    const preview = await app.call('imports.preview', { target: { projectId: project.id }, sourcePath: csv, typeKey: 'action' });
    const batch = await app.call('imports.execute', { target: { projectId: project.id }, sourcePath: csv, typeKey: 'action', fingerprint: preview.fingerprint });
    expect((await app.call('imports.get', { id: batch.id })).revertible).toEqual({ ok: true, reasons: [] });
    contexts.get('access')!.writes.setAuthorizer((i) => (i.action === 'delete' ? { allowed: false, message: 'Suppression refusée pour ce compte.' } : { allowed: true }));
    const detail = await app.call('imports.get', { id: batch.id });
    expect(detail.revertible.ok).toBe(false);
    expect(detail.revertible.reasons.join(' ')).toContain('Suppression refusée pour ce compte.');
    await expect(app.call('imports.revert', { id: batch.id, reason: 'Essai' })).rejects.toMatchObject({ code: 'CONFLICT' });
    expect(await app.call('items.list', { projectId: project.id })).toHaveLength(1);
  });

  it('import : un refus de la remise en état d’un objet mis à jour est présenté avant l’annulation (N18)', async () => {
    const app = await openApp('a');
    const project = await app.call('projects.create', { name: 'P', methodKey: 'exemple.simple_pilotage' });
    const run = async (name: string, text: string) => {
      const path = join(env.root, name);
      writeFileSync(path, text);
      const preview = await app.call('imports.preview', { target: { projectId: project.id }, sourcePath: path, typeKey: 'action' });
      return app.call('imports.execute', { target: { projectId: project.id }, sourcePath: path, typeKey: 'action', fingerprint: preview.fingerprint });
    };
    await run('lot1.csv', 'Titre;Échéance\nTâche A;20/12/2026\n');
    const lot2 = await run('lot2.csv', 'Titre;Échéance\nTâche A;21/12/2026\n');
    expect(lot2.counts).toMatchObject({ updated: 1, created: 0 });
    contexts.get('access')!.writes.setAuthorizer((i) => (i.action === 'update' ? { allowed: false, message: 'Remise en état refusée.' } : { allowed: true }));
    const detail = await app.call('imports.get', { id: lot2.id });
    expect(detail.revertible.ok).toBe(false);
    expect(detail.revertible.reasons.join(' ')).toContain('Remise en état refusée.');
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
