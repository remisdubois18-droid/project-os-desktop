/**
 * Constat B2 de l'audit des retraits du 2026-10-16 (`rmWithRetry`, sync/station.ts) sur les parcours du produit :
 * premier démarrage du point, préparation interrompue, jonction d'un compte à portée partielle, réalignement deux
 * fois de suite. Toutes ces copies portent des contenus du magasin en lecture seule (0o400 : rangés par le magasin ou
 * restaurés par `backup.restore`).
 *
 * Défaut établi sur Windows réel (recette du 2026-10-15, export XLSB) : dans le processus principal d'Electron et dans le
 * point (binaire d'Electron, `ELECTRON_RUN_AS_NODE=1`), `rmSync` refuse en EPERM un fichier à l'attribut lecture seule.
 * `node` ne le montre pas : deux modes.
 * - « imité » (`fault.libcxx`) : `rmSync` refuse en EPERM toute cible qui contient un élément sans droit d'écriture ;
 *   chaque refus est relevé (`fault.refused`). Avant la correction (exécuté sous Linux) : point jamais démarré (message
 *   « verrouillé par un autre programme » faux), préparation refusée à chaque essai, état réduit refusé par le point
 *   (HTTP 500), copie mise de côté laissée puis 2e réalignement refusé (« Erreur interne… (EPERM…) »). Exception : le
 *   retrait du dossier de travail de l'état servi par le point (`pos-point-etat-*`, sync-server/authority.ts, constat
 *   B3, autre chantier) n'est pas imité.
 * - « réel » : aucune panne injectée (l'enveloppe de `node:fs` laisse tout passer), vrais fichiers 0o400. Sous Linux il
 *   passe avant comme après ; à rejouer sous Windows avec le Node d'Electron (`ELECTRON_RUN_AS_NODE=1
 *   node_modules\electron\dist\electron.exe node_modules\vitest\vitest.mjs run <ce fichier> -t réel`) — hypothèse, non
 *   exécuté : il y échoue avant la correction et passe après ; la jonction et le réalignement y supposent aussi la
 *   correction de B3.
 * Vrai verrou (`fault.lock`, mode imité seulement) : EBUSY sur un chemin, aux primitives de l'effacement comme à
 * `rmSync` : son message « verrouillé par un autre programme » est gardé, ses reprises aussi (LK5-3, Q6).
 */
import { createHash } from 'node:crypto';
import { existsSync, lstatSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';

const fault = vi.hoisted(() => ({
  libcxx: false,
  refused: [] as string[],
  lock: { count: 0, match: /$^/, code: 'EBUSY', hits: 0 },
}));
vi.mock('node:fs', async (importOriginal) => {
  const real = await importOriginal<typeof import('node:fs')>();
  /** Élément sans droit d'écriture (attribut lecture seule sous Windows) dans la cible ; liens jamais suivis. */
  const readOnlyIn = (path: string): boolean => {
    let st;
    try {
      st = real.lstatSync(path);
    } catch {
      return false;
    }
    if ((st.mode & 0o200) === 0) return true;
    return st.isDirectory() && real.readdirSync(path).some((name) => readOnlyIn(`${path}/${name}`));
  };
  const locked = (path: string, syscall: string): void => {
    if (fault.lock.count > 0 && fault.lock.match.test(path)) {
      fault.lock.count -= 1;
      fault.lock.hits += 1;
      throw Object.assign(new Error(`${fault.lock.code}: resource busy or locked, ${syscall} '${path}'`), { code: fault.lock.code, syscall, path });
    }
  };
  const rmSync: typeof real.rmSync = (path, options) => {
    const text = String(path);
    locked(text, 'rm');
    // Constat B3 (autre chantier) : dossier de travail de l'état servi par le point, hors de ce constat.
    if (fault.libcxx && !/pos-point-etat-[^\\/]+$/.test(text) && readOnlyIn(text)) {
      fault.refused.push(text);
      throw Object.assign(new Error(`EPERM, Permission denied: ${text}`), { code: 'EPERM', syscall: 'rm', path: text });
    }
    return real.rmSync(path, options);
  };
  const unlinkSync: typeof real.unlinkSync = (path) => {
    locked(String(path), 'unlink');
    return real.unlinkSync(path);
  };
  const rmdirSync: typeof real.rmdirSync = (path, options) => {
    locked(String(path), 'rmdir');
    return real.rmdirSync(path, options);
  };
  return { ...real, default: { ...real, rmSync, unlinkSync, rmdirSync }, rmSync, unlinkSync, rmdirSync };
});

import type { BackendApp } from '../../src/backend/app/backend-app';
import { MemorySecretStore } from '../../src/backend/app/secrets';
import { preparationDirOf, restoreWithoutStationData, retiredDirOf } from '../../src/backend/modules/sync/station';
import { openPointWorkspace, PointAuthority } from '../../src/backend/sync-server/authority';
import { createSyncServer } from '../../src/backend/sync-server/server';
import { removeTreeSync } from '../../src/backend/util/files';
import { workspacePaths } from '../../src/backend/workspace/layout';
import { testEnv, type TestEnv } from '../helpers/backend';

const BOOT = 'jeton-d-amorcage-du-point-0123456789-abcdef';
/** Essais de `rmWithRetry` (revue LK5-3) ; attentes de 50 ms × n entre deux essais. */
const ATTEMPTS = 8;
const LOCK_MESSAGE = /verrouillé par un autre programme \(antivirus ou indexation \?\)/;
const sha = (text: string) => createHash('sha256').update(text).digest('hex');
const PIECES = { alpha: 'Pièce du projet Alpha', beta: 'Pièce du projet Beta', orphan: 'Pièce retirée de la réunion' };

let env: TestEnv;
let root: string;
const servers: Server[] = [];
const authorities: PointAuthority[] = [];
let journal: string[] = [];
afterEach(async () => {
  Object.assign(fault, { libcxx: false, refused: [] });
  Object.assign(fault.lock, { count: 0, match: /$^/, code: 'EBUSY', hits: 0 });
  vi.restoreAllMocks();
  for (const s of servers.splice(0)) {
    s.closeAllConnections?.();
    await new Promise<void>((r) => s.close(() => r()));
  }
  for (const a of authorities.splice(0)) a.close();
  try {
    env.cleanup();
  } catch {
    // Mode réel sous Windows (Node d'Electron) : le `rmSync` du nettoyage refuse les contenus en lecture seule.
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

function app(name: string): BackendApp {
  return env.makeApp({ settingsDir: join(root, `reglages-${name}`), defaultWorkspacesDir: join(root, 'espaces'), defaultUserName: name, secrets: new MemorySecretStore() });
}

/**
 * Mode relevé d'un contenu du magasin rangé en lecture seule : 0o400 sous POSIX ; sous Windows, `stat` ne rend que
 * l'attribut lecture seule, soit 0o444 (recette Windows du 2026-10-16, run 38900323237 : « expected 292 to be 256 »).
 */
const RO = process.platform === 'win32' ? 0o444 : 0o400;

/** Magasin des contenus d'un espace : empreinte → droits (absent : `{}`). */
function storeOf(dir: string): Record<string, number> {
  const contents = workspacePaths(dir).contents;
  if (!existsSync(contents)) return {};
  return Object.fromEntries(readdirSync(contents).map((name) => [name, lstatSync(join(contents, name)).mode & 0o777]));
}

async function attach(a: BackendApp, meetingId: string, name: string, text: string): Promise<{ id: string; sha256: string }> {
  const source = join(root, 'sources', name);
  mkdirSync(join(root, 'sources'), { recursive: true });
  writeFileSync(source, text);
  return a.call('meetings.addAttachment', { meetingId, sourcePath: source });
}

/**
 * A (Camille) : espace d'équipe à deux projets, une pièce jointe de réunion dans Alpha (et dans Beta : `beta`), plus une
 * pièce retirée (`orphan` : la ligne part, le contenu reste au magasin, désigné par rien). Lou lit Alpha ; Noor
 * collabore sur Alpha et Beta (attribution de Beta retirable). Archive de l'état initial.
 */
async function origin(opts: { beta: boolean; orphan: boolean }) {
  start();
  const a = app('Camille');
  await a.call('workspace.create', { directory: join(root, 'espaces', 'A'), name: 'Équipe' });
  const alpha = (await a.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' })).id;
  const beta = (await a.call('projects.create', { name: 'Beta', methodKey: 'builtin.simple' })).id;
  const meetingAlpha = (await a.call('meetings.schedule', { projectId: alpha, title: 'Comité Alpha', date: '2026-10-01' })).meeting.id;
  await attach(a, meetingAlpha, 'alpha.txt', PIECES.alpha);
  if (opts.beta) {
    const meetingBeta = (await a.call('meetings.schedule', { projectId: beta, title: 'Comité Beta', date: '2026-10-02' })).meeting.id;
    await attach(a, meetingBeta, 'beta.txt', PIECES.beta);
  }
  if (opts.orphan) {
    const removed = await attach(a, meetingAlpha, 'retiree.txt', PIECES.orphan);
    await a.call('meetings.removeAttachment', { id: removed.id });
  }
  const store = storeOf(join(root, 'espaces', 'A'));
  expect(store[sha(PIECES.alpha)]).toBe(RO);
  if (opts.orphan) expect(store[sha(PIECES.orphan)]).toBe(RO);
  const camille = (await a.call('access.enableTeam', { confirm: true })).currentAccount!;
  const lou = await a.call('access.createAccount', { name: 'Lou' });
  const noor = await a.call('access.createAccount', { name: 'Noor' });
  const reader = await a.call('access.createRole', { name: 'Lecture', permissions: [{ grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'workspace' } }] });
  const collab = await a.call('access.createRole', {
    name: 'Collaboration',
    permissions: [
      { grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'workspace' } },
      { grant: { kind: 'nature', nature: 'write' }, scope: { kind: 'workspace' } },
    ],
  });
  await a.call('access.assign', { accountId: lou.id, roleId: reader.id, scope: { kind: 'project', projectId: alpha } });
  await a.call('access.assign', { accountId: noor.id, roleId: collab.id, scope: { kind: 'project', projectId: alpha } });
  const assignBeta = await a.call('access.assign', { accountId: noor.id, roleId: collab.id, scope: { kind: 'project', projectId: beta } });
  const archive = join(root, 'etat-initial.zip');
  await a.call('backup.create', { destination: archive });
  return { a, archive, alpha, beta, meetingAlpha, camille, lou, noor, collab, assignBeta };
}

/** Point démarré sur l'archive et à l'écoute ; A inscrite sous le compte de Camille. */
async function point(o: Awaited<ReturnType<typeof origin>>) {
  const p = app('Point');
  const pointDir = join(root, 'point');
  await openPointWorkspace(p, pointDir, o.archive);
  const authority = new PointAuthority(p, pointDir);
  authorities.push(authority);
  const server = createSyncServer({ token: BOOT, host: '127.0.0.1', authority });
  servers.push(server);
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', () => r()));
  const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const token = async (accountId: string) =>
    ((await (await fetch(`${url}/v1/tokens`, { method: 'POST', headers: { authorization: `Bearer ${BOOT}`, 'content-type': 'application/json' }, body: JSON.stringify({ accountId }) })).json()) as { token: string }).token;
  await o.a.call('sync.configure', { url, profile: 'poste' });
  await o.a.call('sync.setToken', { token: await token(o.camille.id) });
  await o.a.call('sync.register');
  return { p, pointDir, url, token };
}

/** Aucun refus imité, aucun reste au journal, aucun message de verrou : la lecture seule n'a jamais été un obstacle. */
function expectNoReadOnlyFailure(): void {
  expect(fault.refused).toEqual([]);
  expect(journal.filter((line) => line.startsWith('[sync] Retrait impossible'))).toEqual([]);
  expect(journal.filter((line) => LOCK_MESSAGE.test(line))).toEqual([]);
}

describe.each([
  ['imité', true],
  ['réel', false],
])('fichiers en lecture seule — rmSync de Windows %s', (_mode, imitated) => {
  it('premier démarrage du point : contenu orphelin en 0o400 retiré, point démarré, aucune préparation laissée', { timeout: 120_000 }, async () => {
    const o = await origin({ beta: true, orphan: true });
    fault.libcxx = imitated;
    const p = app('Point');
    const espace = join(root, 'point', 'espace');
    await openPointWorkspace(p, join(root, 'point'), o.archive);
    expect(p.requireSession().info.directory).toBe(espace);
    const store = storeOf(espace);
    expect(store).toEqual({ [sha(PIECES.alpha)]: RO, [sha(PIECES.beta)]: RO });
    expect(existsSync(preparationDirOf(espace))).toBe(false);
    expectNoReadOnlyFailure();
  });

  it('préparation interrompue restée avec des contenus en 0o400 : retirée au démarrage suivant, point démarré', { timeout: 120_000 }, async () => {
    const o = await origin({ beta: false, orphan: false });
    const espace = join(root, 'point', 'espace');
    const p = app('Point');
    // Arrêt entre la restauration et la fin de la préparation : copie restaurée (contenus 0o400) laissée en place.
    await p.call('backup.restore', { path: o.archive, directory: preparationDirOf(espace) });
    expect(storeOf(preparationDirOf(espace))[sha(PIECES.alpha)]).toBe(RO);
    fault.libcxx = imitated;
    await openPointWorkspace(p, join(root, 'point'), o.archive);
    expect(existsSync(preparationDirOf(espace))).toBe(false);
    expect(storeOf(espace)).toEqual({ [sha(PIECES.alpha)]: RO });
    expectNoReadOnlyFailure();
  });

  it('jonction d’un compte à portée partielle : contenu hors portée en 0o400 retiré de l’état réduit au point, espace rejoint', { timeout: 180_000 }, async () => {
    const o = await origin({ beta: true, orphan: false });
    fault.libcxx = imitated;
    const { p, pointDir, url, token } = await point(o);
    expect(storeOf(join(pointDir, 'espace'))).toEqual({ [sha(PIECES.alpha)]: RO, [sha(PIECES.beta)]: RO });
    // Lou (Alpha seul) rejoint : l'état réduit est fabriqué au point, dans une copie restaurée (contenus 0o400) d'où le
    // contenu de Beta, désigné par aucune ligne gardée, est retiré (`reduceToScope` → `pruneUndesignatedContents`).
    const b = app('Poste-de-Lou');
    const target = join(root, 'espaces', 'B');
    await b.call('sync.join', { url, profile: 'poste', token: await token(o.lou.id), directory: target });
    expect(b.requireSession().info.directory).toBe(target);
    expect(storeOf(target)).toEqual({ [sha(PIECES.alpha)]: RO });
    expect(b.requireSession().db.all<{ id: string }>('SELECT id FROM projects').map((r) => r.id)).toEqual([o.alpha]);
    expect(existsSync(preparationDirOf(target))).toBe(false);
    expect(p.requireSession().info.directory).toBe(join(pointDir, 'espace'));
    expectNoReadOnlyFailure();
  });

  it('restauration de la jonction (contexte `join`) d’un état avec un contenu orphelin en 0o400 : orphelin retiré, espace prêt', { timeout: 120_000 }, async () => {
    const o = await origin({ beta: false, orphan: true });
    fault.libcxx = imitated;
    const b = app('Poste-de-Lou');
    const target = join(root, 'espaces', 'B');
    const removed = await restoreWithoutStationData(b, o.archive, target, b.modules, 'join');
    expect(removed.contents).toBe(1);
    expect(storeOf(target)).toEqual({ [sha(PIECES.alpha)]: RO });
    expect(existsSync(preparationDirOf(target))).toBe(false);
    expectNoReadOnlyFailure();
  });

  it('réalignement deux fois de suite (perte puis regain de Beta), contenus en 0o400 : deux échanges, aucune copie laissée', { timeout: 180_000 }, async () => {
    const o = await origin({ beta: false, orphan: false });
    fault.libcxx = imitated;
    const { url, token } = await point(o);
    const b = app('Poste-de-Noor');
    const dir = join(root, 'espaces', 'B');
    await b.call('sync.join', { url, profile: 'poste', token: await token(o.noor.id), directory: dir });
    await b.call('access.selectAccount', { accountId: o.noor.id });
    expect(storeOf(dir)).toEqual({ [sha(PIECES.alpha)]: RO });
    const projects = () => b.requireSession().db.all<{ id: string }>('SELECT id FROM projects ORDER BY id').map((r) => r.id);
    // 1er réalignement : Beta retirée à Noor. La copie mise de côté porte les contenus restaurés en 0o400.
    await o.a.call('access.unassign', { id: o.assignBeta.id });
    expect(await o.a.call('sync.syncNow')).toMatchObject({ ok: true });
    const first = (await b.call('sync.syncNow')) as { ok: boolean; realigned?: boolean; message: string };
    expect(first).toMatchObject({ ok: true, realigned: true });
    expect(projects()).toEqual([o.alpha]);
    // Souples : avant la correction, la copie mise de côté restait ici — l'essai continue pour montrer le refus du 2e.
    expect.soft(existsSync(retiredDirOf(dir))).toBe(false);
    expect.soft(existsSync(preparationDirOf(dir))).toBe(false);
    // 2e réalignement : Beta rendue. Avant la correction, la copie laissée au 1er le faisait refuser (« réalignement refusé »).
    await o.a.call('access.assign', { accountId: o.noor.id, roleId: o.collab.id, scope: { kind: 'project', projectId: o.beta } });
    expect(await o.a.call('sync.syncNow')).toMatchObject({ ok: true });
    const second = (await b.call('sync.syncNow')) as { ok: boolean; realigned?: boolean; message: string };
    expect(second).toMatchObject({ ok: true, realigned: true, message: expect.stringContaining('réalignement effectué') });
    expect(projects()).toEqual([o.alpha, o.beta].sort());
    expect(existsSync(retiredDirOf(dir))).toBe(false);
    expect(existsSync(preparationDirOf(dir))).toBe(false);
    expect(storeOf(dir)).toEqual({ [sha(PIECES.alpha)]: RO });
    expectNoReadOnlyFailure();
  });
});

describe('vrai verrou (EBUSY imité) : message gardé, reprises gardées, préparation nommée', () => {
  it('contenu orphelin verrouillé au premier démarrage du point : message « verrouillé », préparation dite ; verrou levé : démarrage réussi', { timeout: 120_000 }, async () => {
    const o = await origin({ beta: false, orphan: true });
    fault.libcxx = true;
    const orphan = sha(PIECES.orphan);
    Object.assign(fault.lock, { count: 1000, match: new RegExp(`[\\\\/]\\.contents[\\\\/]${orphan}$`) });
    const espace = join(root, 'point', 'espace');
    const prep = preparationDirOf(espace);
    const refusal = await openPointWorkspace(app('Point'), join(root, 'point'), o.archive).then(
      () => null,
      (e: unknown) => e,
    );
    expect(refusal).toMatchObject({ code: 'UNSUPPORTED' });
    const message = (refusal as Error).message;
    expect(message).toMatch(new RegExp(`^Retrait des données propres au poste impossible : un fichier est verrouillé par un autre programme \\(antivirus ou indexation \\?\\) \\(${orphan}\\)\\. Rien n'a été créé dans le dossier choisi ; réessayez dans un moment\\. `));
    expect(message).toContain(`Une copie préparée de l’état reste dans ${prep} (retrait impossible) : elle sera retirée au prochain essai, ou supprimez-la.`);
    // Retrait dans la copie (8 essais) puis retrait de la préparation (8 essais) : reprises gardées, chaque échec consigné.
    expect(fault.lock.hits).toBe(2 * ATTEMPTS);
    expect(journal.filter((line) => line.startsWith('[sync] Retrait impossible après 8 essais (EBUSY)'))).toHaveLength(2);
    expect(existsSync(espace)).toBe(false);
    expect(existsSync(prep)).toBe(true);
    expect(fault.refused).toEqual([]);
    // Verrou levé : la préparation laissée (contenus 0o400) est retirée, le point démarre.
    fault.lock.count = 0;
    const p = app('Point-2');
    await openPointWorkspace(p, join(root, 'point'), o.archive);
    expect(storeOf(espace)).toEqual({ [sha(PIECES.alpha)]: RO });
    expect(existsSync(prep)).toBe(false);
  });

  it('préparation interrompue verrouillée : message exact et préparation nommée ; reprises sans bloquer le processus (mesuré)', { timeout: 120_000 }, async () => {
    const o = await origin({ beta: false, orphan: false });
    const espace = join(root, 'point', 'espace');
    const prep = preparationDirOf(espace);
    const p = app('Point');
    await p.call('backup.restore', { path: o.archive, directory: prep });
    fault.libcxx = true;
    Object.assign(fault.lock, { count: 1000, match: /preparation-pos$/ });
    // Battement de 5 ms pendant le nettoyage : le plus long écart mesure le blocage du processus.
    let last = performance.now();
    let gap = 0;
    const beat = setInterval(() => {
      const now = performance.now();
      gap = Math.max(gap, now - last);
      last = now;
    }, 5);
    const t0 = performance.now();
    const refusal = await openPointWorkspace(p, join(root, 'point'), o.archive).then(
      () => null,
      (e: unknown) => e,
    );
    const ms = performance.now() - t0;
    clearInterval(beat);
    gap = Math.max(gap, performance.now() - last);
    console.log(`MESURE-GEL nettoyage d’une préparation verrouillée : ${Math.round(ms)} ms d’attente, plus long blocage du processus ${Math.round(gap)} ms`);
    expect(refusal).toMatchObject({ code: 'UNSUPPORTED' });
    expect((refusal as Error).message).toBe(
      `Nettoyage d’une préparation interrompue impossible : un fichier est verrouillé par un autre programme (antivirus ou indexation ?) (.espace.preparation-pos). Rien n'a été créé dans le dossier choisi ; réessayez dans un moment. Une copie préparée de l’état reste dans ${prep} (retrait impossible) : elle sera retirée au prochain essai, ou supprimez-la.`,
    );
    expect(fault.lock.hits).toBe(ATTEMPTS);
    expect(ms).toBeGreaterThanOrEqual(1300); // 50 × (1 + … + 7) ms : reprises gardées
    expect(gap).toBeLessThan(700); // avant : un seul blocage d'environ 1,4 s (`Atomics.wait`)
    // Le contenu de la préparation est déjà retiré ; seul le dossier verrouillé reste.
    expect(readdirSync(prep)).toEqual([]);
    expect(existsSync(espace)).toBe(false);
    fault.lock.count = 0;
    await openPointWorkspace(app('Point-2'), join(root, 'point'), o.archive);
    expect(existsSync(prep)).toBe(false);
  });
});
