/**
 * EQUIPE-DROITS, G1b-1 — réception d'un accès personnalisé, sur un poste et un point réels (D-274, décisions (d) et Q1 ;
 * conception `grille-droits-2026-11-27.md` § 3.6). La grille est posée par SQL sur le poste d'origine avant l'archive qui
 * crée le point (rien n'écrit encore une grille : la garde `UNSUPPORTED` reste).
 *
 * Carla tient Alpha (une action, un risque, une réunion) et dépose un contenu d'Alpha au point (l'audio). Paul rejoint
 * l'espace depuis son propre poste avec un accès personnalisé à Alpha :
 * - un sujet sur Aucun (« Risques », « Réunions ») → réception `partial` : son poste ne reçoit ni le risque ni la réunion
 *   (ni dans l'état réduit, ni au tirage), et l'audio d'Alpha répond `404` ;
 * - seize sujets au moins sur Voir → `entire` : Alpha lui est servi en entier, l'audio aussi.
 */
import { createHash } from 'node:crypto';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { MemorySecretStore } from '../../src/backend/app/secrets';
import { accessService } from '../../src/backend/modules/access';
import { BACKEND_MODULES } from '../../src/backend/modules/registry';
import { openPointWorkspace, PointAuthority } from '../../src/backend/sync-server/authority';
import { createSyncServer } from '../../src/backend/sync-server/server';
import { CUSTOM_SHARING_ROLE_ID } from '../../src/core/access';
import { ACCESS_GRID_FORMAT, ACCESS_GRID_LINES, type AccessGrid } from '../../src/core/contracts/api/access';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { withRecommendedRisks } from '../../src/core/risks';
import { testEnv, type TestEnv } from '../helpers/backend';

const BOOT = 'jeton-d-amorcage-du-point-0123456789-abcdef';
const RISK = 'Risque SECRET-RISQUE-G1B';
const MEETING = 'Réunion SECRETE-REUNION-G1B';
const ACTION = 'Action visible de G1b';
const AUDIO = new TextEncoder().encode('RIFF....WAVEfmt audio de la réunion d’Alpha (essai G1b-1)');
const AUDIO_KEY = createHash('sha256').update(AUDIO).digest('hex');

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

function stationApp(name: string): BackendApp {
  return env.makeApp({
    settingsDir: join(env.root, `reglages-${name}`),
    defaultWorkspacesDir: join(env.root, 'espaces'),
    defaultUserName: name,
    secrets: new MemorySecretStore(),
    modules: BACKEND_MODULES,
  });
}

/** Tout le texte de toutes les tables d'un poste (recherche d'un titre qui n'aurait pas dû être reçu). */
function everyRow(x: BackendApp): string {
  const db = x.requireSession().db;
  const tables = db.all<{ name: string }>(`SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name`).map((t) => t.name);
  return tables.map((t) => `${t}:${JSON.stringify(db.all(`SELECT * FROM "${t}"`), (_k, v: unknown) => (v instanceof Uint8Array ? Buffer.from(v).toString('utf8') : v))}`).join('\n');
}

async function world(cells: AccessGrid['cells']) {
  env = testEnv();
  const root = env.root;
  const a = stationApp('Carla');
  await a.call('workspace.create', { directory: join(root, 'espaces', 'A'), name: 'Équipe' });
  const carla = (await a.call('access.enableTeam', { confirm: true, accountName: 'Carla' })).currentAccount!;
  const paul = await a.call('access.createAccount', { name: 'Paul' });
  const draft = await a.call('methods.createDraft', { from: { key: 'builtin.simple', version: '1.3.0' }, key: 'test.g1b', name: 'Méthode de G1b' });
  const definition: MethodDefinition = withRecommendedRisks(draft.definition);
  await a.call('methods.updateDraft', { key: draft.key, version: draft.version, definition });
  await a.call('methods.publish', { key: draft.key, version: draft.version });
  const alpha = await a.call('projects.create', { name: 'Alpha', methodKey: 'test.g1b' });
  await a.call('items.create', { projectId: alpha.id, typeKey: 'action', title: ACTION });
  await a.call('items.create', { projectId: alpha.id, typeKey: 'risque', title: RISK, fields: { probabilite: 'probable', impact: 'fort' } });
  await a.call('items.create', { projectId: alpha.id, typeKey: 'reunion', title: MEETING, fields: { date_reunion: '2026-12-02' } });
  // Grille posée par SQL, puis état d'accès relu (création d'un compte), avant l'archive qui crée le point.
  a.requireSession().db.run(
    `INSERT INTO access_assignments (id, account_id, role_id, scope_kind, project_id, created_at, created_by, grid) VALUES ('grille-paul', ?, ?, 'project', ?, '2026-12-01T00:00:00.000Z', 'essai', ?)`,
    paul.id,
    CUSTOM_SHARING_ROLE_ID,
    alpha.id,
    JSON.stringify({ format: ACCESS_GRID_FORMAT, version: 1, cells } satisfies AccessGrid),
  );
  await a.call('access.createAccount', { name: 'Sonde' });

  const archive = join(root, 'etat-initial.zip');
  await a.call('backup.create', { destination: archive });
  const p = stationApp('Point');
  const pointDir = join(root, 'point');
  await openPointWorkspace(p, pointDir, archive);
  authority = new PointAuthority(p, pointDir);
  server = createSyncServer({ token: BOOT, host: '127.0.0.1', authority });
  await new Promise<void>((r) => server!.listen(0, '127.0.0.1', () => r()));
  const url = `http://127.0.0.1:${(server!.address() as AddressInfo).port}`;
  await a.call('sync.configure', { url, profile: 'poste' });
  const tokenOf = async (accountId: string) => (await a.call('sync.issueAccountToken', { accountId, bootstrapToken: BOOT })).token;
  const tokens = { carla: await tokenOf(carla.id), paul: await tokenOf(paul.id) };
  await a.call('sync.setToken', { token: tokens.carla });
  await a.call('sync.register');
  const content = (token: string, method: 'GET' | 'PUT' | 'HEAD', body?: Uint8Array) =>
    fetch(`${url}/v1/contents/${AUDIO_KEY}?projectId=${alpha.id}`, { method, headers: { authorization: `Bearer ${token}` }, body });
  // Carla, qui écrit dans Alpha, dépose le contenu au point.
  expect((await content(tokens.carla, 'PUT', AUDIO)).status).toBe(200);
  expect((await content(tokens.carla, 'GET')).status).toBe(200);

  const m = stationApp('Paul');
  await m.call('sync.join', { url, profile: 'poste', token: tokens.paul, directory: join(root, 'espaces', 'M') });
  await m.call('access.selectAccount', { accountId: paul.id });
  expect(await m.call('sync.syncNow')).toMatchObject({ ok: true, receivedFailed: 0 });
  const pointAccess = () => accessService(p.requireSession());
  return { a, p, m, carla, paul, alpha, tokens, content, pointAccess };
}

const ALL_VIEW = Object.fromEntries(ACCESS_GRID_LINES.map((l) => [l.key, 'view'])) as AccessGrid['cells'];

describe('G1b-1, un poste et un point réels : réception d’un accès personnalisé', () => {
  it('un sujet sur Aucun (Risques, Réunions) : `partial` au point ; le poste de Paul ne reçoit ni le risque ni la réunion ; l’audio d’Alpha répond 404', async () => {
    const w = await world({ ...ALL_VIEW, risques: 'none', reunions: 'none', enregistrements: 'none' });
    expect(w.pointAccess().accountReach(w.paul.id, w.alpha.id)).toBe('partial');
    expect(w.pointAccess().accountReadsProject(w.paul.id, w.alpha.id)).toBe(false);
    // Témoin : le point détient bien le risque et la réunion, et Carla les lit.
    expect(everyRow(w.p)).toContain('SECRET-RISQUE-G1B');
    expect(everyRow(w.p)).toContain('SECRETE-REUNION-G1B');
    // Poste de Paul : aucune ligne réelle d'Alpha, et nulle part le titre du risque ou de la réunion (état réduit et tirage).
    const db = w.m.requireSession().db;
    expect(db.all('SELECT id FROM projects')).toEqual([]);
    expect(db.all('SELECT id FROM items')).toEqual([]);
    const received = everyRow(w.m);
    expect(received).not.toContain('SECRET-RISQUE-G1B');
    expect(received).not.toContain('SECRETE-REUNION-G1B');
    // Ce qu'il lit lui est remis en copie, en lecture seule : la fiche d'Alpha et son action.
    expect((await w.m.call('projects.list')).map((x) => x.name)).toEqual(['Alpha']);
    expect((await w.m.call('items.list', { projectId: w.alpha.id })).map((i) => i.title)).toEqual([ACTION]);
    // L'audio d'Alpha : inconnu pour Paul, sans rien dire de son existence.
    const audio = await w.content(w.tokens.paul, 'GET');
    expect([audio.status, audio.headers.get('x-pos-error')]).toEqual([404, 'unknown_content']);
    expect((await w.content(w.tokens.paul, 'HEAD')).status).toBe(404);
    // Un second tirage ne change rien.
    expect(await w.m.call('sync.syncNow')).toMatchObject({ ok: true, receivedFailed: 0 });
    expect(everyRow(w.m)).not.toContain('SECRET-RISQUE-G1B');
  }, 180_000);

  it('seize sujets au moins sur Voir : `entire` au point ; Alpha servi en entier au poste de Paul, l’audio aussi', async () => {
    const w = await world(ALL_VIEW);
    expect(w.pointAccess().accountReach(w.paul.id, w.alpha.id)).toBe('entire');
    expect(w.pointAccess().accountReadsProject(w.paul.id, w.alpha.id)).toBe(true);
    const db = w.m.requireSession().db;
    expect(db.all<{ id: string }>('SELECT id FROM projects').map((r) => r.id)).toEqual([w.alpha.id]);
    expect((await w.m.call('items.list', { projectId: w.alpha.id })).map((i) => i.title).sort()).toEqual([ACTION, MEETING, RISK].sort());
    const audio = await w.content(w.tokens.paul, 'GET');
    expect(audio.status).toBe(200);
    expect(Buffer.from(await audio.arrayBuffer()).equals(Buffer.from(AUDIO))).toBe(true);
    // Lecture seule partout : tout est sur Voir.
    await expect(w.m.call('items.create', { projectId: w.alpha.id, typeKey: 'action', title: 'Intruse' })).rejects.toMatchObject({ code: 'FORBIDDEN' });
  }, 180_000);
});
