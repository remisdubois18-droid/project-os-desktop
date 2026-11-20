/**
 * Tranche T1c de la fiche `sync-documents` — dossier de récupération (décision D-SD-9 A du propriétaire : « le travail
 * jamais accepté par le point (accès au projet perdu, écriture refusée) est gardé dans un dossier de récupération propre
 * au poste, présenté à la personne, exportable et effaçable par elle ; rien n'est retiré sans son choix »).
 *
 * Chaîne réelle : deux applications backend, un point réel (`PointAuthority` + serveur HTTP en boucle locale), modules
 * réels. Poste A (Camille, administratrice) ; poste B (Bob : lecture et écriture sur Alpha et sur Beta, attribution de
 * Beta retirable) joint sous son jeton. Certaines écritures du journal sont façonnées (état `local`, `refused`,
 * `interrupted`) quand leur seul état décide (règle de sélection), comme `sync-realign.test.ts`.
 *
 * Essais de la fiche couverts ici : (1), (3), (4), (6), (7), (8), (10), (11), (12), (13), (14), (15), (16), (16b),
 * (16c), (16d), (16e), (17), (18), (18b), (19), (21). Écritures renvoyables (16f à 16i), sortie d'équipe et restaurations
 * (5), (9) : `sync-dossier-recuperation-renvoi.test.ts` ; échec d'écriture du dossier (2) :
 * `sync-dossier-recuperation-echec.test.ts` ; structure de la liste des champs (20) :
 * `recovery-fields-inventory.test.ts` ; garde des écrans (16b-src) : `tests/unit/recovery-fields-ecrans.test.ts`.
 */
import { createHash } from 'node:crypto';
import { existsSync, lstatSync, mkdirSync, readdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { MemorySecretStore } from '../../src/backend/app/secrets';
import { openPointWorkspace, PointAuthority } from '../../src/backend/sync-server/authority';
import { createSyncServer } from '../../src/backend/sync-server/server';
import type { SyncRunResult } from '../../src/core/contracts/api/sync';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { newId } from '../../src/core/domain/ids';
import { withRecommendedDocuments } from '../../src/core/documents/recommended';
import { withRecommendedFinance } from '../../src/core/finance/recommended';
import { simpleMethod } from '../../src/core/methods/builtin';
import { formatHlc, initialHlc } from '../../src/core/sync/hlc';
import { changeKeyOf, declaredFieldsOf, enteredValues, RECOVERY_FIELDS, type RecoveryChange } from '../../src/backend/modules/sync/recovery-fields';
import { testEnv, type TestEnv } from '../helpers/backend';

const BOOT = 'jeton-d-amorcage-du-point-0123456789-abcdef';
const RW = [
  { grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'workspace' } },
  { grant: { kind: 'nature', nature: 'write' }, scope: { kind: 'workspace' } },
] as const;
const RO = [{ grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'workspace' } }] as const;
const PIECE = 'PIECE EN ATTENTE SUR BETA, FAITE SUR B';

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

function app(name: string): BackendApp {
  return env.makeApp({ settingsDir: join(env.root, `reglages-${name}`), defaultWorkspacesDir: join(env.root, 'espaces'), defaultUserName: name, secrets: new MemorySecretStore() });
}

/** Méthode de l'essai : simple, charge (capacités), documents, un rôle de projet (« chef »). */
function method(): MethodDefinition {
  return { ...withRecommendedDocuments(withRecommendedFinance(simpleMethod)), key: 'exemple.recuperation', version: '1.0.0', name: 'Méthode — essai du dossier de récupération', projectRoles: [{ key: 'chef', label: 'Chef de projet' }] };
}

/**
 * A (Camille) : projets Alpha et Beta, un objet par projet, une réunion sur Beta ; sur Beta, titre de l'objet, nom, code et
 * description du projet stockés sans `trim` (écrits comme par un import ou un connecteur). Bob : écriture sur Alpha et
 * sur Beta ; Lou : aucun droit sur Alpha ni sur Beta (compte du même poste B, essais (6) et (18)). Point ouvert sur
 * l'archive de A ; A inscrite ; B joint sous le jeton de Bob, compte Bob choisi. `noBeta` : sans attribution de Beta.
 */
async function chain() {
  env = testEnv();
  const root = env.root;
  const a = app('Camille');
  const wsA = join(root, 'espaces', 'A');
  await a.call('workspace.create', { directory: wsA, name: 'Équipe' });
  await a.call('methods.importDefinition', { definition: method() });
  const alpha = (await a.call('projects.create', { name: 'Alpha', methodKey: 'exemple.recuperation' })).id;
  const beta = (await a.call('projects.create', { name: 'Beta', methodKey: 'exemple.recuperation' })).id;
  const itemA = (await a.call('items.create', { projectId: alpha, typeKey: 'action', title: 'Objet Alpha' })).id;
  const itemB = (await a.call('items.create', { projectId: beta, typeKey: 'action', title: 'Objet Beta' })).id;
  const meetingAlpha = (await a.call('meetings.schedule', { projectId: alpha, title: 'Comité Alpha', date: '2026-10-02' })).meeting.id;
  const meetingBeta = (await a.call('meetings.schedule', { projectId: beta, title: 'Comité Beta', date: '2026-10-02' })).meeting.id;
  // Valeurs du point sans `trim` (import, connecteur) : renvoyées telles quelles par les écrans.
  a.requireSession().db.run(`UPDATE items SET title = '  Titre en place  ' WHERE id = ?`, itemB);
  a.requireSession().db.run(`UPDATE projects SET name = '  Projet en place  ', code = '  CODE-EN-PLACE  ', description = '  Description en place  ' WHERE id = ?`, beta);
  const camille = (await a.call('access.enableTeam', { confirm: true, accountName: 'Camille' })).currentAccount!;
  const bob = await a.call('access.createAccount', { name: 'Bob' });
  const lou = await a.call('access.createAccount', { name: 'Lou' });
  const rw = await a.call('access.createRole', { name: 'Écriture', permissions: [...RW] });
  const ro = await a.call('access.createRole', { name: 'Lecture', permissions: [...RO] });
  const assignAlpha = await a.call('access.assign', { accountId: bob.id, roleId: rw.id, scope: { kind: 'project', projectId: alpha } });
  const assignBeta = await a.call('access.assign', { accountId: bob.id, roleId: rw.id, scope: { kind: 'project', projectId: beta } });
  const archive = join(root, 'etat-initial.zip');
  await a.call('backup.create', { destination: archive });
  const p = app('Point');
  const pointDir = join(root, 'point');
  await openPointWorkspace(p, pointDir, archive);
  authority = new PointAuthority(p, pointDir);
  server = createSyncServer({ token: BOOT, host: '127.0.0.1', authority });
  server.keepAliveTimeout = 120_000;
  await new Promise<void>((r) => server!.listen(0, '127.0.0.1', () => r()));
  const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  await a.call('sync.configure', { url, profile: 'poste' });
  await a.call('sync.setToken', { token: (await a.call('sync.issueAccountToken', { accountId: camille.id, bootstrapToken: BOOT })).token });
  await a.call('sync.register');
  const b = app('Bob');
  const wsB = join(root, 'espaces', 'B');
  await b.call('sync.join', { url, profile: 'poste', token: (await a.call('sync.issueAccountToken', { accountId: bob.id, bootstrapToken: BOOT })).token, directory: wsB });
  await b.call('access.selectAccount', { accountId: bob.id });
  expect(await b.call('sync.syncNow')).toMatchObject({ ok: true });
  return { root, url, a, wsA, b, wsB, p, pointDir, alpha, beta, itemA, itemB, meetingAlpha, meetingBeta, camille, bob, lou, rw, ro, assignAlpha, assignBeta };
}
type Chain = Awaited<ReturnType<typeof chain>>;

/** Retrait de l'attribution de Beta à Bob, au point. */
async function loseBeta(s: Chain): Promise<void> {
  await s.a.call('access.unassign', { id: s.assignBeta.id });
  expect(await s.a.call('sync.syncNow')).toMatchObject({ ok: true });
}

interface Row {
  id: string;
  kind: string;
  account_id: string | null;
  origin_project_id: string | null;
  entity_kind: string | null;
  entity_id: string | null;
  label: string;
  payload: string | null;
  size: number | null;
  sha256: string | null;
  file_path: string | null;
  reason: string | null;
  origin_operation_id: string;
  item_key: string;
  erased_at: string | null;
  outcome: string | null;
}
const rowsOf = (x: BackendApp): Row[] => x.requireSession().db.all<Row>(`SELECT * FROM sync_recovery_items ORDER BY created_at, id`);
const payloadOf = (r: Row) => JSON.parse(r.payload!) as { method: string; values: Record<string, unknown>; files?: string[]; at: string };
const opOf = (x: BackendApp, method: string) => x.requireSession().db.all<{ id: string; state: string; reason: string | null }>(`SELECT id, state, reason FROM sync_ops WHERE method = ? ORDER BY local_seq`, method);
const entryOf = (x: BackendApp, opId: string, kind = 'operation') => rowsOf(x).find((r) => r.origin_operation_id === opId && r.kind === kind);
const sha = (b: Buffer | string) => createHash('sha256').update(b).digest('hex');
/** Tout le texte gardé par le dossier (lignes, `payload`, fichiers), pour les recherches « nulle part ». */
function everything(x: BackendApp, dir: string): string {
  const parts = rowsOf(x).map((r) => JSON.stringify(r));
  const walk = (d: string) => {
    if (!existsSync(d)) return;
    for (const n of readdirSync(d, { withFileTypes: true })) {
      if (n.isDirectory()) walk(join(d, n.name));
      else parts.push(readFileSync(join(d, n.name)).toString('utf8'));
    }
  };
  walk(join(dir, 'files', 'recovery'));
  return parts.join('\n');
}

function craftOp(
  x: BackendApp,
  op: { method: string; params: unknown; accountId: string; accountName: string; state: string; reason?: string | null; transactions?: number; createdIds?: string[]; changes?: unknown; error?: unknown },
): string {
  const id = newId();
  x.requireSession().db.run(
    `INSERT INTO sync_ops (id, method, params, created_ids, base_revs, account_id, account_name, at, hlc, node, state, reason, transactions, error, changes, updated_at) VALUES (?, ?, ?, ?, '{}', ?, ?, ?, ?, 'noeud-ancien', ?, ?, ?, ?, ?, ?)`,
    id,
    op.method,
    JSON.stringify(op.params),
    JSON.stringify(op.createdIds ?? []),
    op.accountId,
    op.accountName,
    new Date().toISOString(),
    formatHlc(initialHlc('noeud-ancien')),
    op.state,
    op.reason ?? null,
    op.transactions ?? 1,
    op.error === undefined ? null : JSON.stringify(op.error),
    op.changes === undefined ? null : JSON.stringify(op.changes),
    new Date().toISOString(),
  );
  return id;
}

/** Noms de tous les fichiers et dossiers sous `dir` (aucune écriture dans l'espace par un export refusé). */
function walkNames(dir: string): string[] {
  const out: string[] = [];
  const walk = (d: string) => {
    for (const n of readdirSync(d, { withFileTypes: true })) {
      out.push(join(d, n.name));
      if (n.isDirectory()) walk(join(d, n.name));
    }
  };
  walk(dir);
  return out.sort();
}

const realigned = (x: BackendApp) => JSON.parse(x.requireSession().db.get<{ data: string }>(`SELECT data FROM events WHERE action = 'sync.realigned' ORDER BY seq DESC LIMIT 1`)!.data) as Record<string, unknown>;

describe('T1c — dossier de récupération : contenus, écritures sans fichier, actions de la personne', () => {
  it('(1) (3) (4) (8) (12) pièce jointe en attente d’un projet perdu : gardée au dossier (plus comptée retirée), exportée à l’identique, effacée par la personne seule', async () => {
    const s = await chain();
    const src = join(s.root, 'piece-b.txt');
    writeFileSync(src, PIECE);
    const piece = await s.b.call('meetings.addAttachment', { meetingId: s.meetingBeta, sourcePath: src });
    const created = await s.b.call('items.create', { projectId: s.beta, typeKey: 'action', title: 'Créé sur B' });
    await loseBeta(s);
    // (8) Q-5 : tant que le poste ne s'est pas reconnecté, rien n'est versé ni retiré.
    expect(rowsOf(s.b)).toEqual([]);
    expect(existsSync(join(s.wsB, 'files', '.contents', piece.sha256))).toBe(true);

    const res = await s.b.call('sync.syncNow');
    expect(res).toMatchObject({ ok: true, realigned: true });
    // (1) Contenu dans le dossier, octets et empreinte égaux ; plus de `contentsUnsentDropped` (compté retiré à la tête).
    const contents = rowsOf(s.b).filter((r) => r.kind === 'contents');
    // Projet d'origine : `projectId` épinglé aux paramètres de la pièce (projet de la réunion), jamais son nom.
    expect(contents.map((r) => [r.item_key, r.sha256, r.account_id, r.origin_project_id])).toEqual([[piece.sha256, piece.sha256, s.bob.id, s.beta]]);
    const kept = readFileSync(join(s.wsB, ...contents[0]!.file_path!.split('/')));
    expect(sha(kept)).toBe(piece.sha256);
    expect(existsSync(join(s.wsB, 'files', '.contents', piece.sha256))).toBe(false);
    const trace = realigned(s.b);
    expect(trace).not.toHaveProperty('contentsUnsentDropped');
    expect(trace).toMatchObject({ recoveredByKind: { contents: 1 } });
    // (12) Bilan juste : le nombre dit est celui des entrées versées par ce réalignement.
    const rows = rowsOf(s.b);
    expect(res.recovered).toBe(rows.length);
    expect(rows.length).toBeGreaterThan(1);
    expect(res.message).toMatch(new RegExp(`${rows.length} éléments de votre travail non retenus, gardés dans le dossier de récupération`));
    expect(trace).toMatchObject({ recovered: rows.length });

    // Écriture sans fichier du même projet perdu : entrée `operation` lisible, la valeur saisie gardée.
    const op = opOf(s.b, 'items.create').at(-1)!;
    expect(JSON.parse(created.id ? JSON.stringify(created.id) : '""')).toBe(created.id);
    expect(payloadOf(entryOf(s.b, op.id)!).values).toEqual({ title: 'Créé sur B' });

    // (3) Exporter : octets égaux, empreinte égale ; JSON lisible pour une écriture.
    const out = join(s.root, 'export');
    mkdirSync(out);
    const exported = await s.b.call('sync.recoveryExport', { ids: [contents[0]!.id, entryOf(s.b, op.id)!.id], destination: out });
    expect(exported.files).toHaveLength(2);
    expect(sha(readFileSync(exported.files[0]!))).toBe(piece.sha256);
    expect(exported.files[0]!.endsWith('piece-b.txt')).toBe(true);
    const json = JSON.parse(readFileSync(exported.files[1]!, 'utf8')) as { kind: string; payload: { values: Record<string, unknown> } };
    expect(json).toMatchObject({ kind: 'operation', payload: { values: { title: 'Créé sur B' } } });
    // Consulter et exporter ne retirent rien.
    expect((await s.b.call('sync.recoveryOpen', { id: contents[0]!.id })).absolutePath).toBeTruthy();
    expect(rowsOf(s.b).filter((r) => r.erased_at === null)).toHaveLength(rows.length);
    expect(existsSync(join(s.wsB, ...contents[0]!.file_path!.split('/')))).toBe(true);

    // (4) Effacer : octets et `payload` retirés, ligne vide gardée ; seule action qui retire.
    await expect(s.b.call('sync.recoveryErase', { ids: [contents[0]!.id], confirm: true })).resolves.toEqual({ erased: 1 });
    const erased = rowsOf(s.b).find((r) => r.id === contents[0]!.id)!;
    expect(erased).toMatchObject({ payload: null, file_path: null, sha256: null, item_key: piece.sha256 });
    expect(erased.erased_at).not.toBeNull();
    expect(existsSync(join(s.wsB, 'files', 'recovery', erased.id))).toBe(false);
    expect((await s.b.call('sync.recoveryList')).items.map((i) => i.id)).not.toContain(erased.id);
    await expect(s.b.call('sync.recoveryOpen', { id: erased.id })).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });

  it('(7) (11) un autre poste et le point ne lisent ni ne reçoivent rien du dossier ; état initial et `sync.join` sans le dossier', async () => {
    const s = await chain();
    const src = join(s.root, 'piece-b.txt');
    writeFileSync(src, PIECE);
    const piece = await s.b.call('meetings.addAttachment', { meetingId: s.meetingBeta, sourcePath: src });
    await loseBeta(s);
    expect(await s.b.call('sync.syncNow')).toMatchObject({ ok: true, realigned: true });
    expect(rowsOf(s.b).length).toBeGreaterThan(0);
    expect(await s.b.call('sync.syncNow')).toMatchObject({ ok: true });
    // (7) Le contenu n'a jamais été déposé : le point ne le sert pas (404), A ne le reçoit pas.
    await expect(s.a.call('sync.fetchContent', { sha256: piece.sha256, size: PIECE.length })).rejects.toBeTruthy();
    expect(await s.a.call('sync.syncNow')).toMatchObject({ ok: true });
    for (const [x, dir] of [
      [s.a, s.wsA],
      [s.p, s.pointDir],
    ] as const) {
      expect(x.requireSession().db.get<{ n: number }>(`SELECT COUNT(*) AS n FROM sync_recovery_items`)!.n).toBe(0);
      expect(existsSync(join(dir, 'files', 'recovery'))).toBe(false);
    }

    // (11) Passage en équipe : un espace qui garde des entrées (lignes et fichiers) — ni l'état initial du point, ni
    // l'espace rejoint par `sync.join` ne les portent (rouge si la table ou le dossier n'est pas déclaré propre au poste).
    const c = app('Chloé');
    const wsC = join(s.root, 'espaces', 'C');
    await c.call('workspace.create', { directory: wsC, name: 'Autre équipe' });
    c.requireSession().db.run(
      `INSERT INTO sync_recovery_items (id, kind, account_id, label, payload, origin_operation_id, item_key, created_at, file_path) VALUES ('entree-temoin', 'operation', 'x', 'Témoin', '{"values":{"title":"SAISIE TEMOIN"}}', 'op-temoin', 'operation', 't', 'files/recovery/entree-temoin')`,
    );
    mkdirSync(join(wsC, 'files', 'recovery', 'entree-temoin'), { recursive: true });
    writeFileSync(join(wsC, 'files', 'recovery', 'entree-temoin', 'saisie.json'), 'SAISIE TEMOIN');
    const chloe = (await c.call('access.enableTeam', { confirm: true, accountName: 'Chloé' })).currentAccount!;
    const archive = join(s.root, 'etat-initial-c.zip');
    await c.call('backup.create', { destination: archive });
    const p2 = app('Point2');
    const point2 = join(s.root, 'point2');
    await openPointWorkspace(p2, point2, archive);
    expect(p2.requireSession().db.get<{ n: number }>(`SELECT COUNT(*) AS n FROM sync_recovery_items`)!.n).toBe(0);
    expect(existsSync(join(point2, 'files', 'recovery'))).toBe(false);
    const authority2 = new PointAuthority(p2, point2);
    const server2 = createSyncServer({ token: BOOT, host: '127.0.0.1', authority: authority2 });
    await new Promise<void>((r) => server2.listen(0, '127.0.0.1', () => r()));
    try {
      const url2 = `http://127.0.0.1:${(server2.address() as AddressInfo).port}`;
      await c.call('sync.configure', { url: url2, profile: 'poste' });
      await c.call('sync.setToken', { token: (await c.call('sync.issueAccountToken', { accountId: chloe.id, bootstrapToken: BOOT })).token });
      await c.call('sync.register');
      const d = app('Dora');
      const wsD = join(s.root, 'espaces', 'D');
      await d.call('sync.join', { url: url2, profile: 'poste', token: (await c.call('sync.issueAccountToken', { accountId: chloe.id, bootstrapToken: BOOT })).token, directory: wsD });
      expect(d.requireSession().db.get<{ n: number }>(`SELECT COUNT(*) AS n FROM sync_recovery_items`)!.n).toBe(0);
      expect(existsSync(join(wsD, 'files', 'recovery'))).toBe(false);
      // Le poste d'origine garde les siennes.
      expect(c.requireSession().db.get<{ n: number }>(`SELECT COUNT(*) AS n FROM sync_recovery_items`)!.n).toBe(1);
    } finally {
      server2.closeAllConnections?.();
      await new Promise<void>((r) => server2.close(() => r()));
      authority2.close();
    }
  });

  it('(10) mode individuel inchangé : dossier vide, aucune écriture journalisée', async () => {
    env = testEnv();
    const x = app('Seule');
    await x.call('workspace.create', { directory: join(env.root, 'espaces', 'I'), name: 'Individuel' });
    const pid = (await x.call('projects.create', { name: 'Solo', methodKey: 'builtin.simple' })).id;
    await x.call('items.create', { projectId: pid, typeKey: 'action', title: 'Seul' });
    expect(await x.call('sync.recoveryList')).toEqual({ items: [], totalBytes: 0 });
    expect(x.requireSession().db.get<{ n: number }>(`SELECT COUNT(*) AS n FROM sync_ops`)!.n).toBe(0);
  });

  it('(13) travail sans fichier d’un projet perdu (objet créé, réunion, capacité, rôle) : une entrée par écriture, avec les valeurs saisies', async () => {
    const s = await chain();
    await s.b.call('items.create', { projectId: s.beta, typeKey: 'action', title: 'Objet créé sur B', fields: { responsable: 'Noé' } });
    await s.b.call('meetings.schedule', { projectId: s.beta, title: 'Réunion de B', date: '2026-10-21' });
    await s.b.call('finance.setCapacity', { projectId: s.beta, resource: 'Claire', capacity: 3 });
    await s.b.call('phases.assignRole', { projectId: s.beta, roleKey: 'chef', person: ' Zoé ' });
    await loseBeta(s);
    expect(await s.b.call('sync.syncNow')).toMatchObject({ ok: true, realigned: true });
    const values = (m: string) => payloadOf(entryOf(s.b, opOf(s.b, m).at(-1)!.id)!).values;
    expect(values('items.create')).toEqual({ title: 'Objet créé sur B', 'fields.responsable': 'Noé' });
    expect(values('meetings.schedule')).toEqual({ title: 'Réunion de B', date: '2026-10-21' });
    expect(values('finance.setCapacity')).toEqual({ capacity: 3 });
    // Rôle : la personne saisie, lue à la clé `roles.<roleKey>` (rouge si la clé n'est pas paramétrée).
    expect(values('phases.assignRole')).toEqual({ 'roles.chef': 'Zoé' });
    // Une entrée par écriture, du compte auteur, projet d'origine Beta, libellé du catalogue ; lisible en texte.
    const ops = rowsOf(s.b).filter((r) => r.kind === 'operation');
    expect(ops.map((r) => payloadOf(r).method).sort()).toEqual(['finance.setCapacity', 'items.create', 'meetings.schedule', 'phases.assignRole']);
    for (const r of ops) expect(r).toMatchObject({ account_id: s.bob.id, origin_project_id: s.beta });
    const opened = await s.b.call('sync.recoveryOpen', { id: ops.find((r) => payloadOf(r).method === 'phases.assignRole')!.id });
    expect(opened.text).toContain('roles.chef : Zoé');
    expect(opened.text).toContain('projet dont l’accès a été retiré');
  });

  it('(3 ter) export d’une écriture dont le dossier gardé contient un lien (minor 2 de la seconde relecture) : refus avant toute écriture, destination vide', async () => {
    const s = await chain();
    const src = join(s.root, 'doc-b.txt');
    writeFileSync(src, 'DOCUMENT FAIT SUR B');
    await s.b.call('documents.importFile', { projectId: s.beta, typeKey: 'document', sourcePath: src, title: 'Document de B' });
    await loseBeta(s);
    expect(await s.b.call('sync.syncNow')).toMatchObject({ ok: true, realigned: true });
    const entry = rowsOf(s.b).find((r) => r.kind === 'operation' && r.file_path)!;
    expect(entry).toBeTruthy();
    const kept = join(s.wsB, ...entry.file_path!.split('/'));
    writeFileSync(join(s.root, 'secret.txt'), 'SECRET HORS DOSSIER');
    symlinkSync(join(s.root, 'secret.txt'), join(kept, 'lien'));
    const out = join(s.root, 'export-3ter');
    mkdirSync(out);
    // Le JSON de l'entrée passerait en premier : rouge si le lien n'est vu qu'à la copie du dossier (écriture partielle).
    await expect(s.b.call('sync.recoveryExport', { ids: [entry.id], destination: out })).rejects.toMatchObject({ code: 'CONFLICT' });
    expect(readdirSync(out)).toEqual([]);
  });

  it('(13 bis) textes saisis des réunions d’un projet perdu (majeur 2 de la relecture) : notes générales et notes d’un point gardées, jamais une valeur en place renvoyée telle quelle', async () => {
    const s = await chain();
    const point = await s.a.call('meetings.addAgendaPoint', { meetingId: s.meetingBeta, title: 'Point de Beta' });
    const point2 = await s.a.call('meetings.addAgendaPoint', { meetingId: s.meetingBeta, title: 'Autre point de Beta' });
    expect(await s.a.call('sync.syncNow')).toMatchObject({ ok: true });
    expect(await s.b.call('sync.syncNow')).toMatchObject({ ok: true });
    // Écrans réels : `SessionPanel.tsx` (`updateNotes` : `meetingId`, `generalNotes` ; `updateAgendaPoint` : `id`, `notes`).
    await s.b.call('meetings.updateNotes', { meetingId: s.meetingBeta, generalNotes: 'NOTES GENERALES SAISIES SUR B' });
    await s.b.call('meetings.updateAgendaPoint', { id: point.id, notes: 'NOTES DU POINT SAISIES SUR B' });
    // Appel qui renvoie le titre en place avec les notes : seules les notes sont une saisie (S2 des conflits : une clé par champ
    // changé) ; le titre en place n'est pas versé.
    await s.b.call('meetings.updateAgendaPoint', { id: point2.id, title: 'Autre point de Beta', notes: 'NOTES MELEES AU TITRE EN PLACE' });
    // Titre seul changé (`PreparationPanel.tsx`) : versé, normalisé comme la méthode l'écrit.
    await s.b.call('meetings.updateAgendaPoint', { id: point2.id, title: '  Titre du point renommé sur B  ' });
    await loseBeta(s);
    expect(await s.b.call('sync.syncNow')).toMatchObject({ ok: true, realigned: true });
    const notesOp = opOf(s.b, 'meetings.updateNotes').at(-1)!;
    const updates = opOf(s.b, 'meetings.updateAgendaPoint');
    expect(updates).toHaveLength(3);
    expect(payloadOf(entryOf(s.b, notesOp.id)!).values).toEqual({ generalNotes: 'NOTES GENERALES SAISIES SUR B' });
    expect(payloadOf(entryOf(s.b, updates[0]!.id)!).values).toEqual({ [`agenda.${point.id}.notes`]: 'NOTES DU POINT SAISIES SUR B' });
    expect(payloadOf(entryOf(s.b, updates[1]!.id)!).values).toEqual({ [`agenda.${point2.id}.notes`]: 'NOTES MELEES AU TITRE EN PLACE' });
    expect(payloadOf(entryOf(s.b, updates[2]!.id)!).values).toEqual({ [`agenda.${point2.id}.title`]: 'Titre du point renommé sur B' });
    const opened = await s.b.call('sync.recoveryOpen', { id: entryOf(s.b, notesOp.id)!.id });
    expect(opened.text).toContain('generalNotes : NOTES GENERALES SAISIES SUR B');
    const all = everything(s.b, s.wsB);
    expect(all).not.toContain('Autre point de Beta'); // le titre en place, lui, n'est jamais versé
  });

  it('(13 ter) date prévue d’un jalon (`phases.plan`) d’un projet perdu : la date saisie est gardée (majeur 1 de la relecture : clé `phases.<phase>.plannedEnd`)', async () => {
    const s = await chain();
    const delta = (await s.a.call('projects.create', { name: 'Delta', methodKey: 'builtin.phases' })).id;
    const assignDelta = await s.a.call('access.assign', { accountId: s.bob.id, roleId: s.rw.id, scope: { kind: 'project', projectId: delta } });
    expect(await s.a.call('sync.syncNow')).toMatchObject({ ok: true });
    expect(await s.b.call('sync.syncNow')).toMatchObject({ ok: true });
    const phase = (await s.b.call('phases.overview', { projectId: delta })).phases[0]!.key;
    await s.b.call('phases.plan', { projectId: delta, phaseKey: phase, plannedEnd: '2026-12-24' });
    const op = opOf(s.b, 'phases.plan').at(-1)!;
    await s.a.call('access.unassign', { id: assignDelta.id });
    expect(await s.a.call('sync.syncNow')).toMatchObject({ ok: true });
    expect(await s.b.call('sync.syncNow')).toMatchObject({ ok: true, realigned: true });
    const entry = entryOf(s.b, op.id)!;
    expect(entry).toMatchObject({ origin_project_id: delta });
    expect(payloadOf(entry).values).toEqual({ [`phases.${phase}.plannedEnd`]: '2026-12-24' });
  });

  it('(3 bis) export : règle commune des exports (majeur 4 de la relecture, R-41) — jamais dans l’espace, chemin complet, lien pendant jamais suivi, lien gardé jamais exporté', async () => {
    const s = await chain();
    await s.b.call('items.create', { projectId: s.beta, typeKey: 'action', title: 'Créé sur B' });
    const src = join(s.root, 'piece-b.txt');
    writeFileSync(src, PIECE);
    const piece = await s.b.call('meetings.addAttachment', { meetingId: s.meetingBeta, sourcePath: src });
    await loseBeta(s);
    expect(await s.b.call('sync.syncNow')).toMatchObject({ ok: true, realigned: true });
    const ids = rowsOf(s.b).map((r) => r.id);
    const tree = () => JSON.stringify(walkNames(s.wsB));
    const before = tree();
    // Dans le dossier de l'espace (ou dessous) : refusé, rien n'est écrit.
    for (const inside of [s.wsB, join(s.wsB, 'files')]) {
      await expect(s.b.call('sync.recoveryExport', { ids, destination: inside })).rejects.toMatchObject({ code: 'VALIDATION' });
    }
    // À travers un lien vers l'espace : chemin réel, refusé aussi ; chemin relatif refusé.
    const link = join(s.root, 'lien-vers-espace');
    symlinkSync(s.wsB, link);
    await expect(s.b.call('sync.recoveryExport', { ids, destination: link })).rejects.toMatchObject({ code: 'VALIDATION' });
    await expect(s.b.call('sync.recoveryExport', { ids, destination: 'export-relatif' })).rejects.toMatchObject({ code: 'VALIDATION' });
    expect(tree()).toBe(before);
    // Lien symbolique pendant au nom du fichier exporté : jamais suivi ; le fichier prend un nom libre.
    const out = join(s.root, 'export');
    mkdirSync(out);
    const elsewhere = join(s.root, 'ailleurs');
    mkdirSync(elsewhere);
    symlinkSync(join(elsewhere, 'cible.txt'), join(out, 'piece-b.txt'));
    const contents = rowsOf(s.b).find((r) => r.kind === 'contents')!;
    const exported = await s.b.call('sync.recoveryExport', { ids: [contents.id], destination: out });
    expect(existsSync(join(elsewhere, 'cible.txt'))).toBe(false);
    expect(lstatSync(join(out, 'piece-b.txt')).isSymbolicLink()).toBe(true);
    expect(exported.files).toEqual([join(out, 'piece-b (2).txt')]);
    expect(sha(readFileSync(exported.files[0]!))).toBe(piece.sha256);
    // Export répété : un autre nom, aucun fichier remplacé.
    expect((await s.b.call('sync.recoveryExport', { ids: [contents.id], destination: out })).files).toEqual([join(out, 'piece-b (3).txt')]);
    expect(sha(readFileSync(join(out, 'piece-b (2).txt')))).toBe(piece.sha256);
    // Un lien à la place du fichier gardé : refusé, rien n'est écrit (jamais suivi hors du dossier).
    const kept = join(s.wsB, ...contents.file_path!.split('/'));
    rmSync(kept, { force: true });
    writeFileSync(join(elsewhere, 'secret.txt'), 'FICHIER HORS DU DOSSIER');
    symlinkSync(join(elsewhere, 'secret.txt'), kept);
    const out2 = join(s.root, 'export-2');
    mkdirSync(out2);
    await expect(s.b.call('sync.recoveryExport', { ids: [contents.id], destination: out2 })).rejects.toMatchObject({ code: 'CONFLICT' });
    expect(readdirSync(out2)).toEqual([]);
  });
});

/** B écrit une valeur sur l'objet d'Alpha (hors ligne) ; A, avant, en écrit une autre : conflit « même champ » sur B. */
async function conflictOnAlpha(s: Chain): Promise<string> {
  const rev = s.b.requireSession().db.get<{ rev: number }>('SELECT rev FROM items WHERE id = ?', s.itemA)!.rev;
  await s.a.call('items.update', { id: s.itemA, rev, title: 'Valeur du point' });
  expect(await s.a.call('sync.syncNow')).toMatchObject({ ok: true });
  await s.b.call('items.update', { id: s.itemA, rev, title: 'Valeur de B' });
  return opOf(s.b, 'items.update').at(-1)!.id;
}

/**
 * Projet Gamma servi à B puis attribué à Bob (portée élargie : réalignement de B), puis retiré (réalignement) ; Beta reste
 * perdu. Rend la fonction qui retire Gamma.
 */
async function gainGamma(s: Chain): Promise<{ lose: () => Promise<void>; result: SyncRunResult }> {
  const gamma = (await s.a.call('projects.create', { name: 'Gamma', methodKey: 'exemple.recuperation' })).id;
  expect(await s.a.call('sync.syncNow')).toMatchObject({ ok: true });
  expect(await s.b.call('sync.syncNow')).toMatchObject({ ok: true });
  const assign = await s.a.call('access.assign', { accountId: s.bob.id, roleId: s.rw.id, scope: { kind: 'project', projectId: gamma } });
  expect(await s.a.call('sync.syncNow')).toMatchObject({ ok: true });
  const result = await s.b.call('sync.syncNow');
  return {
    result,
    lose: async () => {
      await s.a.call('access.unassign', { id: assign.id });
      expect(await s.a.call('sync.syncNow')).toMatchObject({ ok: true });
    },
  };
}

describe('T1c — valeurs gardées et champs réellement saisis', () => {
  const titles = (s: Chain) => [s.a, s.b, s.p].map((x) => x.requireSession().db.get<{ title: string }>('SELECT title FROM items WHERE id = ?', s.itemA)!.title);

  it('(14) (16) conflit « même champ » ouvert d’un projet gardé puis réalignement : valeur du poste au dossier, celle du point rétablie, conflit `realigned`, aucune valeur du point au dossier ; refus sans conflit : entrée `operation`', async () => {
    const s = await chain();
    const opId = await conflictOnAlpha(s);
    // Écriture refusée sans conflit (module avant T0r) sur Alpha, gardée au journal.
    const refused = craftOp(s.b, { method: 'meetings.addAgendaPoint', params: { meetingId: s.meetingAlpha, title: 'Point refusé par le point' }, accountId: s.bob.id, accountName: 'Bob', state: 'refused', createdIds: ['point-refuse'], error: { code: 'FORBIDDEN', message: 'Écriture refusée (message du point Alpha secret)' } });
    await loseBeta(s);
    const res = await s.b.call('sync.syncNow');
    expect(res).toMatchObject({ ok: true, realigned: true });
    const kept = entryOf(s.b, opId, 'refused-value')!;
    expect(kept).toMatchObject({ account_id: s.bob.id, origin_project_id: s.alpha, entity_kind: 'item', entity_id: s.itemA, reason: 'refused-value' });
    expect(payloadOf(kept).values).toEqual({ title: 'Valeur de B' });
    // Valeur du point rétablie, trois espaces identiques ; conflit marqué `realigned` avec son entrée.
    expect(titles(s)).toEqual(['Valeur du point', 'Valeur du point', 'Valeur du point']);
    expect(await s.b.call('sync.conflicts')).toEqual([]);
    const resolved = (await s.b.call('sync.conflicts', { state: 'resolved' })).find((c) => c.opId === opId)!;
    expect(resolved).toMatchObject({ resolution: 'realigned', recoveryItemId: kept.id });
    // Une seule entrée pour cette écriture (pas d'entrée `operation` en plus).
    expect(entryOf(s.b, opId, 'operation')).toBeUndefined();
    // (16) Aucune valeur du point (`theirs`) au dossier, ni le message du refus du point.
    expect(everything(s.b, s.wsB)).not.toContain('Valeur du point');
    expect(everything(s.b, s.wsB)).not.toContain('message du point Alpha secret');
    expect(payloadOf(entryOf(s.b, refused)!).values).toEqual({ title: 'Point refusé par le point' });
    expect(entryOf(s.b, refused)!.reason).toBe('refused');
  });

  it('(15) même conflit après « prendre acte » : valeur du poste au dossier, conflit `realigned`', async () => {
    const s = await chain();
    const opId = await conflictOnAlpha(s);
    expect(await s.b.call('sync.syncNow')).toMatchObject({ ok: true });
    const open = (await s.b.call('sync.conflicts')).find((c) => c.opId === opId)!;
    await s.b.call('sync.resolveConflict', { id: open.id, choice: 'acknowledge' });
    expect(rowsOf(s.b)).toEqual([]);
    await loseBeta(s);
    expect(await s.b.call('sync.syncNow')).toMatchObject({ ok: true, realigned: true });
    expect(payloadOf(entryOf(s.b, opId, 'refused-value')!).values).toEqual({ title: 'Valeur de B' });
    expect((await s.b.call('sync.conflicts', { state: 'resolved' })).find((c) => c.id === open.id)).toMatchObject({ resolution: 'realigned' });
    expect(titles(s)).toEqual(['Valeur du point', 'Valeur du point', 'Valeur du point']);
  });

  it('(17 bis) conflit gardé par sa valeur, puis deux réalignements (bloquant 1 de la relecture) : une seule entrée pour l’écriture ; après effacement, rien n’est versé de nouveau', async () => {
    const s = await chain();
    const opId = await conflictOnAlpha(s);
    await loseBeta(s);
    expect(await s.b.call('sync.syncNow')).toMatchObject({ ok: true, realigned: true });
    const forOp = () => rowsOf(s.b).filter((r) => r.origin_operation_id === opId);
    const first = forOp();
    expect(first.map((r) => r.kind)).toEqual(['refused-value']);
    expect(opOf(s.b, 'items.update').find((o) => o.id === opId)).toMatchObject({ state: 'refused' });
    // Second réalignement (Gamma attribué) : aucune seconde entrée (le conflit est déjà `realigned`).
    const gamma = await gainGamma(s);
    expect(gamma.result).toMatchObject({ ok: true, realigned: true, recovered: 0 });
    expect(forOp()).toEqual(first);
    // La personne efface la valeur gardée, puis un troisième réalignement (Gamma retiré) : rien n'est versé de nouveau.
    await s.b.call('sync.recoveryErase', { ids: [first[0]!.id], confirm: true });
    await gamma.lose();
    expect(await s.b.call('sync.syncNow')).toMatchObject({ ok: true, realigned: true, recovered: 0 });
    const after = forOp();
    expect(after.map((r) => [r.id, r.kind])).toEqual([[first[0]!.id, 'refused-value']]);
    expect(after[0]!.erased_at).not.toBeNull();
    expect((await s.b.call('sync.recoveryList')).items).toEqual([]);
  });

  it('(17 ter) écriture gardée d’abord par une entrée `operation` (valeur servie égale à la sienne), puis valeur du point changée et second réalignement (minor 1 de la seconde relecture) : une seule entrée ; après effacement, rien n’est versé de nouveau', async () => {
    for (const erase of [false, true]) {
      const s = await chain();
      const opId = await conflictOnAlpha(s);
      await s.b.call('sync.syncNow');
      // L'équipe adopte la valeur refusée de B : au premier réalignement, la valeur servie égale `mine` (aucune valeur
      // gardée), l'écriture `refused` reçoit son entrée `operation`.
      await s.a.call('items.update', { id: s.itemA, rev: (await s.a.call('items.get', { id: s.itemA })).rev, title: 'Valeur de B' });
      expect(await s.a.call('sync.syncNow')).toMatchObject({ ok: true });
      await loseBeta(s);
      expect(await s.b.call('sync.syncNow')).toMatchObject({ ok: true, realigned: true });
      const first = rowsOf(s.b).filter((r) => r.origin_operation_id === opId);
      expect(first.map((r) => r.kind)).toEqual(['operation']);
      if (erase) await s.b.call('sync.recoveryErase', { ids: [first[0]!.id], confirm: true });
      // L'équipe change la valeur, puis second réalignement : la valeur du poste diffère de nouveau de l'état servi.
      await s.a.call('items.update', { id: s.itemA, rev: (await s.a.call('items.get', { id: s.itemA })).rev, title: 'Troisième valeur' });
      expect(await s.a.call('sync.syncNow')).toMatchObject({ ok: true });
      const gamma = await gainGamma(s);
      expect(gamma.result).toMatchObject({ ok: true, realigned: true, recovered: 0 });
      const after = rowsOf(s.b).filter((r) => r.origin_operation_id === opId);
      expect(after.map((r) => [r.id, r.kind]), erase ? 'entrée effacée' : 'entrée présente').toEqual([[first[0]!.id, 'operation']]);
      expect(after[0]!.erased_at !== null).toBe(erase);
      expect((await s.b.call('sync.recoveryList')).items.filter((i) => i.id !== first[0]!.id && i.label === first[0]!.label)).toEqual([]);
      server?.closeAllConnections?.();
      await new Promise<void>((r) => server!.close(() => r()));
      server = null;
      authority?.close();
      authority = null;
      env.cleanup();
    }
  });

  it('(14 ter) conflit d’une opération reçue (proposition acceptée au point, non appliquée ici : sans compte) puis réalignement (majeur 3 de la relecture) : aucune entrée que personne ne verrait ; conflit gardé ouvert et présenté', async () => {
    const s = await chain();
    const rev = (await s.a.call('items.get', { id: s.itemA })).rev;
    const proposal = await s.a.call('proposals.create', { projectId: s.alpha, sourceKind: 'manual', kind: 'update', itemId: s.itemA, baseRev: rev, payload: { title: 'Titre proposé au point' } });
    expect(await s.a.call('sync.syncNow')).toMatchObject({ ok: true });
    expect(await s.b.call('sync.syncNow')).toMatchObject({ ok: true });
    await s.b.call('items.update', { id: s.itemA, rev: (await s.b.call('items.get', { id: s.itemA })).rev, fields: { priorite: 'haute' } });
    await s.a.call('proposals.accept', { id: proposal.id });
    expect(await s.a.call('sync.syncNow')).toMatchObject({ ok: true });
    expect(await s.b.call('sync.syncNow')).toMatchObject({ ok: true, receivedFailed: 1 });
    const open = (await s.b.call('sync.conflicts')).find((c) => c.kind === 'same-field' && c.entityId === s.itemA)!;
    expect(open).toBeTruthy();
    const row = s.b.requireSession().db.get<{ account_id: string | null; op_id: string }>('SELECT account_id, op_id FROM sync_conflicts WHERE id = ?', open.id)!;
    expect(row.account_id).toBeNull();
    expect(s.b.requireSession().db.get('SELECT 1 AS x FROM sync_ops WHERE id = ?', row.op_id)).toBeUndefined();
    await loseBeta(s);
    expect(await s.b.call('sync.syncNow')).toMatchObject({ ok: true, realigned: true });
    // Aucune entrée sans compte ni pour cette opération ; le conflit reste ouvert, présenté à Bob comme avant T1c.
    expect(rowsOf(s.b).filter((r) => r.account_id === null || r.origin_operation_id === row.op_id)).toEqual([]);
    expect((await s.b.call('sync.conflicts')).map((c) => c.id)).toContain(open.id);
    expect((await s.b.call('sync.conflicts', { state: 'resolved' })).map((c) => c.id)).not.toContain(open.id);
  });

  it('(16b) (16c) paramètres exacts des écrans, renommage, normalisation, liste blanche : seuls les champs réellement saisis, dans la table comme dans l’export', async () => {
    const s = await chain();
    const item = () => s.b.requireSession().db.get<{ rev: number; title: string }>('SELECT rev, title FROM items WHERE id = ?', s.itemB)!;
    const project = () => s.b.requireSession().db.get<{ rev: number; name: string; code: string; description: string }>('SELECT rev, name, code, description FROM projects WHERE id = ?', s.beta)!;
    expect(item().title).toBe('  Titre en place  ');
    // (i) `ItemEditor.tsx:174` : `id`, `rev`, `title` = titre en place, `fields` = un seul champ changé.
    await s.b.call('items.update', { id: s.itemB, rev: item().rev, title: item().title, fields: { priorite: 'haute' } });
    // (i bis) `ItemEditor.tsx` passe aussi `phase` quand la personne en choisit une : ici la phase en place, inchangée.
    const phase = s.b.requireSession().db.get<{ phase: string | null }>('SELECT phase FROM items WHERE id = ?', s.itemB)!.phase;
    await s.b.call('items.update', { id: s.itemB, rev: item().rev, title: item().title, fields: { priorite: 'normale' }, phase });
    // Champ calculé (`duree`, formule) recalculé : dans les changements, jamais dans les paramètres.
    await s.b.call('items.update', { id: s.itemB, rev: item().rev, title: item().title, fields: { debut: '2026-11-02', echeance: '2026-11-06' } });
    // (ii) `ProjectSheet.tsx:47` : `name`, `code` (`trim() || null`), `description` en place, `fields` = un champ changé.
    const pr = project();
    await s.b.call('projects.update', { id: s.beta, rev: pr.rev, name: pr.name, code: pr.code.trim() || null, description: pr.description, fields: { objectif: 'Objectif saisi sur B' } });
    // (iii) Renommage : le titre saisi est versé, l'ancien nulle part.
    await s.b.call('items.update', { id: s.itemB, rev: item().rev, title: 'Titre renommé sur B', fields: {} });
    // (16c) Paramètres non déclarés (`rev`, cible, champ témoin) et clé calculée dans les changements.
    const whitelist = craftOp(s.b, {
      method: 'items.update',
      params: { id: s.itemB, rev: 7, title: 'Saisi témoin', targetId: 'CIBLE-TEMOIN', readValue: 'VALEUR-TEMOIN-LUE', fields: { priorite: 'basse' } },
      changes: [
        { key: 'title', before: 'avant', after: 'Saisi témoin' },
        { key: 'fields.duree', before: 1, after: 4242 },
        { key: 'fields.priorite', before: 'haute', after: 'basse' },
      ],
      accountId: s.bob.id,
      accountName: 'Bob',
      state: 'refused',
    });
    const updates = opOf(s.b, 'items.update');
    const projUpdate = opOf(s.b, 'projects.update').at(-1)!;
    await loseBeta(s);
    expect(await s.b.call('sync.syncNow')).toMatchObject({ ok: true, realigned: true });
    const v = (id: string) => payloadOf(entryOf(s.b, id)!).values;
    expect(v(updates[0]!.id)).toEqual({ 'fields.priorite': 'haute' });
    expect(v(updates[1]!.id)).toEqual({ 'fields.priorite': 'normale' });
    expect(v(updates[2]!.id)).toEqual({ 'fields.debut': '2026-11-02', 'fields.echeance': '2026-11-06' });
    expect(v(projUpdate.id)).toEqual({ 'fields.objectif': 'Objectif saisi sur B' });
    expect(v(updates[3]!.id)).toEqual({ title: 'Titre renommé sur B' });
    expect(v(whitelist)).toEqual({ title: 'Saisi témoin', 'fields.priorite': 'basse' });
    // Nulle part : titre, nom, code, description en place ; paramètres non déclarés ; clé calculée.
    const out = join(s.root, 'export');
    mkdirSync(out);
    await s.b.call('sync.recoveryExport', { ids: rowsOf(s.b).map((r) => r.id), destination: out });
    const exported = readdirSync(out).map((n) => readFileSync(join(out, n), 'utf8')).join('\n');
    for (const text of [everything(s.b, s.wsB), exported]) {
      for (const absent of ['Titre en place', 'Projet en place', 'CODE-EN-PLACE', 'Description en place', 'CIBLE-TEMOIN', 'VALEUR-TEMOIN-LUE', '4242', '"rev"']) expect(text, absent).not.toContain(absent);
      expect(text).toContain('Titre renommé sur B');
    }
  });

  it('(16d) écritures locales et interrompues d’un projet gardé : une entrée chacune ; interrompue sans transaction : aucune', async () => {
    const s = await chain();
    const base = { method: 'items.update', params: { id: s.itemA, title: 'Saisie locale' }, changes: [{ key: 'title', before: 'Objet Alpha', after: 'Saisie locale' }], accountId: s.bob.id, accountName: 'Bob' };
    const tooLarge = craftOp(s.b, { ...base, state: 'local', reason: 'too-large' });
    const multi = craftOp(s.b, { ...base, method: 'meetings.addAgendaPoint', params: { meetingId: s.meetingAlpha, title: 'Plusieurs transactions' }, createdIds: ['p1'], changes: undefined, state: 'local', reason: 'multi-transaction', transactions: 2 });
    const interrupted = craftOp(s.b, { ...base, state: 'interrupted', reason: 'interrupted', transactions: 1 });
    const empty = craftOp(s.b, { ...base, state: 'interrupted', reason: 'interrupted', transactions: 0 });
    await loseBeta(s);
    expect(await s.b.call('sync.syncNow')).toMatchObject({ ok: true, realigned: true });
    expect(entryOf(s.b, tooLarge)).toMatchObject({ reason: 'too-large', origin_project_id: s.alpha });
    expect(payloadOf(entryOf(s.b, tooLarge)!).values).toEqual({ title: 'Saisie locale' });
    expect(entryOf(s.b, multi)).toMatchObject({ reason: 'multi-transaction' });
    expect(payloadOf(entryOf(s.b, multi)!).values).toEqual({ title: 'Plusieurs transactions' });
    expect(entryOf(s.b, interrupted)).toMatchObject({ reason: 'interrupted-partial' });
    expect(entryOf(s.b, empty)).toBeUndefined();
  });

  // Canari (DOC-1a) : le réalignement d'un poste dont le projet gardé contient un document créé après l'inscription dépend du
  // point, qui doit tenir (ou ne pas exiger) les fichiers de versions de son espace pour servir l'état réduit (demande 1 de
  // `docs/chantiers/DOC-1A-DOCUMENTS.md`, hors fichiers attribués). `it.fails` : rouge tant que le point refuse (« fichier
  // conservé absent »), il devient vert — et ce signal à retourner en `it` — quand le correctif est livré.
  it('(16e) document importé sur un espace d’équipe (DOC-1a : journalisé sous documents.recordCreation), projet gardé, puis réalignement : le document est gardé, rien n’est perdu', async () => {
    const s = await chain();
    const src = join(s.root, 'doc-b.txt');
    writeFileSync(src, 'DOCUMENT FAIT SUR B');
    const doc = await s.b.call('documents.importFile', { projectId: s.alpha, typeKey: 'document', sourcePath: src, title: 'Document de B' });
    // Plus « local / chemin local » : l'écriture est réplicable (identifiants imposés, contenu par empreinte), en attente d'envoi.
    expect(opOf(s.b, 'documents.importFile')).toEqual([]);
    const op = opOf(s.b, 'documents.recordCreation').at(-1)!;
    expect(op).toMatchObject({ state: 'pending' });
    await loseBeta(s);
    expect(await s.b.call('sync.syncNow')).toMatchObject({ ok: true, realigned: true });
    // Projet Alpha gardé : l'écriture est réappliquée puis acceptée, le document et ses fichiers sont en place ; rien dans le
    // dossier de récupération.
    expect(s.b.requireSession().db.get('SELECT 1 AS x FROM items WHERE id = ?', doc.item.id)).toBeDefined();
    expect(entryOf(s.b, op.id)).toBeUndefined();
    const version = s.b.requireSession().db.get<{ relative_path: string }>('SELECT relative_path FROM document_versions WHERE document_id = ?', doc.item.id)!;
    expect(readFileSync(join(s.wsB, ...version.relative_path.split('/')), 'utf8')).toBe('DOCUMENT FAIT SUR B');
  });
});

describe('T1c — dédoublonnage, comptes, droits, regroupement', () => {
  it('(17) (19) deux réalignements de suite : une seule entrée par écriture ; les entrées d’un projet perdu sont reportées ; après effacement, rien n’est versé de nouveau', async () => {
    const s = await chain();
    await s.b.call('items.create', { projectId: s.beta, typeKey: 'action', title: 'Créé sur B' });
    await s.b.call('items.update', { id: s.itemB, rev: s.b.requireSession().db.get<{ rev: number }>('SELECT rev FROM items WHERE id = ?', s.itemB)!.rev, title: 'Renommé sur B', fields: {} });
    await loseBeta(s);
    expect(await s.b.call('sync.syncNow')).toMatchObject({ ok: true, realigned: true });
    const first = rowsOf(s.b);
    expect(first.filter((r) => r.origin_project_id === s.beta).length).toBe(2);
    // Deuxième réalignement : projet Gamma attribué puis réalignement ; troisième : Gamma retiré.
    // Gamma est créé et servi avant d'être attribué à Bob : B ne le reçoit pas, puis son attribution élargit la portée
    // (réalignement) ; Beta reste perdu pendant les deux réalignements suivants.
    const gamma = (await s.a.call('projects.create', { name: 'Gamma', methodKey: 'exemple.recuperation' })).id;
    expect(await s.a.call('sync.syncNow')).toMatchObject({ ok: true });
    expect(await s.b.call('sync.syncNow')).toMatchObject({ ok: true });
    const assignGamma = await s.a.call('access.assign', { accountId: s.bob.id, roleId: s.rw.id, scope: { kind: 'project', projectId: gamma } });
    expect(await s.a.call('sync.syncNow')).toMatchObject({ ok: true });
    expect(await s.b.call('sync.syncNow')).toMatchObject({ ok: true, realigned: true, recovered: 0 });
    expect(s.b.requireSession().db.get('SELECT 1 AS x FROM projects WHERE id = ?', gamma)).toBeTruthy();
    // (19) Lignes du projet perdu reportées telles quelles (rouge si elles suivaient le filtre par projet de l'étape 6).
    expect(rowsOf(s.b)).toEqual(first);
    await s.b.call('sync.recoveryErase', { ids: [first[0]!.id], confirm: true });
    await s.a.call('access.unassign', { id: assignGamma.id });
    expect(await s.a.call('sync.syncNow')).toMatchObject({ ok: true });
    const third = await s.b.call('sync.syncNow');
    expect(third).toMatchObject({ ok: true, realigned: true, recovered: 0 });
    const after = rowsOf(s.b);
    expect(after.map((r) => r.id)).toEqual(first.map((r) => r.id));
    expect(after.find((r) => r.id === first[0]!.id)!.erased_at).not.toBeNull();
    for (const r of first.slice(1)) expect(existsSync(join(s.wsB, ...r.file_path?.split('/') ?? ['absent']))).toBe(r.file_path !== null);
  });

  it('(16k) écriture déjà versée au dossier puis acceptée par le point (droit rendu entre-temps) : entrée annotée « retenue », jamais retirée (mineur 2 de la relecture, défaut C)', async () => {
    const s = await chain();
    // Parcours naturel (écriture en attente d'un projet perdu, défaut B, puis droit rendu) : la garde d'envoi L2-d la marque
    // « hors de votre portée » au cycle suivant, avant tout envoi (constat de la reprise : la branche (C) ne sert qu'à une
    // écriture qui porte aussi sur un projet présent). L'entrée est donc façonnée telle qu'un réalignement précédent l'a
    // versée, sur une écriture réelle encore « à envoyer » d'un projet gardé.
    await s.b.call('items.update', { id: s.itemA, rev: s.b.requireSession().db.get<{ rev: number }>('SELECT rev FROM items WHERE id = ?', s.itemA)!.rev, title: 'Versée puis retenue' });
    const id = opOf(s.b, 'items.update').at(-1)!.id;
    s.b.requireSession().db.run(
      `INSERT INTO sync_recovery_items (id, kind, account_id, origin_project_id, entity_kind, entity_id, label, payload, origin_operation_id, item_key, created_at, reason) VALUES ('entree-versee', 'operation', ?, ?, 'item', ?, 'Modifier un objet', ?, ?, 'operation', ?, 'out-of-scope')`,
      s.bob.id,
      s.alpha,
      s.itemA,
      JSON.stringify({ method: 'items.update', values: { title: 'Versée puis retenue' } }),
      id,
      new Date().toISOString(),
    );
    expect(await s.b.call('sync.syncNow')).toMatchObject({ ok: true, sent: 1, refused: 0 });
    expect(opOf(s.b, 'items.update').find((o) => o.id === id)).toMatchObject({ state: 'applied' });
    expect(entryOf(s.b, id)).toMatchObject({ id: 'entree-versee', outcome: 'retained', erased_at: null });
    expect(payloadOf(entryOf(s.b, id)!).values).toEqual({ title: 'Versée puis retenue' });
    expect((await s.b.call('sync.recoveryList')).items.find((i) => i.id === 'entree-versee')).toMatchObject({ outcome: 'retained' });
  });

  it('(6) (18) deux comptes sur le même poste : chacun ne voit, n’exporte et n’efface que ses entrées ; nom du projet et titre en place jamais montrés à un compte qui ne les lit pas', async () => {
    const s = await chain();
    // Écriture refusée de Lou (compte sans droit sur Alpha) et de Bob, sur l'objet d'Alpha (projet présent dans la copie).
    const params = { id: s.itemA, title: 'Saisie de Lou' };
    const louOp = craftOp(s.b, { method: 'items.update', params, changes: [{ key: 'title', before: 'Objet Alpha', after: 'Saisie de Lou' }], accountId: s.lou.id, accountName: 'Lou', state: 'refused' });
    const bobOp = craftOp(s.b, { method: 'items.update', params: { ...params, title: 'Saisie de Bob' }, changes: [{ key: 'title', before: 'Objet Alpha', after: 'Saisie de Bob' }], accountId: s.bob.id, accountName: 'Bob', state: 'refused' });
    await loseBeta(s);
    expect(await s.b.call('sync.syncNow')).toMatchObject({ ok: true, realigned: true });
    const louEntry = entryOf(s.b, louOp)!;
    const bobEntry = entryOf(s.b, bobOp)!;
    expect(louEntry.account_id).toBe(s.lou.id);
    // Bob : sa seule entrée ; celle de Lou n'existe pas pour lui.
    const bobList = (await s.b.call('sync.recoveryList')).items;
    expect(bobList.map((i) => i.id)).toContain(bobEntry.id);
    expect(bobList.map((i) => i.id)).not.toContain(louEntry.id);
    expect(bobList.find((i) => i.id === bobEntry.id)).toMatchObject({ projectName: 'Alpha', objectTitle: 'Objet Alpha' });
    const out = join(s.root, 'export');
    mkdirSync(out);
    for (const call of [
      () => s.b.call('sync.recoveryOpen', { id: louEntry.id }),
      () => s.b.call('sync.recoveryExport', { ids: [louEntry.id], destination: out }),
      () => s.b.call('sync.recoveryErase', { ids: [louEntry.id], confirm: true }),
    ]) {
      await expect(call()).rejects.toMatchObject({ code: 'NOT_FOUND' });
    }
    expect(readdirSync(out)).toEqual([]);
    // Lou : sa seule entrée ; ni le nom d'Alpha ni le titre en place (elle ne les lit pas), ni dans l'entrée ni à l'export.
    await s.b.call('access.selectAccount', { accountId: s.lou.id });
    const louList = (await s.b.call('sync.recoveryList')).items;
    expect(louList.map((i) => i.id)).toEqual([louEntry.id]);
    expect(louList[0]).toMatchObject({ projectName: null, objectTitle: null, originProjectId: s.alpha });
    const opened = await s.b.call('sync.recoveryOpen', { id: louEntry.id });
    expect(opened.text).toContain('projet dont l’accès a été retiré');
    expect(opened.text).toContain('objet de ce projet');
    expect(opened.text).not.toContain('Alpha');
    const exported = await s.b.call('sync.recoveryExport', { ids: [louEntry.id], destination: out });
    expect(readFileSync(exported.files[0]!, 'utf8')).not.toMatch(/Alpha|Objet Alpha/);
    await expect(s.b.call('sync.recoveryOpen', { id: bobEntry.id })).rejects.toMatchObject({ code: 'NOT_FOUND' });
    expect(await s.b.call('sync.recoveryErase', { all: true, confirm: true })).toEqual({ erased: 1 });
    await s.b.call('access.selectAccount', { accountId: s.bob.id });
    expect((await s.b.call('sync.recoveryList')).items.map((i) => i.id)).toContain(bobEntry.id);
  });

  it('(18b) compte en lecture seule, puis compte dont l’écriture sur le projet a été retirée : liste, consultation, export et effacement permis', async () => {
    const s = await chain();
    await s.b.call('items.create', { projectId: s.beta, typeKey: 'action', title: 'Créé sur B' });
    // Bob passe en lecture seule sur Alpha et perd Beta (écriture retirée).
    await s.a.call('access.unassign', { id: s.assignAlpha.id });
    await s.a.call('access.assign', { accountId: s.bob.id, roleId: s.ro.id, scope: { kind: 'project', projectId: s.alpha } });
    await loseBeta(s);
    expect(await s.b.call('sync.syncNow')).toMatchObject({ ok: true, realigned: true });
    await expect(s.b.call('items.create', { projectId: s.alpha, typeKey: 'action', title: 'Interdit' })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    const list = (await s.b.call('sync.recoveryList')).items;
    expect(list.length).toBeGreaterThan(0);
    await expect(s.b.call('sync.recoveryOpen', { id: list[0]!.id })).resolves.toMatchObject({ item: { id: list[0]!.id } });
    const out = join(s.root, 'export');
    mkdirSync(out);
    expect((await s.b.call('sync.recoveryExport', { ids: [list[0]!.id], destination: out })).files.length).toBeGreaterThan(0);
    expect(await s.b.call('sync.recoveryErase', { ids: [list[0]!.id], confirm: true })).toEqual({ erased: 1 });
  });

  it('(21) douze écritures d’une même méthode de connecteur, d’un même projet et d’un même jour sur une ligne dépliable ; effacer le groupe retire les douze ; l’export les garde une à une', async () => {
    const s = await chain();
    const connection = 'connexion-beta';
    const now = new Date().toISOString();
    s.b.requireSession().db.run(
      `INSERT INTO connector_connections (id, project_id, kind, label, file_path, config, rev, created_at, created_by, updated_at, updated_by) VALUES (?, ?, 'spreadsheet', 'Tableur RH', ?, '{}', 1, ?, 'Bob', ?, 'Bob')`,
      connection,
      s.beta,
      join(s.root, 'rh.csv'),
      now,
      now,
    );
    const ops = Array.from({ length: 12 }, () => craftOp(s.b, { method: 'connectors.run', params: { id: connection }, accountId: s.bob.id, accountName: 'Bob', state: 'local', reason: 'declared' }));
    await loseBeta(s);
    expect(await s.b.call('sync.syncNow')).toMatchObject({ ok: true, realigned: true });
    const items = (await s.b.call('sync.recoveryList')).items.filter((i) => i.method === 'connectors.run');
    expect(items).toHaveLength(12);
    expect(new Set(items.map((i) => i.groupKey)).size).toBe(1);
    expect(items.every((i) => i.originProjectId === s.beta)).toBe(true);
    // Une seule clé de regroupement (sorte, méthode, projet, jour) : l'écran les présente sur une ligne dépliable (rendu de
    // ces entrées : `tests/unit-web/sync-dossier-recuperation-ecran.test.ts`, qui reprend leur forme exacte).
    expect(items[0]).toMatchObject({ kind: 'operation', label: 'Exécuter une connexion distante', projectName: null, objectTitle: null });
    expect(items[0]!.groupKey).toBe(['operation', 'connectors.run', s.beta, items[0]!.at.slice(0, 10)].join('|'));
    // Export : une entrée par écriture ; effacer le groupe retire les douze.
    const out = join(s.root, 'export');
    mkdirSync(out);
    expect((await s.b.call('sync.recoveryExport', { ids: items.map((i) => i.id), destination: out })).files).toHaveLength(12);
    expect(readdirSync(out)).toHaveLength(12);
    expect(await s.b.call('sync.recoveryErase', { ids: items.map((i) => i.id), confirm: true })).toEqual({ erased: 12 });
    expect((await s.b.call('sync.recoveryList')).items.filter((i) => i.method === 'connectors.run')).toEqual([]);
    expect(ops.every((id) => entryOf(s.b, id)!.erased_at !== null)).toBe(true);
  });
});

describe('T1c — clés de changement réellement écrites (majeur 1 de la relecture)', () => {
  it('(20 bis) chaque méthode `update` de la liste, exécutée sur une chaîne réelle : la clé déclarée de chaque champ figure dans `sync_ops.changes` et la valeur saisie est versée', async () => {
    const s = await chain();
    const a = s.a;
    const db = a.requireSession().db;
    const delta = (await a.call('projects.create', { name: 'Delta', methodKey: 'builtin.phases' })).id;
    const decision = (await a.call('items.create', { projectId: s.alpha, typeKey: 'decision', title: 'Décision Alpha', fields: { decideur: 'Camille', date_decision: '2026-10-20' } })).id;
    const role = await a.call('access.createRole', { name: 'Rôle à renommer', permissions: [...RO] });
    const communication = await a.call('communications.create', { projectId: s.alpha, title: 'Message initial', subject: 'Objet initial', body: 'Corps initial' });
    const rev = (table: string, id: string) => db.get<{ rev: number }>(`SELECT rev FROM ${table} WHERE id = ?`, id)!.rev;
    const phases = (await a.call('phases.overview', { projectId: delta })).phases.map((p) => p.key);
    const phase = phases[0]!;
    const deltaItem = (await a.call('items.create', { projectId: delta, typeKey: 'action', title: 'Action Delta', phase })).id;
    const agendaPoint = (await a.call('meetings.addAgendaPoint', { meetingId: s.meetingAlpha, title: 'Point initial' })).id;
    // GANTT-LIENS (demande 3) : un lien à retyper.
    const amont = (await a.call('items.create', { projectId: s.alpha, typeKey: 'action', title: 'Amont' })).id;
    const lien = await a.call('links.create', { projectId: s.alpha, fromId: decision, toId: amont, kind: 'depends_on' });
    // BAO-22 (D3) : une analyse à changer.
    const analysis = await a.call('analysis.create', { projectId: s.alpha, kind: 'swot', title: 'Analyse initiale' });
    // BAO-7 (D11) : un point d'avancement à changer.
    const point = await a.call('report.create', { projectId: s.alpha, reportDate: '2026-11-19', weather: 'good', weatherNote: 'Note initiale' });
    // BAO-17 (DEM-BAO17-6) : un critère de priorité à changer.
    const criterion = await a.call('portfolio.saveCriterion', { name: 'Critère initial', weight: 1, direction: 'higher_better', position: 0 });
    // Une recette par méthode `update` : paramètres d'un appel réel qui change chaque champ déclaré.
    const recipes: Record<string, () => Record<string, unknown>> = {
      'items.update': () => ({ id: deltaItem, rev: rev('items', deltaItem), title: '  Titre changé  ', fields: { priorite: 'haute' }, phase: phases[1]! }),
      'items.transition': () => ({ id: decision, rev: rev('items', decision), to: 'prise', comment: 'Décidé' }),
      'projects.update': () => ({ id: s.alpha, rev: rev('projects', s.alpha), name: 'Alpha renommé', code: 'ALP', description: 'Description saisie', fields: { objectif: 'Objectif saisi' } }),
      'phases.plan': () => ({ projectId: delta, phaseKey: phase, plannedEnd: '2026-12-24' }),
      'phases.assignRole': () => ({ projectId: s.alpha, roleKey: 'chef', person: 'Zoé' }),
      'finance.setCapacity': () => ({ projectId: s.alpha, resource: 'Claire', capacity: 4 }),
      'portfolio.setCapacity': () => ({ resource: 'Dan', unit: 'j', period: 'week', capacity: 2 }),
      'access.updateAccount': () => ({ id: s.lou.id, rev: rev('access_accounts', s.lou.id), name: 'Lou renommée', note: 'Note saisie', active: false }),
      'access.updateRole': () => ({ id: role.id, rev: rev('access_roles', role.id), name: 'Rôle renommé', description: 'Description du rôle' }),
      'meetings.updateNotes': () => ({ meetingId: s.meetingAlpha, generalNotes: 'Notes générales saisies' }),
      'meetings.updateAgendaPoint': () => ({ id: agendaPoint, title: '  Titre du point changé  ', notes: 'Notes du point changées' }),
      'communications.update': () => ({ projectId: s.alpha, id: communication.id, rev: rev('communications', communication.id), title: 'Message changé', subject: 'Objet changé', body: 'Corps changé' }),
      'links.update': () => ({ id: lien.id, dependencyType: 'ss', lagDays: 2 }),
      'analysis.update': () => ({ projectId: s.alpha, id: analysis.id, rev: rev('analyses', analysis.id), title: '  Analyse changée  ', data: { strengths: ['Force saisie'], weaknesses: [], opportunities: [], threats: [] } }),
      'report.update': () => ({ id: point.id, rev: rev('progress_reports', point.id), weather: 'bad', weatherNote: 'Note changée' }),
      // BAO-9 R-2 (D16) : rien de réglé (révision 0).
      'mailsend.setProjectPhrase': () => ({ projectId: s.alpha, body: 'Phrase du projet : {{reunion}}', rev: 0 }),
      'mailsend.setWorkspacePhrase': () => ({ body: 'Phrase de l’espace : {{reunion}}', rev: 0 }),
      'portfolio.saveCriterion': () => ({ id: criterion.id, name: '  Critère changé  ', weight: 5, direction: 'higher_worse' }),
    };
    const updates = Object.entries(RECOVERY_FIELDS).filter(([, e]) => e.kind === 'update').map(([m]) => m).sort();
    // Rouge si une méthode `update` est ajoutée à la liste sans recette ici (sa clé ne serait jamais vérifiée).
    expect(updates).toEqual(Object.keys(recipes).sort());
    const missing: string[] = [];
    for (const method of updates) {
      const params = recipes[method]!();
      await a.call(method as 'items.update', params as never);
      const op = db.get<{ changes: string | null; params: string; created_ids: string; transactions: number }>(`SELECT changes, params, created_ids, transactions FROM sync_ops WHERE method = ? ORDER BY local_seq DESC LIMIT 1`, method);
      expect(op, method).toBeTruthy();
      const changes = JSON.parse(op!.changes ?? 'null') as RecoveryChange[] | null;
      const keys = new Set((changes ?? []).map((c) => c.key));
      const stored = JSON.parse(op!.params) as Record<string, unknown>;
      const { values } = enteredValues(method, stored, { created: false, changes, transactions: op!.transactions });
      for (const spec of declaredFieldsOf(RECOVERY_FIELDS[method]!)) {
        if (stored[spec.path === 'fields.*' ? 'fields' : spec.path] === undefined) continue;
        const expected = spec.path === 'fields.*' ? Object.keys(stored.fields as Record<string, unknown>).map((k) => `fields.${k}`) : [changeKeyOf(spec, stored)!];
        for (const key of expected) {
          if (!keys.has(key)) missing.push(`${method} : clé « ${key} » absente des changements (${[...keys].join(', ') || 'aucun'})`);
          else if (!(key in values)) missing.push(`${method} : valeur de « ${key} » non versée`);
        }
      }
    }
    expect(missing).toEqual([]);
  });
});
