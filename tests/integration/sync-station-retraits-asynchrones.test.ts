/**
 * Point ouvert de CORR-WIN-RETRAITS (chantier retraits-async, 2026-10-16) : `removeStationData` et
 * `pruneUndesignatedContents` (sync/station.ts), et la réduction par portée qui les suit au point (`reduceToScope`,
 * sync/reduced.ts), attendaient de façon synchrone entre deux essais d'un retrait refusé par un vrai verrou (antivirus,
 * indexation : `Atomics.wait`, jusqu'à 1,4 s par élément) : fil du processus principal d'Electron gelé pendant
 * `sync.join`, point qui ne servait plus rien (pas même sa santé) pendant la fabrication d'un état réduit ou son premier
 * démarrage. Désormais reprises asynchrones (`rmWithRetryAsync`) : mêmes essais (8, LK5-3, Q6), mêmes attentes
 * (50 ms × n), même trace et même erreur finale ; seules les attentes rendent la main.
 *
 * Mesure : une minuterie de 5 ms bat pendant le parcours ; chaque refus imité est daté. Une attente synchrone ne laisse
 * passer **aucun** battement entre deux refus (tous les essais tiennent dans un seul appel) ; une attente asynchrone en
 * laisse passer au moins un entre chaque refus. Au point, une demande de santé lancée au premier refus doit être servie
 * avant le dernier refus.
 *
 * Verrou imité à la frontière du système de fichiers (`vi.mock('node:fs')`, primitives de `removeTreeSync` et `rmSync`) :
 * `count` refus `EBUSY` sur les chemins `match`, puis le passage. Comportement réel sous Windows non vérifié ici.
 */
import { createHash } from 'node:crypto';
import { existsSync, lstatSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';

interface Lock {
  match: RegExp;
  code: string;
  count: number;
  /** Heure (`performance.now()`) de chaque refus. */
  times: number[];
  /** Geste lancé au premier refus (demande de santé au point). */
  onFirst?: () => void;
}
const fault = vi.hoisted(() => ({ locks: [] as Lock[] }));
vi.mock('node:fs', async (importOriginal) => {
  const real = await importOriginal<typeof import('node:fs')>();
  const refuse = (path: string, syscall: string): void => {
    for (const l of fault.locks) {
      if (l.count > 0 && l.match.test(path)) {
        l.count -= 1;
        l.times.push(performance.now());
        if (l.times.length === 1) l.onFirst?.();
        throw Object.assign(new Error(`${l.code}: resource busy or locked, ${syscall} '${path}'`), { code: l.code, syscall, path });
      }
    }
  };
  const rmSync: typeof real.rmSync = (path, options) => (refuse(String(path), 'rm'), real.rmSync(path, options));
  const unlinkSync: typeof real.unlinkSync = (path) => (refuse(String(path), 'unlink'), real.unlinkSync(path));
  const rmdirSync: typeof real.rmdirSync = (path, options) => (refuse(String(path), 'rmdir'), real.rmdirSync(path, options));
  return { ...real, default: { ...real, rmSync, unlinkSync, rmdirSync }, rmSync, unlinkSync, rmdirSync };
});

import type { BackendApp } from '../../src/backend/app/backend-app';
import { MemorySecretStore } from '../../src/backend/app/secrets';
import { BACKEND_MODULES } from '../../src/backend/modules/registry';
import { preparationDirOf, pruneUndesignatedContents } from '../../src/backend/modules/sync/station';
import { openPointWorkspace, PointAuthority } from '../../src/backend/sync-server/authority';
import { createSyncServer } from '../../src/backend/sync-server/server';
import { removeTreeSync } from '../../src/backend/util/files';
import { workspacePaths } from '../../src/backend/workspace/layout';
import { testEnv, type TestEnv } from '../helpers/backend';

const BOOT = 'jeton-d-amorcage-du-point-0123456789-abcdef';
/** Essais de `rmWithRetry` / `rmWithRetryAsync` (revue LK5-3) ; attentes de 50 ms × n entre deux essais. */
const ATTEMPTS = 8;
/** Verrou passager : refusé à 7 essais, permis au 8ᵉ (dernier essai des reprises). */
const PASSING = ATTEMPTS - 1;
const sha = (text: string) => createHash('sha256').update(text).digest('hex');
const PIECES = { alpha: 'Pièce du projet Alpha', beta: 'Pièce du projet Beta', orphan: 'Pièce retirée de la réunion' };
/** Mode relevé d'un contenu du magasin rangé en lecture seule (sous Windows, `stat` ne rend que l'attribut). */
const RO = process.platform === 'win32' ? 0o444 : 0o400;
/** Point « ancien » : aucune donnée déclarée propre au poste par l'enregistrement (son état contient l'audio). */
const OLD_MODULES = BACKEND_MODULES.map((m) => (m.id === 'recordings' ? { ...m, replication: {} } : m));
const needle = Buffer.alloc(4096, 7);

let env: TestEnv;
let root: string;
const servers: Server[] = [];
const authorities: PointAuthority[] = [];
let journal: string[] = [];
afterEach(async () => {
  fault.locks.splice(0);
  vi.restoreAllMocks();
  for (const s of servers.splice(0)) {
    s.closeAllConnections?.();
    await new Promise<void>((r) => s.close(() => r()));
  }
  for (const a of authorities.splice(0)) a.close();
  try {
    env.cleanup();
  } catch {
    removeTreeSync(env.root);
  }
});

function start(): void {
  env = testEnv();
  root = env.root;
  journal = [];
  const original = console.error.bind(console);
  vi.spyOn(console, 'error').mockImplementation((...args: unknown[]) => {
    journal.push(args.map(String).join(' '));
    original(...args);
  });
}

function app(name: string, modules?: typeof BACKEND_MODULES): BackendApp {
  return env.makeApp({ settingsDir: join(root, `reglages-${name}`), defaultWorkspacesDir: join(root, 'espaces'), defaultUserName: name, secrets: new MemorySecretStore(), ...(modules ? { modules } : {}) });
}

function lock(match: RegExp, count: number, onFirst?: () => void): Lock {
  const l: Lock = { match, code: 'EBUSY', count, times: [], ...(onFirst ? { onFirst } : {}) };
  fault.locks.push(l);
  return l;
}

/** Chemin d'un contenu du magasin (`files/.contents/<empreinte>`), pour une expression régulière. */
const contentPath = (hash: string) => `[\\\\/]files[\\\\/]\\.contents[\\\\/]${hash}$`;

/** Magasin des contenus d'un espace : empreinte → droits (absent : `{}`). */
function storeOf(dir: string): Record<string, number> {
  const contents = workspacePaths(dir).contents;
  if (!existsSync(contents)) return {};
  return Object.fromEntries(readdirSync(contents).map((name) => [name, lstatSync(join(contents, name)).mode & 0o777]));
}

function audioBytesIn(dir: string): boolean {
  if (!existsSync(dir)) return false;
  const walk = (d: string): boolean => readdirSync(d, { withFileTypes: true }).some((e) => (e.isDirectory() ? walk(join(d, e.name)) : e.isFile() && readFileSync(join(d, e.name)).includes(needle)));
  return walk(dir);
}

async function attach(a: BackendApp, meetingId: string, name: string, text: string): Promise<{ id: string }> {
  const source = join(root, 'sources', name);
  mkdirSync(join(root, 'sources'), { recursive: true });
  writeFileSync(source, text);
  return a.call('meetings.addAttachment', { meetingId, sourcePath: source });
}

/**
 * A (Camille) : espace d'équipe à deux projets, une pièce jointe dans chacun, une pièce retirée (contenu resté au magasin,
 * désigné par rien) et un enregistrement audio (dossier `files/recordings`, propre au poste) ; Lou lit Alpha seul.
 */
async function origin() {
  start();
  const a = app('Camille');
  await a.call('workspace.create', { directory: join(root, 'espaces', 'A'), name: 'Équipe' });
  const alpha = (await a.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' })).id;
  const beta = (await a.call('projects.create', { name: 'Beta', methodKey: 'builtin.simple' })).id;
  const meetingAlpha = (await a.call('meetings.schedule', { projectId: alpha, title: 'Comité Alpha', date: '2026-10-01' })).meeting.id;
  await attach(a, meetingAlpha, 'alpha.txt', PIECES.alpha);
  await attach(a, (await a.call('meetings.schedule', { projectId: beta, title: 'Comité Beta', date: '2026-10-02' })).meeting.id, 'beta.txt', PIECES.beta);
  const removed = await attach(a, meetingAlpha, 'retiree.txt', PIECES.orphan);
  await a.call('meetings.removeAttachment', { id: removed.id });
  const audio = join(root, 'sources', 'comite.wav');
  writeFileSync(audio, Buffer.concat([Buffer.from('RIFF....WAVEfmt '), needle]));
  await a.call('recordings.setNotice', { notice: { purpose: 'Compte rendu', controller: 'Direction', recipients: 'Comité', contact: 'projet@exemple.invalid', other: '' } });
  await a.call('recordings.recordConsent', { meetingId: meetingAlpha, decision: 'granted', participantsInformed: true });
  await a.call('recordings.importAudio', { meetingId: meetingAlpha, sourcePath: audio });
  const camille = (await a.call('access.enableTeam', { confirm: true })).currentAccount!;
  const lou = await a.call('access.createAccount', { name: 'Lou' });
  const reader = await a.call('access.createRole', { name: 'Lecture', permissions: [{ grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'workspace' } }] });
  await a.call('access.assign', { accountId: lou.id, roleId: reader.id, scope: { kind: 'project', projectId: alpha } });
  const archive = join(root, 'etat-initial.zip');
  await a.call('backup.create', { destination: archive });
  expect(audioBytesIn(join(root, 'espaces', 'A'))).toBe(true);
  return { a, archive, alpha, beta, camille, lou };
}

/**
 * Point démarré sur l'archive et à l'écoute ; A inscrite sous le compte de Camille, sauf pour un point ancien
 * (`modules`) : son état garde des données propres au poste, que la concordance de l'inscription refuserait.
 */
async function point(o: Awaited<ReturnType<typeof origin>>, modules?: typeof BACKEND_MODULES) {
  const p = app('Point', modules);
  const pointDir = join(root, 'point');
  await openPointWorkspace(p, pointDir, o.archive);
  const authority = new PointAuthority(p, pointDir);
  authorities.push(authority);
  const server = createSyncServer({ token: BOOT, host: '127.0.0.1', authority });
  server.keepAliveTimeout = 120_000;
  servers.push(server);
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', () => r()));
  const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const token = async (accountId: string) =>
    ((await (await fetch(`${url}/v1/tokens`, { method: 'POST', headers: { authorization: `Bearer ${BOOT}`, 'content-type': 'application/json' }, body: JSON.stringify({ accountId }) })).json()) as { token: string }).token;
  if (!modules) {
    await o.a.call('sync.configure', { url, profile: 'poste' });
    await o.a.call('sync.setToken', { token: await token(o.camille.id) });
    await o.a.call('sync.register');
  }
  return { p, pointDir, url, token };
}

/**
 * Battements d'une minuterie de 5 ms pendant `task`, rapportés aux refus de `l` : `covered` = intervalles entre deux
 * refus consécutifs pendant lesquels la minuterie a battu (une attente synchrone : aucun) ; `gap` = plus long temps
 * sans battement entre le premier et le dernier refus (blocage du fil pendant les reprises).
 */
async function heartbeat<T>(l: Lock, label: string, task: () => Promise<T>): Promise<{ value: T; intervals: number; covered: number; gap: number }> {
  const beats: number[] = [];
  const timer = setInterval(() => beats.push(performance.now()), 5);
  let value: T;
  try {
    value = await task();
  } finally {
    clearInterval(timer);
  }
  const t = l.times;
  let covered = 0;
  for (let i = 0; i + 1 < t.length; i++) if (beats.some((b) => b > t[i]! && b < t[i + 1]!)) covered += 1;
  const marks = t.length ? [t[0]!, ...beats.filter((b) => b > t[0]! && b < t[t.length - 1]!), t[t.length - 1]!] : [];
  let gap = 0;
  for (let i = 0; i + 1 < marks.length; i++) gap = Math.max(gap, marks[i + 1]! - marks[i]!);
  const intervals = Math.max(0, t.length - 1);
  console.log(`MESURE-GEL ${label} : ${t.length} refus, ${covered}/${intervals} attentes avec battement, plus long blocage du fil pendant les reprises ${Math.round(gap)} ms`);
  return { value, intervals, covered, gap };
}

describe('retraits propres au poste face à un verrou passager : reprises sans geler le fil (chantier retraits-async)', () => {
  it('`pruneUndesignatedContents` : contenu non désigné verrouillé 7 fois puis permis : retiré, minuterie active entre chaque essai', async () => {
    start();
    const dir = join(root, 'espace');
    const contents = join(dir, 'files', '.contents');
    mkdirSync(contents, { recursive: true, mode: 0o700 });
    const kept = 'b'.repeat(64);
    const orphan = 'c'.repeat(64);
    writeFileSync(join(contents, kept), 'gardé', { mode: 0o400 });
    writeFileSync(join(contents, orphan), 'orphelin', { mode: 0o400 });
    const l = lock(new RegExp(contentPath(orphan)), PASSING);
    const r = await heartbeat(l, 'pruneUndesignatedContents, verrou passager', () => pruneUndesignatedContents(dir, new Set([kept])));
    expect(r.value).toBe(1);
    expect(l.times).toHaveLength(PASSING);
    // Avant la correction : 0 (attente synchrone, `Atomics.wait`). Une attente au moins par intervalle entre deux refus.
    expect(r.covered).toBe(r.intervals);
    expect(storeOf(dir)).toEqual({ [kept]: RO });
    expect(journal.filter((line) => line.startsWith('[sync] Retrait impossible'))).toEqual([]);
  });

  it('premier démarrage du point : contenu orphelin verrouillé 7 fois dans la préparation : point démarré, orphelin retiré, fil libre', { timeout: 120_000 }, async () => {
    const o = await origin();
    const espace = join(root, 'point', 'espace');
    const l = lock(new RegExp(`\\.espace\\.preparation-pos${contentPath(sha(PIECES.orphan))}`), PASSING);
    const p = app('Point');
    const r = await heartbeat(l, 'premier démarrage du point (removeStationData), verrou passager', () => openPointWorkspace(p, join(root, 'point'), o.archive));
    expect(l.times).toHaveLength(PASSING);
    expect(r.covered).toBe(r.intervals);
    expect(p.requireSession().info.directory).toBe(espace);
    expect(storeOf(espace)).toEqual({ [sha(PIECES.alpha)]: RO, [sha(PIECES.beta)]: RO });
    expect(audioBytesIn(espace)).toBe(false);
    expect(existsSync(preparationDirOf(espace))).toBe(false);
    expect(journal.filter((line) => line.startsWith('[sync] Retrait impossible'))).toEqual([]);
  });

  it('`sync.join` au poste depuis un point ancien (audio dans son état) : `files/recordings` verrouillé 7 fois : espace rejoint sans audio, fil libre', { timeout: 180_000 }, async () => {
    const o = await origin();
    const { pointDir, url, token } = await point(o, OLD_MODULES);
    expect(audioBytesIn(join(pointDir, 'espace'))).toBe(true);
    const b = app('Poste-de-Camille');
    const target = join(root, 'espaces', 'B');
    const l = lock(/[\\/]\.B\.preparation-pos[\\/]files[\\/]recordings$/, PASSING);
    // Compte administrateur : état complet servi (l'audio du point ancien y est ; la jonction le retire).
    const jeton = await token(o.camille.id);
    const r = await heartbeat(l, 'sync.join au poste (removeStationData), verrou passager', () => b.call('sync.join', { url, profile: 'poste', token: jeton, directory: target }));
    expect(r.value).toMatchObject({ directory: target });
    expect(l.times).toHaveLength(PASSING);
    expect(r.covered).toBe(r.intervals);
    expect(b.requireSession().info.directory).toBe(target);
    expect(audioBytesIn(target)).toBe(false);
    expect(existsSync(preparationDirOf(target))).toBe(false);
    expect(journal.filter((line) => line.startsWith('[sync] Retrait impossible'))).toEqual([]);
  });

  it('état réduit servi par le point (jonction de Lou, Alpha seul) : contenu de Beta verrouillé 7 fois dans la copie de travail : santé servie pendant les reprises, état réduit servi sans Beta', { timeout: 180_000 }, async () => {
    const o = await origin();
    const { url, token } = await point(o);
    const b = app('Poste-de-Lou');
    const target = join(root, 'espaces', 'B');
    const jeton = await token(o.lou.id);
    let health: number | null = null;
    const l = lock(new RegExp(`pos-point-etat-[^\\\\/]+[\\\\/]espace${contentPath(sha(PIECES.beta))}`), PASSING, () => {
      void fetch(`${url}/v1/health`, { headers: { authorization: `Bearer ${jeton}` } }).then((res) => {
        if (res.ok) health = performance.now();
      });
    });
    const r = await heartbeat(l, 'état réduit au point (reduceToScope), verrou passager', () => b.call('sync.join', { url, profile: 'poste', token: jeton, directory: target }));
    expect(r.value).toMatchObject({ directory: target });
    expect(l.times).toHaveLength(PASSING);
    // Le point répond pendant les reprises : avant la correction, la demande de santé n'était servie qu'après elles.
    expect(health).not.toBeNull();
    expect(health!).toBeLessThan(l.times[l.times.length - 1]!);
    expect(r.covered).toBe(r.intervals);
    expect(b.requireSession().db.all<{ id: string }>('SELECT id FROM projects').map((x) => x.id)).toEqual([o.alpha]);
    expect(storeOf(target)).toEqual({ [sha(PIECES.alpha)]: RO });
    expect(journal.filter((line) => line.startsWith('[sync] Retrait impossible'))).toEqual([]);
  });
});

describe('verrou persistant : garanties inchangées (rien de non désigné servi, reste dit et nommé)', () => {
  it('état réduit : contenu de Beta verrouillé sans fin : le point refuse l’état (deux demandes, 8 essais chacune), la jonction est refusée, rien de créé ; verrou levé : jonction réduite', { timeout: 180_000 }, async () => {
    const o = await origin();
    const { url, token } = await point(o);
    const b = app('Poste-de-Lou');
    const previous = join(root, 'espaces', 'B-perso');
    await b.call('workspace.create', { directory: previous, name: 'Personnel' });
    const target = join(root, 'espaces', 'B');
    const jeton = await token(o.lou.id);
    const l = lock(new RegExp(`pos-point-etat-[^\\\\/]+[\\\\/]espace${contentPath(sha(PIECES.beta))}`), 1000);
    const r = await heartbeat(l, 'état réduit au point, verrou persistant', () =>
      b.call('sync.join', { url, profile: 'poste', token: jeton, directory: target }).then(
        () => null,
        (e: unknown) => e,
      ),
    );
    // État réduit demandé, refusé, puis redemandé sans le paramètre (`ask('')`) : même réduction, même refus.
    expect(r.value).toMatchObject({ code: 'VALIDATION', message: 'Le point refuse de fournir son état (HTTP 500).' });
    expect(l.times).toHaveLength(2 * ATTEMPTS);
    // Reprises gardées, chacune sans geler le fil (avant la correction : au plus un intervalle, entre les deux demandes).
    expect(r.covered).toBeGreaterThanOrEqual(2 * (ATTEMPTS - 1));
    const left = journal.filter((line) => line.startsWith('[sync] Retrait impossible après 8 essais (EBUSY)') && line.includes(sha(PIECES.beta)));
    expect(left).toHaveLength(2);
    expect(existsSync(target)).toBe(false);
    expect(b.requireSession().info.directory).toBe(previous);
    // Verrou levé : l'état réduit est servi, sans le contenu de Beta.
    l.count = 0;
    await b.call('sync.join', { url, profile: 'poste', token: jeton, directory: target });
    expect(b.requireSession().info.directory).toBe(target);
    expect(storeOf(target)).toEqual({ [sha(PIECES.alpha)]: RO });
  });
});
