/**
 * D2B, étape 6 (UC-42) : pièces jointes d'une carte sur plusieurs postes et un point réels, en processus (modèles :
 * `meetings-attachments.test.ts`, `sync-etat-reduit-fichiers-objets.test.ts`, `sec-replay-noyau-identifiants.test.ts`). Postes : A
 * (Camille, administratrice), N (Nina, écriture sur Alpha seulement), R (Rémi, lecture sur Alpha), un point réel ; projet Beta
 * sans Nina ni Rémi. Preuves : octets identiques d'un poste à l'autre par le point, **une seule opération captée** en forme
 * `fileRef`, retrait suivi, dossier de la carte absent de l'état réduit d'un compte qui ne lit pas son projet (hypothèse
 * `objectFileDirs` sur `items`), identifiants et chemins forgés refusés sans rien écrire hors de `files/cards/<carte>/`,
 * opérations forgées d'usage (21ᵉ pièce, programme, carte de réunion) refusées au point, droit retiré, poste ancien.
 */
import { createHash } from 'node:crypto';
import { existsSync, mkdtempSync, readFileSync, readdirSync, statSync, unlinkSync, writeFileSync } from 'node:fs';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { join, relative, sep } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { MemorySecretStore } from '../../src/backend/app/secrets';
import { BACKEND_MODULES } from '../../src/backend/modules/registry';
import type { BackendModule, ModuleContext } from '../../src/backend/modules/types';
import { openPointWorkspace, PointAuthority } from '../../src/backend/sync-server/authority';
import { createSyncServer } from '../../src/backend/sync-server/server';
import { CARD_FILE_MAX_PER_ITEM } from '../../src/core/domain/card-notes';
import { newId } from '../../src/core/domain/ids';
import { testEnv, type TestEnv } from '../helpers/backend';

const BOOT = 'jeton-d-amorcage-du-point-0123456789-abcdef';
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

function app(name: string, modules: readonly BackendModule[] = BACKEND_MODULES): BackendApp {
  const wrapped: BackendModule[] = modules.map((m) => (m.createHandlers ? { ...m, createHandlers: (ctx: ModuleContext) => m.createHandlers!(ctx) } : m));
  return env.makeApp({ settingsDir: join(env.root, `reglages-${name}`), defaultWorkspacesDir: join(env.root, 'espaces'), defaultUserName: name, secrets: new MemorySecretStore(), modules: wrapped });
}
const q = <T>(x: BackendApp, sql: string, ...args: unknown[]) => x.requireSession().db.all<T>(sql, ...args);
const dirOf = (x: BackendApp) => x.requireSession().info.directory;
const sha = (b: Buffer | string) => createHash('sha256').update(b).digest('hex');
const failedHere = (x: BackendApp) => q<{ method: string; error: string }>(x, `SELECT method, error FROM sync_received WHERE outcome = 'failed'`);

interface Line { id: string; item_id: string; project_id: string; file_name: string; relative_path: string; size: number; sha256: string; added_by: string }
const LINES = (x: BackendApp): Line[] => q<Line>(x, 'SELECT id, item_id, project_id, file_name, relative_path, size, sha256, added_by FROM card_files ORDER BY id');
/** Pièces du projet Alpha seulement : Nina et Rémi ne lisent pas Beta. */
const ALPHA = (w: { alpha: { id: string } }, x: BackendApp): Line[] => LINES(x).filter((l) => l.project_id === w.alpha.id);

function filesOf(directory: string, sub = 'files'): string[] {
  const out: string[] = [];
  const walk = (abs: string) => {
    if (!existsSync(abs)) return;
    for (const name of readdirSync(abs)) {
      const p = join(abs, name);
      if (statSync(p).isDirectory()) walk(p);
      else out.push(relative(directory, p).split(sep).join('/'));
    }
  };
  walk(join(directory, sub));
  return out.sort();
}

async function world(opts: { modulesN?: readonly BackendModule[] } = {}) {
  env = testEnv();
  const root = env.root;
  const a = app('A');
  await a.call('workspace.create', { directory: join(root, 'espaces', 'A'), name: 'Équipe' });
  const camille = (await a.call('access.enableTeam', { confirm: true, accountName: 'Camille' })).currentAccount!;
  const nina = await a.call('access.createAccount', { name: 'Nina' });
  const remi = await a.call('access.createAccount', { name: 'Rémi' });
  const alpha = await a.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' });
  const beta = await a.call('projects.create', { name: 'Beta', methodKey: 'builtin.simple' });
  const writer = await a.call('access.createRole', { name: 'Écriture', permissions: [{ grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'workspace' } }, { grant: { kind: 'nature', nature: 'write' }, scope: { kind: 'workspace' } }] });
  const reader = await a.call('access.createRole', { name: 'Lecture', permissions: [{ grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'workspace' } }] });
  const ninaAssign = await a.call('access.assign', { accountId: nina.id, roleId: writer.id, scope: { kind: 'project', projectId: alpha.id } });
  await a.call('access.assign', { accountId: remi.id, roleId: reader.id, scope: { kind: 'project', projectId: alpha.id } });
  const cardAlpha = await a.call('items.create', { projectId: alpha.id, typeKey: 'action', title: 'Carte Alpha' });
  const cardBeta = await a.call('items.create', { projectId: beta.id, typeKey: 'action', title: 'Carte Beta' });
  const meeting = await a.call('items.create', { projectId: alpha.id, typeKey: 'reunion', title: 'Copil', fields: { date_reunion: '2026-10-12' } });
  const srcBeta = join(root, 'beta-secret.txt');
  writeFileSync(srcBeta, 'CONTENU CONFIDENTIEL DE BETA');
  await a.call('cardfile.add', { itemId: cardBeta.id, sourcePath: srcBeta });
  const srcAlpha = join(root, 'alpha-initial.txt');
  writeFileSync(srcAlpha, 'CONTENU INITIAL D ALPHA');
  await a.call('cardfile.add', { itemId: cardAlpha.id, sourcePath: srcAlpha });
  const archive = join(root, 'etat-initial.zip');
  await a.call('backup.create', { destination: archive });
  const p = app('Point');
  const pointDir = join(root, 'point');
  await openPointWorkspace(p, pointDir, archive);
  authority = new PointAuthority(p, pointDir);
  server = createSyncServer({ token: BOOT, host: '127.0.0.1', authority });
  await new Promise<void>((r) => server!.listen(0, '127.0.0.1', () => r()));
  const url = `http://127.0.0.1:${(server!.address() as AddressInfo).port}`;
  await a.call('sync.configure', { url, profile: 'poste' });
  await a.call('sync.setToken', { token: (await a.call('sync.issueAccountToken', { accountId: camille.id, bootstrapToken: BOOT })).token });
  await a.call('sync.register');
  const join_ = async (name: string, accountId: string, modules?: readonly BackendModule[]) => {
    const x = app(name, modules);
    const token = (await a.call('sync.issueAccountToken', { accountId, bootstrapToken: BOOT })).token;
    await x.call('sync.join', { url, profile: 'poste', token, directory: join(root, 'espaces', name) });
    await x.call('access.selectAccount', { accountId });
    return x;
  };
  const n = await join_('N', nina.id, opts.modulesN);
  const r = await join_('R', remi.id);
  const sync = async (x: BackendApp) => {
    const run = await x.call('sync.syncNow');
    expect(run).toMatchObject({ ok: true, receivedFailed: 0 });
    expect(failedHere(x)).toEqual([]);
    return run;
  };
  const settle = async (...xs: BackendApp[]) => {
    for (let i = 0; i < 3; i++) for (const x of xs) await sync(x);
  };
  return { root, a, n, r, p, pointDir, url, camille, nina, remi, alpha, beta, cardAlpha, cardBeta, meeting, ninaAssign, sync, settle };
}
type World = Awaited<ReturnType<typeof world>>;

const src = (w: World, name: string, content: string | Buffer) => {
  const p = join(w.root, name);
  writeFileSync(p, content);
  return p;
};

interface OpRow { id: string; method: string; params: string | null; created_ids: string }
const opsOf = (x: BackendApp, method: string) => q<OpRow>(x, 'SELECT id, method, params, created_ids FROM sync_ops WHERE method = ? ORDER BY rowid', method);
function forge(a: BackendApp, from: OpRow, id: string, params: unknown, createdIds: string[]): void {
  a.requireSession().db.run(
    `INSERT INTO sync_ops (id, method, params, created_ids, base_revs, account_id, account_name, at, hlc, node, state, reason, transactions, error, point_seq, updated_at)
     SELECT ?, method, ?, ?, base_revs, account_id, account_name, at, NULL, node, 'pending', NULL, transactions, NULL, NULL, updated_at FROM sync_ops WHERE id = ?`,
    id, JSON.stringify(params), JSON.stringify(createdIds), from.id,
  );
}
const stateOf = (x: BackendApp, id: string) => {
  const r = q<{ state: string; error: string | null }>(x, 'SELECT state, error FROM sync_ops WHERE id = ?', id)[0];
  return r ? { state: r.state, error: r.error ? (JSON.parse(r.error) as { code: string }) : undefined } : undefined;
};

describe('D2B : pièces jointes sur plusieurs postes et un point', () => {
  it('hypothèse objectFileDirs sur « items » (étape 6, premier essai) : l’état réduit d’un compte qui ne lit pas Beta n’a ni la ligne ni le dossier ni le contenu de sa carte ; celui d’Alpha y est', async () => {
    const w = await world();
    const served = await authority!.snapshot({ accountId: w.nina.id, accountName: 'Nina', active: true }, { reduced: true });
    expect(served.reduced).toBe(true);
    const dir = join(mkdtempSync(join(w.root, 'servi-')), 'espace');
    try {
      await app('Inspection').call('backup.restore', { path: served.file, directory: dir });
    } finally {
      unlinkSync(served.file);
    }
    const files = filesOf(dir);
    expect(files.filter((f) => f.startsWith(`files/cards/${w.cardBeta.id}/`))).toEqual([]);
    expect(files.filter((f) => f.startsWith(`files/cards/${w.cardAlpha.id}/`))).toHaveLength(1);
    expect(files.some((f) => f === `files/.contents/${sha('CONTENU CONFIDENTIEL DE BETA')}`)).toBe(false);
    expect(files.some((f) => f === `files/.contents/${sha('CONTENU INITIAL D ALPHA')}`)).toBe(true);
    for (const f of files) expect(readFileSync(join(dir, f)).toString('latin1')).not.toContain('CONFIDENTIEL DE BETA');
    // Nina et Rémi (postes joints sur cet état réduit) n'ont rien de Beta sur leur disque.
    for (const x of [w.n, w.r]) expect(filesOf(dirOf(x)).filter((f) => f.startsWith(`files/cards/${w.cardBeta.id}/`))).toEqual([]);
  }, 240_000);

  it('un fichier ajouté sur A arrive sur N et R à l’octet (même code de contrôle, même chemin dérivé) ; une seule opération captée, en forme fileRef ; retiré sur A : ligne et fichier retirés partout', async () => {
    const w = await world();
    const bytes = Buffer.from('%PDF-1.4 pièce de la carte\n'.repeat(400));
    const before = opsOf(w.a, 'cardfile.add').length;
    const list = await w.a.call('cardfile.add', { itemId: w.cardAlpha.id, sourcePath: src(w, 'plan.pdf', bytes) });
    const added = list.files.find((f) => f.fileName === 'plan.pdf')!;
    const ops = opsOf(w.a, 'cardfile.add').slice(before);
    expect(ops).toHaveLength(1);
    const params = JSON.parse(ops[0]!.params!) as Record<string, unknown>;
    expect(Object.keys(params).sort()).toEqual(['fileRef', 'itemId', 'projectId']);
    expect(JSON.stringify(params)).not.toContain(w.root);
    expect(q(w.a, `SELECT id FROM sync_ops WHERE params LIKE '%sourcePath%'`)).toEqual([]);
    await w.settle(w.a, w.n, w.r);
    for (const x of [w.a, w.n, w.r, w.p]) {
      const line = LINES(x).find((l) => l.id === added.id)!;
      expect(line, 'ligne').toMatchObject({ file_name: 'plan.pdf', sha256: sha(bytes), size: bytes.length, added_by: 'Camille', project_id: w.alpha.id });
      expect(line.relative_path).toBe(`files/cards/${w.cardAlpha.id}/${added.id}-plan.pdf`);
    }
    for (const x of [w.a, w.n, w.r]) expect(readFileSync(join(dirOf(x), 'files', 'cards', w.cardAlpha.id, `${added.id}-plan.pdf`))).toEqual(bytes);
    const onN = (await w.n.call('cardfile.list', { itemId: w.cardAlpha.id })).files.find((f) => f.id === added.id)!;
    expect(onN).toMatchObject({ state: 'available', contentHere: true, program: false });
    expect(LINES(w.n)).toEqual(ALPHA(w, w.a));
    expect(LINES(w.r)).toEqual(ALPHA(w, w.a));

    await w.a.call('cardfile.remove', { id: added.id });
    await w.settle(w.a, w.n, w.r);
    for (const x of [w.a, w.n, w.r, w.p]) expect(LINES(x).find((l) => l.id === added.id)).toBeUndefined();
    for (const x of [w.a, w.n, w.r]) expect(existsSync(join(dirOf(x), 'files', 'cards', w.cardAlpha.id, `${added.id}-plan.pdf`))).toBe(false);
    expect(LINES(w.n)).toEqual(ALPHA(w, w.a));
  }, 240_000);

  it('poste hors ligne puis reconnexion : les octets de deux pièces sont transférés ; une ligne reçue sans son fichier est « pas encore arrivé », jamais un échec', async () => {
    const w = await world();
    const one = Buffer.from('première pièce'.repeat(50));
    const two = Buffer.from('seconde pièce'.repeat(50));
    await w.a.call('cardfile.add', { itemId: w.cardAlpha.id, sourcePath: src(w, 'un.txt', one) });
    await w.a.call('cardfile.add', { itemId: w.cardAlpha.id, sourcePath: src(w, 'deux.txt', two) });
    await w.settle(w.a);
    // N ne s'est pas synchronisé : rien chez elle ; elle se reconnecte.
    expect(LINES(w.n).filter((l) => l.file_name === 'un.txt')).toEqual([]);
    await w.settle(w.n);
    const got = (await w.n.call('cardfile.list', { itemId: w.cardAlpha.id })).files;
    expect(got.map((f) => f.fileName).sort()).toEqual(['alpha-initial.txt', 'deux.txt', 'un.txt']);
    expect(got.every((f) => f.state === 'available')).toBe(true);
    const fileOf = (x: BackendApp, f: { id: string; fileName: string }) => readFileSync(join(dirOf(x), 'files', 'cards', w.cardAlpha.id, `${f.id}-${f.fileName}`));
    expect(fileOf(w.n, got.find((f) => f.fileName === 'un.txt')!)).toEqual(one);
    // Ligne reçue avant son fichier : lue « pas encore arrivé » (fichier absent, contenu absent du poste).
    const id = '01990000-0000-7000-8000-0000000000dd';
    w.n.requireSession().db.run(
      `INSERT INTO card_files (id, item_id, project_id, file_name, relative_path, size, sha256, added_at, added_by) VALUES (?, ?, ?, 'attendu.pdf', ?, 10, ?, 'now', 'Camille')`,
      id, w.cardAlpha.id, w.alpha.id, `files/cards/${w.cardAlpha.id}/${id}-attendu.pdf`, 'f'.repeat(64),
    );
    const waiting = (await w.n.call('cardfile.list', { itemId: w.cardAlpha.id })).files.find((f) => f.id === id)!;
    expect(waiting).toMatchObject({ state: 'missing', contentHere: false });
    w.n.requireSession().db.run('DELETE FROM card_files WHERE id = ?', id);
  }, 240_000);

  it('identifiants forgés (pièce et carte) : refusés sans arrêter la file, rien d’écrit hors de files/cards/<carte>/', async () => {
    const w = await world();
    await w.a.call('cardfile.add', { itemId: w.cardAlpha.id, sourcePath: src(w, 'modele.txt', 'modèle de l’opération') });
    await w.settle(w.a, w.n);
    const template = opsOf(w.a, 'cardfile.add').at(-1)!;
    const params = JSON.parse(template.params!) as Record<string, unknown>;
    const HOSTILE = ['../x', '..\\x', '/etc/passwd', 'C:\\Windows\\x', 'CON', 'a\0b', '.'.repeat(64), '..'];
    const before = (x: BackendApp) => filesOf(dirOf(x));
    const snapshot = [w.a, w.n, w.p].map(before);
    for (const [i, hostile] of HOSTILE.entries()) forge(w.a, template, `op-forgee-piece-${i}`, params, [hostile]);
    for (const [i, hostile] of HOSTILE.entries()) forge(w.a, template, `op-forgee-carte-${i}`, { ...params, itemId: hostile }, [newId()]);
    await w.a.call('sync.syncNow');
    for (let i = 0; i < HOSTILE.length; i++) {
      expect(stateOf(w.a, `op-forgee-piece-${i}`), HOSTILE[i]).toMatchObject({ state: 'refused' });
      expect(stateOf(w.a, `op-forgee-carte-${i}`), HOSTILE[i]).toMatchObject({ state: 'refused' });
    }
    // une opération saine envoyée ensuite passe : la file n'est pas arrêtée
    await w.a.call('cardfile.add', { itemId: w.cardAlpha.id, sourcePath: src(w, 'apres.txt', 'après les refus') });
    await w.settle(w.a, w.n);
    expect(LINES(w.n).some((l) => l.file_name === 'apres.txt')).toBe(true);
    for (const x of [w.a, w.n, w.p]) {
      for (const f of filesOf(dirOf(x))) expect(f.includes('..'), f).toBe(false);
      expect(LINES(x).every((l) => l.relative_path.startsWith(`files/cards/${l.item_id}/`))).toBe(true);
    }
    expect(filesOf(dirOf(w.a)).filter((f) => !f.startsWith('files/cards/') && !f.startsWith('files/.contents/'))).toEqual(snapshot[0]!.filter((f) => !f.startsWith('files/cards/') && !f.startsWith('files/.contents/')));
    void before;
  }, 240_000);

  it('fileRef d’un autre projet que celui de la carte : refusé ; droit de Nina retiré entre le geste et l’envoi : rien accepté au point, le fichier est gardé au dossier de récupération', async () => {
    const w = await world();
    await w.settle(w.a, w.n);
    await w.n.call('cardfile.add', { itemId: w.cardAlpha.id, sourcePath: src(w, 'garde.txt', 'FICHIER A GARDER APRES LA PERTE DU DROIT') });
    const template = opsOf(w.n, 'cardfile.add').at(-1)!;
    const params = JSON.parse(template.params!) as Record<string, unknown>;
    forge(w.n, template, 'op-forgee-autre-projet', { ...params, projectId: w.beta.id }, [newId()]);
    await w.n.call('access.selectAccount', { accountId: w.nina.id }); // sans effet : même compte
    // Nina perd son droit avant d'envoyer.
    await w.a.call('access.unassign', { id: w.ninaAssign.id });
    await w.settle(w.a);
    await w.n.call('sync.syncNow');
    await w.settle(w.a);
    for (const x of [w.a, w.p, w.r]) expect(LINES(x).some((l) => l.file_name === 'garde.txt')).toBe(false);
    for (const x of [w.a, w.p]) expect(filesOf(dirOf(x)).some((f) => f === `files/.contents/${sha('FICHIER A GARDER APRES LA PERTE DU DROIT')}`)).toBe(false);
    const kept = q<{ kind: string; sha256: string | null }>(w.n, `SELECT kind, sha256 FROM sync_recovery_items`);
    expect(kept.some((k) => k.sha256 === sha('FICHIER A GARDER APRES LA PERTE DU DROIT'))).toBe(true);
    expect(stateOf(w.n, 'op-forgee-autre-projet')?.state).not.toBe('applied');
  }, 240_000);

  it('opérations forgées d’usage envoyées telles quelles : 21ᵉ pièce, nom .exe, carte de réunion refusés au point, jamais distribués', async () => {
    const w = await world();
    await w.n.call('cardfile.add', { itemId: w.cardAlpha.id, sourcePath: src(w, 'modele2.txt', 'MODELE DE L OPERATION FORGEE') });
    await w.settle(w.a, w.n, w.r);
    const template = opsOf(w.n, 'cardfile.add').at(-1)!;
    const params = JSON.parse(template.params!) as { fileRef: { sha256: string; size: number; fileName: string }; itemId: string; projectId: string };
    // Nom .exe et carte de réunion d'abord (la carte est loin de sa borne : seul l'usage interdit explique le refus).
    forge(w.n, template, 'op-forgee-exe', { ...params, fileRef: { ...params.fileRef, fileName: 'outil.exe' } }, [newId()]);
    forge(w.n, template, 'op-forgee-reunion', { ...params, itemId: w.meeting.id }, [newId()]);
    await w.n.call('sync.syncNow');
    expect(stateOf(w.n, 'op-forgee-exe')).toMatchObject({ state: 'refused', error: { code: 'VALIDATION' } });
    expect(stateOf(w.n, 'op-forgee-reunion')).toMatchObject({ state: 'refused', error: { code: 'VALIDATION' } });
    // 21ᵉ : la carte porte déjà 20 pièces (lignes posées à l'identique sur tous les postes, sans fichier).
    for (const x of [w.a, w.n, w.r, w.p]) {
      const have = Number(q<{ n: number }>(x, 'SELECT COUNT(*) AS n FROM card_files WHERE item_id = ?', w.cardAlpha.id)[0]!.n);
      for (let i = have; i < CARD_FILE_MAX_PER_ITEM; i++) {
        const id = `01990000-0000-7000-8000-${String(i + 1).padStart(12, '0')}`;
        x.requireSession().db.run(
          `INSERT INTO card_files (id, item_id, project_id, file_name, relative_path, size, sha256, added_at, added_by) VALUES (?, ?, ?, ?, ?, 1, ?, 'now', 'x')`,
          id, w.cardAlpha.id, w.alpha.id, `f${i}.txt`, `files/cards/${w.cardAlpha.id}/${id}-f${i}.txt`, 'e'.repeat(64),
        );
      }
    }
    forge(w.n, template, 'op-forgee-21', params, [newId()]);
    await w.n.call('sync.syncNow');
    expect(stateOf(w.n, 'op-forgee-21')).toMatchObject({ state: 'refused', error: { code: 'VALIDATION' } });
    await w.a.call('sync.syncNow');
    await w.r.call('sync.syncNow');
    for (const x of [w.a, w.r, w.p]) {
      expect(LINES(x).some((l) => l.file_name === 'outil.exe')).toBe(false);
      expect(LINES(x).filter((l) => l.item_id === w.cardAlpha.id)).toHaveLength(CARD_FILE_MAX_PER_ITEM);
      expect(LINES(x).some((l) => l.item_id === w.meeting.id)).toBe(false);
    }
  }, 240_000);

  it('compte en lecture : reçoit les pièces, n’en émet pas ; carte supprimée puis restaurée : les pièces reviennent', async () => {
    const w = await world();
    await w.a.call('cardfile.add', { itemId: w.cardAlpha.id, sourcePath: src(w, 'lue.txt', 'pièce lue par Rémi') });
    await w.settle(w.a, w.n, w.r);
    expect((await w.r.call('cardfile.list', { itemId: w.cardAlpha.id })).files.some((f) => f.fileName === 'lue.txt' && f.state === 'available')).toBe(true);
    await expect(w.r.call('cardfile.add', { itemId: w.cardAlpha.id, sourcePath: src(w, 'refusee.txt', 'x') })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    expect(opsOf(w.r, 'cardfile.add')).toEqual([]);
    const cur = await w.a.call('items.get', { id: w.cardAlpha.id });
    const deleted = await w.a.call('items.delete', { id: w.cardAlpha.id, rev: cur.rev });
    await w.settle(w.a, w.n, w.r);
    await expect(w.n.call('cardfile.add', { itemId: w.cardAlpha.id, sourcePath: src(w, 'pendant.txt', 'x') })).rejects.toMatchObject({ code: 'IMMUTABLE' });
    await w.a.call('items.restore', { id: w.cardAlpha.id, rev: deleted.rev });
    await w.settle(w.a, w.n, w.r);
    for (const x of [w.n, w.r]) expect((await x.call('cardfile.list', { itemId: w.cardAlpha.id })).files.map((f) => f.fileName)).toContain('lue.txt');
  }, 240_000);

  it('poste plus ancien (sans cardfile.add) : l’opération est sautée et tracée, sans arrêt (R-ANCIEN)', async () => {
    const older = BACKEND_MODULES.map((m) =>
      m.id === 'cardfiles'
        ? { ...m, createHandlers: (ctx: ModuleContext) => { const h = { ...m.createHandlers!(ctx) }; delete (h as Record<string, unknown>)['cardfile.add']; return h; } }
        : m,
    );
    const w = await world({ modulesN: older });
    await w.a.call('cardfile.add', { itemId: w.cardAlpha.id, sourcePath: src(w, 'ancien.txt', 'pièce pour un poste ancien') });
    const later = await w.a.call('items.create', { projectId: w.alpha.id, typeKey: 'action', title: 'Après' });
    for (let i = 0; i < 3; i++) for (const x of [w.a, w.n]) await x.call('sync.syncNow');
    const journal = await w.n.call('sync.journal');
    // Le poste ancien saute l'opération et la trace « reçue non appliquée » (le journal ne la liste que le cycle où elle arrive).
    expect(failedHere(w.n).map((f) => [f.method, JSON.parse(f.error)])).toEqual([['cardfile.add', { code: 'UNSUPPORTED', message: 'Opération inconnue : cardfile.add.' }]]);
    expect(journal.divergences).toEqual([]);
    expect(LINES(w.n).some((l) => l.file_name === 'ancien.txt')).toBe(false);
    expect(q(w.n, 'SELECT id FROM items WHERE id = ?', later.id)).toHaveLength(1);
  }, 240_000);
});
