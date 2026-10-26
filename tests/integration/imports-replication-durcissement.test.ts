/**
 * REP-IMP-3 (UC-06, UC-42) : durcissement de la réplication des imports après la revue adversariale du merge REP-IMP-2.
 * Un essai par défaut (A à L de la fiche `docs/chantiers/REP-IMP-3-durcissement-replication.md`), écrit d'abord rouge.
 * Montage à deux postes et un point, comme `imports-replication-deux-postes.test.ts`.
 */
import { existsSync, readdirSync, writeFileSync } from 'node:fs';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { requireFilesOnDisk } from '../../src/backend/workspace/integrity';
import { openPointWorkspace, PointAuthority } from '../../src/backend/sync-server/authority';
import { createSyncServer } from '../../src/backend/sync-server/server';
import type { AccessPermission } from '../../src/core/contracts/api/access';
import { testEnv, type TestEnv } from '../helpers/backend';
import { dispatcherOf } from '../helpers/backend-internals';

const BOOT = 'jeton-d-amorcage-du-point-0123456789-abcdef';
const WS = { kind: 'workspace' } as const;
/** Longueur de titre d'un lot de 5 000 lignes dont les paramètres tiennent sous 4 Mio mais pas l'opération entière (calibrée). */
const LIMIT_TITLE_LENGTH = 252;
let env: TestEnv;
let server: Server | null = null;
afterEach(async () => {
  if (server) await new Promise<void>((r) => server!.close(() => r()));
  server = null;
  env.cleanup();
});

function app(name: string): BackendApp {
  return env.makeApp({ settingsDir: join(env.root, `reglages-${name}`), defaultWorkspacesDir: join(env.root, 'espaces'), defaultUserName: name });
}

/**
 * Point + poste A (inscrit) + poste B (joint) sur le même projet « Alpha ». `member` : permissions d'un second compte
 * « Ivo » (rôle sur tout l'espace) qui tient alors les deux postes ; sinon l'administrateur Camille.
 */
async function montage(member?: AccessPermission[]) {
  env = testEnv();
  const a = app('Camille');
  await a.call('workspace.create', { directory: join(env.root, 'espaces', 'A'), name: 'Équipe' });
  const alpha = await a.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' });
  const camille = (await a.call('access.enableTeam', { confirm: true })).currentAccount!;
  let ivo: { id: string } | null = null;
  if (member) {
    ivo = await a.call('access.createAccount', { name: 'Ivo' });
    const role = await a.call('access.createRole', { name: 'Rôle d’Ivo', permissions: member });
    await a.call('access.assign', { accountId: ivo.id, roleId: role.id, scope: WS });
  }
  const archive = join(env.root, 'etat-initial.zip');
  await a.call('backup.create', { destination: archive });
  const p = app('Point');
  const pointDir = join(env.root, 'point');
  await openPointWorkspace(p, pointDir, archive);
  server = createSyncServer({ token: BOOT, host: '127.0.0.1', authority: new PointAuthority(p, pointDir) });
  await new Promise<void>((r) => server!.listen(0, '127.0.0.1', () => r()));
  const url = `http://127.0.0.1:${(server!.address() as AddressInfo).port}`;
  await a.call('sync.configure', { url, profile: 'poste' });
  const tokCamille = await a.call('sync.issueAccountToken', { accountId: camille.id, bootstrapToken: BOOT });
  await a.call('sync.setToken', { token: tokCamille.token });
  await a.call('sync.register');
  let token = tokCamille.token;
  let who = camille.id;
  if (ivo) {
    const tokIvo = await a.call('sync.issueAccountToken', { accountId: ivo.id, bootstrapToken: BOOT });
    await a.call('access.selectAccount', { accountId: ivo.id });
    await a.call('sync.setToken', { token: tokIvo.token });
    await a.call('sync.register', { confirm: true });
    token = tokIvo.token;
    who = ivo.id;
  }
  const b = app('Poste-B');
  await b.call('sync.join', { url, profile: 'poste', token, directory: join(env.root, 'espaces', 'B') });
  await b.call('access.selectAccount', { accountId: who });
  return { a, b, p, alpha, camille, who };
}

const SETTINGS = { mapping: ['externalKey', 'title'], externalSource: 'jira' };
const csv = (name: string, text: string): string => {
  const path = join(env.root, name);
  writeFileSync(path, text, 'utf8');
  return path;
};
async function importFile(app: BackendApp, projectId: string, sourcePath: string, settings: Record<string, unknown> = SETTINGS) {
  const preview = await app.call('imports.preview', { target: { projectId }, sourcePath, typeKey: 'action', settings });
  return app.call('imports.execute', { target: { projectId }, sourcePath, typeKey: 'action', settings, fingerprint: preview.fingerprint });
}
interface Row { id: string; ref: string; title: string; origin: string; deleted_at: string | null; rev: number }
const items = (app: BackendApp) => app.requireSession().db.all<Row>('SELECT id, ref, title, origin, deleted_at, rev FROM items ORDER BY ref');
const live = (app: BackendApp) => items(app).filter((r) => !r.deleted_at);
const keyOf = (r: Row): string => JSON.parse(r.origin).externalKey as string;
const sync = async (...apps: BackendApp[]) => {
  for (const x of apps) expect(await x.call('sync.syncNow')).toMatchObject({ ok: true });
};
const settle = async (a: BackendApp, b: BackendApp) => {
  await sync(a, b);
  await sync(a, b);
};
const journal = async (app: BackendApp) => (await app.call('sync.journal')).entries.map((e) => ({ method: e.method, state: e.state, error: e.error?.message ?? null }));

/* ------------------------------------------------------------------------------------------------ P1 */

describe('REP-IMP-3 A : ce que l’auteur ne pourrait pas faire rejouer n’est ni importé ni journalisé', () => {
  const READ: AccessPermission['grant'] = { kind: 'nature', nature: 'read' };
  const cap = (method: string): AccessPermission => ({ grant: { kind: 'capability', method }, scope: WS });
  const role = (...methods: string[]): AccessPermission[] => [
    { grant: READ, scope: WS },
    { grant: { kind: 'group', group: 'items', nature: 'write' }, scope: WS },
    cap('imports.preview'),
    ...methods.map(cap),
  ];

  it('un rôle accordé par capacité (preview + execute, sans imports.apply) importe en équipe : l’import voyage jusqu’au poste B (REP-IMP-4)', async () => {
    const { a, b, alpha } = await montage(role('imports.execute'));
    await importFile(a, alpha.id, csv('tickets.csv', 'Clé;Titre\nPRJ-1;Premier ticket\n'));
    await settle(a, b);
    expect((await journal(a)).map((e) => e.state)).not.toContain('refused');
    expect(live(b).map((r) => r.title)).toEqual(['Premier ticket']);
  }, 120_000);

  it('sans « imports.execute », l’exécution est refusée avant toute écriture, rien n’est journalisé (REP-IMP-4)', async () => {
    const { a, alpha } = await montage(role());
    const path = csv('tickets.csv', 'Clé;Titre\nPRJ-1;Premier ticket\n');
    const preview = await a.call('imports.preview', { target: { projectId: alpha.id }, sourcePath: path, typeKey: 'action', settings: SETTINGS });
    await expect(a.call('imports.execute', { target: { projectId: alpha.id }, sourcePath: path, typeKey: 'action', settings: SETTINGS, fingerprint: preview.fingerprint })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    expect(items(a)).toHaveLength(0);
    expect(await journal(a)).toEqual([]);
  }, 120_000);

  it('avec « imports.execute » et « imports.apply », l’import voyage jusqu’au poste B', async () => {
    const { a, b, alpha } = await montage(role('imports.execute', 'imports.apply'));
    await importFile(a, alpha.id, csv('tickets.csv', 'Clé;Titre\nPRJ-1;Premier ticket\nPRJ-2;Second ticket\n'));
    await settle(a, b);
    expect((await journal(a)).map((e) => e.state)).not.toContain('refused');
    expect(live(b).map((r) => r.title)).toEqual(['Premier ticket', 'Second ticket']);
  }, 120_000);
});

describe('REP-IMP-3 B : une ligne dont l’élément a changé ne fait pas échouer le lot', () => {
  it('lot reçu après une modification concurrente : les autres lignes s’appliquent, la ligne est signalée', async () => {
    const { a, b, p, alpha } = await montage();
    await importFile(a, alpha.id, csv('un.csv', 'Clé;Titre\nPRJ-1;Premier ticket\nPRJ-2;Second ticket\n'));
    await settle(a, b);
    // A prépare un second import (met à jour les deux tickets) ; B modifie PRJ-1 et l’envoie au point avant.
    const second = await importFile(a, alpha.id, csv('deux.csv', 'Clé;Titre\nPRJ-1;Premier revu par A\nPRJ-2;Second revu par A\n'));
    expect(second.counts).toMatchObject({ updated: 2 });
    const prj1 = live(b).find((r) => keyOf(r) === 'PRJ-1')!;
    await b.call('items.update', { id: prj1.id, rev: prj1.rev, title: 'Premier modifié par B' });
    await sync(b);
    await sync(a);
    await sync(b);
    for (const [name, x] of [['point', p], ['B', b]] as const) {
      const titles = Object.fromEntries(live(x).map((r) => [keyOf(r), r.title]));
      expect(titles, name).toEqual({ 'PRJ-1': 'Premier modifié par B', 'PRJ-2': 'Second revu par A' });
    }
    // Le point n’a pas refusé le lot ; le compte rendu du lot dit la ligne non appliquée.
    expect((await journal(a)).map((e) => e.state)).not.toContain('refused');
    const lotB = await b.call('imports.get', { id: second.id });
    expect(lotB.counts.skipped).toBe(1);
    expect(lotB.rows.find((r) => r.line === 2)?.message ?? '').toContain('modifié depuis l’aperçu');
  }, 180_000);
});

describe('REP-IMP-3 C : deux lignes « mettre à jour » du même élément', () => {
  it('l’exécution locale les accepte comme avant REP-IMP-2 (la seconde s’applique après la première)', async () => {
    env = testEnv();
    const a = env.makeApp();
    await a.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Local' });
    const alpha = await a.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' });
    await importFile(a, alpha.id, csv('un.csv', 'Clé;Titre\nPRJ-1;Premier ticket\n'));
    const settings = { ...SETTINGS, decisions: { '1': 'update' as const } };
    const path = csv('doublon.csv', 'Clé;Titre\nPRJ-1;Titre intermédiaire\nPRJ-1;Titre final\n');
    const batch = await importFile(a, alpha.id, path, settings);
    expect(batch.counts.updated).toBe(2);
    expect(live(a).map((r) => r.title)).toEqual(['Titre final']);
  }, 60_000);
});

describe('REP-IMP-3 F : doublons de clé externe', () => {
  it('deux postes qui importent le même export avant de se synchroniser : aucun doublon de clé au point', async () => {
    const { a, b, p, alpha } = await montage();
    const text = 'Clé;Titre\nPRJ-1;Premier ticket\nPRJ-2;Second ticket\n';
    const lotA = await importFile(a, alpha.id, csv('a.csv', text));
    await importFile(b, alpha.id, csv('b.csv', text));
    await settle(a, b);
    await settle(a, b);
    const keys = (x: BackendApp) => live(x).map(keyOf).sort();
    expect(keys(p)).toEqual(['PRJ-1', 'PRJ-2']);
    expect(keys(a)).toEqual(['PRJ-1', 'PRJ-2']);
    expect(keys(b)).toEqual(['PRJ-1', 'PRJ-2']);
    // Le lot reçu au point compte les lignes ignorées (celui de B, arrivé après).
    const onPoint = p.requireSession().db.all<{ id: string; counts: string }>('SELECT id, counts FROM import_batches');
    const skipped = onPoint.map((r) => (JSON.parse(r.counts) as { skipped: number }).skipped);
    expect(skipped.reduce((x, y) => x + y, 0)).toBe(2);
    expect(onPoint.map((r) => r.id)).toContain(lotA.id);
  }, 180_000);

  it('une ligne ignorée ne décale pas les identifiants des créations suivantes du même lot', async () => {
    const { a, b, p, alpha } = await montage();
    await importFile(b, alpha.id, csv('b.csv', 'Clé;Titre\nPRJ-1;Premier ticket\n'));
    await importFile(a, alpha.id, csv('a.csv', 'Clé;Titre\nPRJ-1;Premier ticket\nPRJ-3;Troisième ticket\n'));
    await settle(b, a);
    await settle(a, b);
    for (const [name, x] of [['point', p], ['A', a]] as const) expect(live(x).map(keyOf).sort(), name).toEqual(['PRJ-1', 'PRJ-3']);
    // Même identifiant pour PRJ-3 partout où il existe : le point l'a créé avec celui de A.
    const idOf = (x: BackendApp) => live(x).find((r) => keyOf(r) === 'PRJ-3')?.id;
    expect(idOf(p)).toBe(idOf(a));
    expect(idOf(b)).toBe(idOf(a));
    expect(await journal(a)).not.toContainEqual(expect.objectContaining({ state: 'refused' }));
  }, 180_000);
});

describe('REP-IMP-3 G : annulation rejouée', () => {
  it('un élément modifié ailleurs n’empêche pas l’annulation des autres, la ligne est signalée', async () => {
    const { a, b, p, alpha } = await montage();
    const batch = await importFile(a, alpha.id, csv('un.csv', 'Clé;Titre\nPRJ-1;Premier ticket\nPRJ-2;Second ticket\n'));
    await settle(a, b);
    const prj1 = live(b).find((r) => keyOf(r) === 'PRJ-1')!;
    await b.call('items.update', { id: prj1.id, rev: prj1.rev, title: 'Premier modifié par B' });
    await sync(b);
    await a.call('imports.revert', { id: batch.id, reason: 'Mauvais fichier' });
    await sync(a);
    await sync(b);
    for (const [name, x] of [['point', p], ['B', b]] as const) {
      expect(live(x).map(keyOf), name).toEqual(['PRJ-1']);
      expect(live(x)[0]!.title, name).toBe('Premier modifié par B');
    }
    expect((await journal(a)).map((e) => e.state)).not.toContain('refused');
    const lotB = await b.call('imports.get', { id: batch.id });
    expect(lotB.revertedAt).not.toBeNull();
    expect(lotB.revertReason).toContain('1 ligne non annulée');
  }, 180_000);
});

/* ------------------------------------------------------------------------------------------------ P2 */

/** Espace d'équipe sans point (rien n'est journalisé), avec projet « Alpha ». */
async function equipeSansPoint() {
  env = testEnv();
  const a = env.makeApp();
  await a.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Équipe' });
  const alpha = await a.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' });
  const camille = (await a.call('access.enableTeam', { confirm: true })).currentAccount!;
  return { a, alpha, camille };
}
/** Lot de `rows` lignes dont le titre fait `length` caractères. */
const bigCsv = (name: string, rows: number, length: number): string => {
  const lines = ['Clé;Titre'];
  for (let i = 0; i < rows; i++) lines.push(`PRJ-${i};${'x'.repeat(length - String(i).length - 1)} ${i}`);
  return csv(name, `${lines.join('\n')}\n`);
};

describe('REP-IMP-3 D : borne de taille de l’opération journalisée', () => {
  it('sans point configuré, rien n’est journalisé : aucune borne (un gros lot est importé)', async () => {
    const { a, alpha } = await equipeSansPoint();
    const batch = await importFile(a, alpha.id, bigCsv('gros.csv', 5000, 480));
    expect(batch.counts.created).toBe(5000);
    expect(await journal(a)).toEqual([]);
  }, 180_000);

  it('avec un point, un lot dont les seuls paramètres tiennent mais pas l’opération entière est refusé avant toute écriture', async () => {
    const { a, alpha } = await montage();
    const path = bigCsv('limite.csv', 5000, LIMIT_TITLE_LENGTH);
    const preview = await a.call('imports.preview', { target: { projectId: alpha.id }, sourcePath: path, typeKey: 'action', settings: SETTINGS });
    await expect(a.call('imports.execute', { target: { projectId: alpha.id }, sourcePath: path, typeKey: 'action', settings: SETTINGS, fingerprint: preview.fingerprint })).rejects.toMatchObject({
      code: 'VALIDATION',
      message: expect.stringContaining('trop volumineux'),
    });
    expect(items(a)).toHaveLength(0);
    expect(await journal(a)).toEqual([]);
  }, 180_000);
});

describe('REP-IMP-3 E : un plan accepté à l’aperçu est journalisable', () => {
  it('une clé externe de plus de 500 caractères est refusée à l’aperçu (ligne en erreur), les autres lignes voyagent', async () => {
    const { a, b, alpha } = await montage();
    const path = csv('cle.csv', `Clé;Titre\n${'K'.repeat(501)};Clé trop longue\nPRJ-2;Second ticket\n`);
    const preview = await a.call('imports.preview', { target: { projectId: alpha.id }, sourcePath: path, typeKey: 'action', settings: SETTINGS });
    expect(preview.counts.error).toBe(1);
    expect(preview.rows[0]!.errors.map((e) => e.message).join(' ')).toContain('numéro de ticket est trop long');
    await a.call('imports.execute', { target: { projectId: alpha.id }, sourcePath: path, typeKey: 'action', settings: SETTINGS, fingerprint: preview.fingerprint });
    await settle(a, b);
    expect(live(b).map((r) => r.title)).toEqual(['Second ticket']);
  }, 120_000);
});

describe('REP-IMP-3 H : confiance du rejeu', () => {
  const READ: AccessPermission['grant'] = { kind: 'nature', nature: 'read' };
  async function partiel() {
    const { a, alpha } = await equipeSansPoint();
    const lue = await a.call('items.create', { projectId: alpha.id, typeKey: 'action', title: 'Action lue' });
    const cachee = await a.call('items.create', { projectId: alpha.id, typeKey: 'action', title: 'Action SECRET-CACHEE' });
    const ivo = await a.call('access.createAccount', { name: 'Ivo' });
    const role = await a.call('access.createRole', {
      name: 'Rôle partiel',
      permissions: [
        { grant: { kind: 'group', group: 'projects', nature: 'read' }, scope: WS },
        { grant: { kind: 'group', group: 'imports', nature: 'read' }, scope: WS },
        { grant: { kind: 'group', group: 'imports', nature: 'write' }, scope: WS },
        { grant: { kind: 'group', group: 'items', nature: 'write' }, scope: WS },
        { grant: READ, scope: { kind: 'object', objectId: lue.id } },
      ],
    });
    await a.call('access.assign', { accountId: ivo.id, roleId: role.id, scope: WS });
    const rejouer = (params: unknown, createdIds: string[] = []) =>
      dispatcherOf(a).replay({ id: `op-${Math.random().toString(36).slice(2)}`, method: 'imports.apply', params, createdIds, accountId: ivo.id, accountName: 'Ivo' } as never);
    const lot = (rows: unknown[]) => ({
      batchId: `01900000-0000-7000-8000-${String(Math.floor(Math.random() * 1e12)).padStart(12, '0')}`,
      target: { projectId: alpha.id },
      typeKey: 'action',
      source: { name: 'x.csv', sha256: null, size: null, encoding: 'utf-8', delimiter: ';' },
      settings: {},
      decisionConfirmation: null,
      rows,
    });
    return { a, alpha, lue, cachee, rejouer, lot };
  }
  const write = (decision: 'create' | 'update', title: string, rev: number | null) => ({ decision, title, fields: {}, steps: [], sourceLabel: 'x.csv, ligne 2', externalKey: null, externalSource: null, rev });

  it('(1) un compte partiel ne crée rien par un lot reçu (garde SEC-1 / SEC-3 au rejeu)', async () => {
    const { a, rejouer, lot } = await partiel();
    const before = items(a).length;
    const r = await rejouer(lot([{ index: 0, line: 2, outcome: 'created', title: 'Intrus', message: null, itemId: null, itemRef: null, write: write('create', 'Intrus', null) }]), ['01900000-0000-7000-8000-00000000aaaa']);
    expect(r.ok).toBe(true);
    expect(items(a)).toHaveLength(before);
  }, 60_000);

  it('(2) une mise à jour visant un élément caché ne laisse rien échapper (ni référence, ni révision) et ne l’écrit pas', async () => {
    const { a, cachee, rejouer, lot } = await partiel();
    const hidden = items(a).find((r) => r.id === cachee.id)!;
    for (const rev of [hidden.rev, hidden.rev + 5]) {
      const r = await rejouer(lot([{ index: 0, line: 2, outcome: 'updated', title: 'Pirate', message: null, itemId: cachee.id, itemRef: null, write: write('update', 'Pirate', rev) }]));
      const text = JSON.stringify(r);
      expect(text, `rev ${rev}`).not.toContain(cachee.ref);
      expect(text, `rev ${rev}`).not.toContain('SECRET-CACHEE');
      expect(text, `rev ${rev}`).not.toMatch(/révision/);
      expect(items(a).find((x) => x.id === cachee.id)!.title, `rev ${rev}`).toBe('Action SECRET-CACHEE');
    }
  }, 60_000);
});

describe('REP-IMP-3 I : le fichier source d’un lot antérieur à l’inscription ne quitte pas le poste', () => {
  // REP-IMP-4 (I) : le fichier source ne quitte jamais le poste importateur (dossier propre au poste, `stored_path` remis à NULL
  // dans l'état initial, le point et l'état servi) ; le poste d'origine garde le sien.
  it('ni le point ni un autre poste ne reçoivent un fichier (colonne exclue comprise)', async () => {
    env = testEnv();
    const a = app('Camille');
    await a.call('workspace.create', { directory: join(env.root, 'espaces', 'A'), name: 'Équipe' });
    const alpha = await a.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' });
    // Import individuel (avant l'équipe) : la colonne « Secret » est exclue du mapping, mais le fichier est conservé sur ce poste.
    await importFile(a, alpha.id, csv('avant.csv', 'Clé;Titre;Secret\nPRJ-1;Premier;MOT-DE-PASSE-EXCLU\n'), { mapping: ['externalKey', 'title', ''], externalSource: 'jira' });
    const camille = (await a.call('access.enableTeam', { confirm: true })).currentAccount!;
    const archive = join(env.root, 'etat-initial.zip');
    await a.call('backup.create', { destination: archive });
    const p = app('Point');
    const pointDir = join(env.root, 'point');
    await openPointWorkspace(p, pointDir, archive);
    server = createSyncServer({ token: BOOT, host: '127.0.0.1', authority: new PointAuthority(p, pointDir) });
    await new Promise<void>((r) => server!.listen(0, '127.0.0.1', () => r()));
    const url = `http://127.0.0.1:${(server!.address() as AddressInfo).port}`;
    await a.call('sync.configure', { url, profile: 'poste' });
    const tok = await a.call('sync.issueAccountToken', { accountId: camille.id, bootstrapToken: BOOT });
    await a.call('sync.setToken', { token: tok.token });
    await a.call('sync.register');
    const b = app('Poste-B');
    await b.call('sync.join', { url, profile: 'poste', token: tok.token, directory: join(env.root, 'espaces', 'B') });
    await settle(a, b);
    const filesOf = (x: BackendApp) => x.requireSession().db.all<{ stored_path: string | null }>('SELECT stored_path FROM import_batches').map((r) => r.stored_path);
    expect(filesOf(a).filter(Boolean)).toHaveLength(1);
    const hasFile = (x: BackendApp) => {
      const dir = join(x.requireSession().info.directory, 'files', 'imports');
      return existsSync(dir) && readdirSync(dir, { recursive: true, withFileTypes: true }).some((e) => e.isFile());
    };
    expect(hasFile(a)).toBe(true);
    expect(hasFile(p), 'point').toBe(false);
    expect(hasFile(b), 'poste B').toBe(false);
    // La ligne du lot voyage, sans désigner de fichier absent (contrôle d'intégrité intact) ; le poste importateur garde le sien.
    expect(filesOf(p), 'point').toEqual([null]);
    expect(filesOf(b), 'poste B').toEqual([null]);
    expect(filesOf(a).filter(Boolean)).toHaveLength(1);
    for (const x of [p, b]) {
      const s = x.requireSession();
      expect(() => requireFilesOnDisk(s.db, s.info.directory), 'intégrité').not.toThrow();
    }
  }, 180_000);

  it('un lot fait après l’inscription : le fichier reste sur le poste importateur, sans fichier ni chemin ailleurs', async () => {
    const { a, b, p, alpha } = await montage();
    await importFile(a, alpha.id, csv('apres.csv', 'Clé;Titre\nPRJ-1;Premier\n'));
    await settle(a, b);
    const stored = (x: BackendApp) => x.requireSession().db.all<{ stored_path: string | null }>('SELECT stored_path FROM import_batches').map((r) => r.stored_path);
    expect(stored(a).filter(Boolean)).toHaveLength(1);
    expect(stored(b)).toEqual([null]);
    expect(stored(p)).toEqual([null]);
    const hasFile = (x: BackendApp) => {
      const dir = join(x.requireSession().info.directory, 'files', 'imports');
      return existsSync(dir) && readdirSync(dir, { recursive: true, withFileTypes: true }).some((e) => e.isFile());
    };
    expect(hasFile(a)).toBe(true);
    expect(hasFile(b)).toBe(false);
    expect(hasFile(p)).toBe(false);
  }, 180_000);
});

describe('REP-IMP-3 J : le plan journalisé ne contient que le nécessaire', () => {
  it('ni empreinte du fichier, ni valeur brute d’une cellule en erreur, ni correspondance d’une colonne exclue, ni ligne ignorée', async () => {
    const { a, b, alpha } = await montage();
    const path = csv('minimum.csv', 'Clé;Titre;Statut;Secret\nPRJ-1;Premier ticket;;OK-1\nPRJ-2;Second ticket;inconnu-brut;OK-2\n');
    const settings = {
      mapping: ['externalKey', 'title', 'state', ''],
      externalSource: 'jira',
      valueMappings: { 'field:secret': { 'OK-1': 'a', 'OK-2': 'MOT-DE-PASSE-EXCLU' } },
      decisions: {},
    };
    await importFile(a, alpha.id, path, settings);
    await settle(a, b);
    const stored = a.requireSession().db.get<{ params: string }>("SELECT params FROM sync_ops WHERE method = 'imports.apply'")!.params;
    const sent = JSON.parse(stored) as { source: { sha256: unknown; size: unknown; name: string }; rows: { outcome: string; title: string; message: string | null }[] };
    expect(sent.source.sha256).toBeNull();
    expect(sent.source.size).toBeNull();
    expect(sent.source.name).toBe('minimum.csv');
    expect(stored).not.toContain('MOT-DE-PASSE-EXCLU');
    expect(stored).not.toContain('inconnu-brut');
    const lotA = (await a.call('imports.list', { projectId: alpha.id }))[0]!;
    const onA = await a.call('imports.get', { id: lotA.id });
    // Le poste importateur garde son compte rendu complet.
    expect(onA.rows.find((r) => r.outcome === 'error')?.title).not.toBe('');
  }, 120_000);
});

/* ------------------------------------------------------------------------------------------------ P3 */

describe('REP-IMP-3 K : heures d’écriture d’un lot rejoué', () => {
  it('les éléments importés portent les mêmes heures sur le poste importateur, le point et l’autre poste', async () => {
    const { a, b, p, alpha } = await montage();
    await importFile(a, alpha.id, csv('heures.csv', 'Clé;Titre\nPRJ-1;Premier ticket\nPRJ-2;Second ticket\nPRJ-3;Troisième\n'));
    await settle(a, b);
    const times = (x: BackendApp) => x.requireSession().db.all<{ id: string; created_at: string; updated_at: string; deleted_at: string | null }>('SELECT id, created_at, updated_at, deleted_at FROM items ORDER BY ref');
    expect(times(a)).toHaveLength(3);
    expect(times(b)).toEqual(times(a));
    expect(times(p)).toEqual(times(a));
    // Même instant pour l'annulation (suppression logique des éléments).
    const lot = (await a.call('imports.list', { projectId: alpha.id }))[0]!;
    await a.call('imports.revert', { id: lot.id, reason: 'Essai' });
    await settle(a, b);
    expect(times(a).every((r) => r.deleted_at !== null)).toBe(true);
    expect(times(b)).toEqual(times(a));
    expect(times(p)).toEqual(times(a));
  }, 120_000);
});

describe('REP-IMP-3 L : annulation d’un lot jamais partagé avec l’équipe', () => {
  it('un lot importé avant la version (jamais journalisé sous imports.apply) est refusé clairement, rien n’est annulé ni journalisé', async () => {
    const { a, b, alpha } = await montage();
    const batch = await importFile(a, alpha.id, csv('ancien.csv', 'Clé;Titre\nPRJ-1;Premier ticket\n'));
    // Un lot d'avant REP-IMP-2 : son opération était locale (`imports.execute`, chemin du poste), jamais envoyée.
    a.requireSession().db.run("UPDATE sync_ops SET method = 'imports.execute', params = NULL, state = 'local', reason = 'local-path' WHERE method = 'imports.apply'");
    await settle(a, b);
    expect(live(b)).toHaveLength(0);
    const before = (await journal(a)).length;
    await expect(a.call('imports.revert', { id: batch.id, reason: 'Essai' })).rejects.toMatchObject({ message: expect.stringContaining('importé avant') });
    expect(live(a)).toHaveLength(1);
    expect((await journal(a)).length).toBe(before);
  }, 120_000);
});
