/**
 * Suites de la relecture « ro-sync-station » du 2026-10-16 (sync/station.ts, sync/realign.ts), sur les parcours du produit :
 * 1. Réalignement face à un vrai verrou : les reprises de `rmWithRetry` attendaient de façon synchrone (`Atomics.wait`,
 *    1,4 s) chez un appelant asynchrone (`realignWorkspaceInner`) — fil du processus principal gelé. Désormais
 *    `rmWithRetryAsync` : mêmes reprises (8 essais, LK5-3, Q6), même trace, une minuterie tourne pendant les attentes.
 * 2. Dossier choisi qui n'est plus vide au renommage de la préparation : `rmdirSync(target)` échoue en ENOTEMPTY, que
 *    `LOCKED` range parmi les verrous ; le message disait « verrouillé par un autre programme (antivirus ou
 *    indexation ?) », faux. Désormais message exact (WORKSPACE_EXISTS), sans antivirus ; un dossier qui paraît vide
 *    (élément en effacement en attente sous Windows : hypothèse imitée, non vérifiée) garde le message du verrou.
 * 3. Erreur système brute hors `LOCKED` (EIO…) et préparation impossible à retirer : l'erreur était relancée telle
 *    quelle, la copie laissée n'était pas nommée (« Erreur interne inattendue. » seul par `sync.join`). Désormais
 *    contrat `withLeftoverNotice` de util/files.ts : INTERNAL, avertissement, code système en détail, `cause`.
 *
 * Pannes imitées à la frontière du système de fichiers (`vi.mock('node:fs')`, primitives de `removeTreeSync` et
 * `rmSync`) : `fault.rules`, chacune « `count` refus de code `code` sur les chemins `match` » ; `fault.afterRmdir` : geste
 * d'un autre programme juste après un `rmdirSync` réussi ; `fault.windowsRename` : renommage vers un dossier existant
 * refusé en EPERM, comme `MoveFileExW` sous Windows (hypothèse, non exécutée sous Windows). Comportement réel sous
 * Windows non vérifié ici.
 */
import { createHash } from 'node:crypto';
import { existsSync, lstatSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';

interface Rule {
  match: RegExp;
  code: string;
  count: number;
  hits: number;
}
const fault = vi.hoisted(() => ({
  rules: [] as Rule[],
  afterRmdir: null as null | { match: RegExp; run: (path: string) => void },
  windowsRename: false,
  renameRefused: 0,
}));
vi.mock('node:fs', async (importOriginal) => {
  const real = await importOriginal<typeof import('node:fs')>();
  const refuse = (path: string, syscall: string): void => {
    for (const r of fault.rules) {
      if (r.count > 0 && r.match.test(path)) {
        r.count -= 1;
        r.hits += 1;
        throw Object.assign(new Error(`${r.code}: refus imité, ${syscall} '${path}'`), { code: r.code, syscall, path });
      }
    }
  };
  const rmSync: typeof real.rmSync = (path, options) => (refuse(String(path), 'rm'), real.rmSync(path, options));
  const unlinkSync: typeof real.unlinkSync = (path) => (refuse(String(path), 'unlink'), real.unlinkSync(path));
  const rmdirSync: typeof real.rmdirSync = (path, options) => {
    refuse(String(path), 'rmdir');
    real.rmdirSync(path, options);
    const after = fault.afterRmdir;
    if (after && after.match.test(String(path))) {
      fault.afterRmdir = null;
      after.run(String(path));
    }
  };
  return { ...real, default: { ...real, rmSync, unlinkSync, rmdirSync }, rmSync, unlinkSync, rmdirSync };
});
vi.mock('node:fs/promises', async (importOriginal) => {
  const real = await importOriginal<typeof import('node:fs/promises')>();
  const { existsSync: exists } = await vi.importActual<typeof import('node:fs')>('node:fs');
  const rename: typeof real.rename = async (from, to) => {
    if (fault.windowsRename && exists(String(to))) {
      fault.renameRefused += 1;
      throw Object.assign(new Error(`EPERM: operation not permitted, rename '${String(from)}' -> '${String(to)}'`), { code: 'EPERM', syscall: 'rename', path: String(from), dest: String(to) });
    }
    return real.rename(from, to);
  };
  return { ...real, default: { ...real, rename }, rename };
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
/** Essais de `rmWithRetry` / `rmWithRetryAsync` (revue LK5-3) ; attentes de 50 ms × n entre deux essais. */
const ATTEMPTS = 8;
const LOCK_MESSAGE = /verrouillé par un autre programme \(antivirus ou indexation \?\)/;
const sha = (text: string) => createHash('sha256').update(text).digest('hex');
const PIECES = { alpha: 'Pièce du projet Alpha', beta: 'Pièce du projet Beta', gamma: 'Pièce du projet Gamma' };

let env: TestEnv;
let root: string;
const servers: Server[] = [];
const authorities: PointAuthority[] = [];
let journal: string[] = [];
afterEach(async () => {
  fault.rules.splice(0);
  Object.assign(fault, { afterRmdir: null, windowsRename: false, renameRefused: 0 });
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

function app(name: string): BackendApp {
  return env.makeApp({ settingsDir: join(root, `reglages-${name}`), defaultWorkspacesDir: join(root, 'espaces'), defaultUserName: name, secrets: new MemorySecretStore() });
}

function rule(match: RegExp, code: string, count = 1000): Rule {
  const r = { match, code, count, hits: 0 };
  fault.rules.push(r);
  return r;
}

/** Magasin des contenus d'un espace : empreinte → droits (absent : `{}`). */
function storeOf(dir: string): Record<string, number> {
  const contents = workspacePaths(dir).contents;
  if (!existsSync(contents)) return {};
  return Object.fromEntries(readdirSync(contents).map((name) => [name, lstatSync(join(contents, name)).mode & 0o777]));
}

async function attach(a: BackendApp, meetingId: string, name: string, text: string): Promise<void> {
  const source = join(root, 'sources', name);
  mkdirSync(join(root, 'sources'), { recursive: true });
  writeFileSync(source, text);
  await a.call('meetings.addAttachment', { meetingId, sourcePath: source });
}

/**
 * A (Camille) : espace d'équipe à trois projets avec une pièce jointe chacun ; Noor collabore sur les trois
 * (attributions de Beta et de Gamma retirables). Archive de l'état initial.
 */
async function origin() {
  start();
  const a = app('Camille');
  await a.call('workspace.create', { directory: join(root, 'espaces', 'A'), name: 'Équipe' });
  const alpha = (await a.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' })).id;
  const beta = (await a.call('projects.create', { name: 'Beta', methodKey: 'builtin.simple' })).id;
  const gamma = (await a.call('projects.create', { name: 'Gamma', methodKey: 'builtin.simple' })).id;
  await attach(a, (await a.call('meetings.schedule', { projectId: alpha, title: 'Comité Alpha', date: '2026-10-01' })).meeting.id, 'alpha.txt', PIECES.alpha);
  await attach(a, (await a.call('meetings.schedule', { projectId: beta, title: 'Comité Beta', date: '2026-10-02' })).meeting.id, 'beta.txt', PIECES.beta);
  await attach(a, (await a.call('meetings.schedule', { projectId: gamma, title: 'Comité Gamma', date: '2026-10-03' })).meeting.id, 'gamma.txt', PIECES.gamma);
  const camille = (await a.call('access.enableTeam', { confirm: true })).currentAccount!;
  const noor = await a.call('access.createAccount', { name: 'Noor' });
  const collab = await a.call('access.createRole', {
    name: 'Collaboration',
    permissions: [
      { grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'workspace' } },
      { grant: { kind: 'nature', nature: 'write' }, scope: { kind: 'workspace' } },
    ],
  });
  await a.call('access.assign', { accountId: noor.id, roleId: collab.id, scope: { kind: 'project', projectId: alpha } });
  const assignBeta = await a.call('access.assign', { accountId: noor.id, roleId: collab.id, scope: { kind: 'project', projectId: beta } });
  const assignGamma = await a.call('access.assign', { accountId: noor.id, roleId: collab.id, scope: { kind: 'project', projectId: gamma } });
  const archive = join(root, 'etat-initial.zip');
  await a.call('backup.create', { destination: archive });
  return { a, archive, alpha, beta, gamma, camille, noor, collab, assignBeta, assignGamma };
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

/**
 * Battements d'une minuterie de 5 ms pendant `task` : battements survenus **pendant les reprises** de `r` (entre son
 * premier et son dernier refus, soit pendant les 7 attentes) et plus long écart entre deux battements. Une attente
 * synchrone (`Atomics.wait`) n'en laisse passer aucun pendant les reprises : tout le retrait tient dans un seul appel.
 */
async function heartbeat<T>(r: Rule, task: () => Promise<T>): Promise<{ value: T; duringRetries: number; gap: number }> {
  let duringRetries = 0;
  let last = performance.now();
  let gap = 0;
  const beat = setInterval(() => {
    const now = performance.now();
    gap = Math.max(gap, now - last);
    last = now;
    if (r.hits >= 1 && r.hits < ATTEMPTS) duringRetries += 1;
  }, 5);
  try {
    const value = await task();
    return { value, duringRetries, gap: Math.max(gap, performance.now() - last) };
  } finally {
    clearInterval(beat);
  }
}

describe('réalignement face à un vrai verrou : reprises sans geler le fil (relecture ro-sync-station, point 1)', () => {
  it('copie mise de côté verrouillée (EBUSY persistant) : échange fait puis cycle suivant refusé, reprises gardées, fil libre ; verrou levé : réalignement fait', { timeout: 240_000 }, async () => {
    const o = await origin();
    const { url, token } = await point(o);
    const b = app('Poste-de-Noor');
    const dir = join(root, 'espaces', 'B');
    await b.call('sync.join', { url, profile: 'poste', token: await token(o.noor.id), directory: dir });
    await b.call('access.selectAccount', { accountId: o.noor.id });
    const projects = () => b.requireSession().db.all<{ id: string }>('SELECT id FROM projects ORDER BY id').map((r) => r.id);
    expect(projects()).toEqual([o.alpha, o.beta, o.gamma].sort());
    const retired = retiredDirOf(dir);
    // Vrai verrou (antivirus, indexation) sur le dossier de la copie mise de côté : son contenu part, lui reste.
    const lock = rule(/[\\/]\.B\.realign-ancien$/, 'EBUSY');

    // 1er réalignement (Beta retirée à Noor) : échange fait ; retrait de la copie mise de côté (après l'échange) en
    // échec après 8 essais, avalé et consigné ; reprises par attentes asynchrones.
    await o.a.call('access.unassign', { id: o.assignBeta.id });
    expect(await o.a.call('sync.syncNow')).toMatchObject({ ok: true });
    const first = await heartbeat(lock, () => b.call('sync.syncNow') as Promise<{ ok: boolean; realigned?: boolean; message: string }>);
    console.log(`MESURE-GEL réalignement, copie mise de côté verrouillée : ${first.duringRetries} battements pendant les reprises, plus long blocage du fil ${Math.round(first.gap)} ms`);
    expect(first.value).toMatchObject({ ok: true, realigned: true, message: expect.stringContaining('réalignement effectué') });
    // Copie précédente restée : dite dans le bilan, jamais un « réalignement effectué » muet (relecture sync-station-suite).
    expect(first.value.message).toContain('La copie précédente n’a pas pu être supprimée : elle reste dans le dossier « .B.realign-ancien »');
    expect(lock.hits).toBe(ATTEMPTS);
    // Avant la correction : 0 (attente synchrone de 1,4 s, fil gelé). Au moins un battement par attente.
    expect(first.duringRetries).toBeGreaterThanOrEqual(ATTEMPTS - 1);
    expect(projects()).toEqual([o.alpha, o.gamma].sort());
    expect(existsSync(retired)).toBe(true);
    expect(readdirSync(retired)).toEqual([]);
    expect(journal.filter((line) => line.startsWith('[sync] Retrait impossible après 8 essais (EBUSY)') && line.includes('.B.realign-ancien'))).toHaveLength(1);

    // 2e réalignement (Gamma retirée), verrou toujours là : le reste du cycle précédent ne peut pas être retiré avant
    // la préparation — refus, espace précédent rouvert, demande gardée ; mêmes reprises, fil libre.
    lock.hits = 0;
    await o.a.call('access.unassign', { id: o.assignGamma.id });
    expect(await o.a.call('sync.syncNow')).toMatchObject({ ok: true });
    const second = await heartbeat(lock, () => b.call('sync.syncNow') as Promise<{ ok: boolean; realigned?: boolean; needsRealign?: boolean; message: string }>);
    console.log(`MESURE-GEL réalignement, reste précédent verrouillé : ${second.duringRetries} battements pendant les reprises, plus long blocage du fil ${Math.round(second.gap)} ms`);
    expect(second.value).toMatchObject({ ok: true, realigned: false, needsRealign: true, message: expect.stringMatching(/réalignement refusé : .*EBUSY.* L’espace précédent a été rouvert\./) });
    expect(lock.hits).toBe(ATTEMPTS);
    expect(second.duringRetries).toBeGreaterThanOrEqual(ATTEMPTS - 1);
    expect(b.requireSession().info.directory).toBe(dir);
    expect(projects()).toEqual([o.alpha, o.gamma].sort());
    expect(existsSync(preparationDirOf(dir))).toBe(false);

    // Verrou levé : le cycle suivant retire le reste, réaligne (perte de Gamma relevée sur ce poste), sans copie laissée.
    lock.count = 0;
    const third = (await b.call('sync.syncNow')) as { ok: boolean; realigned?: boolean; message: string };
    expect(third).toMatchObject({ ok: true, realigned: true, message: expect.stringContaining('réalignement effectué') });
    expect(projects()).toEqual([o.alpha]);
    expect(existsSync(retired)).toBe(false);
    expect(existsSync(preparationDirOf(dir))).toBe(false);
    // Magasin : le contenu d'Alpha est là, en lecture seule. (Le contenu du projet perdu au cycle même est porté
    // par le report — `reportStationData`, comportement antérieur hors de cet essai — et retiré au réalignement suivant.)
    // Sous Windows, `stat` ne rend que l'attribut lecture seule : 0o444 (recette du 2026-10-16, run 38912913209).
    expect(storeOf(dir)[sha(PIECES.alpha)]).toBe(process.platform === 'win32' ? 0o444 : 0o400);
  });
});

describe('dossier choisi qui n’est plus vide au renommage : message exact, sans antivirus (point 2)', () => {
  /** Application dont la restauration de la préparation est suivie d'un ajout dans le dossier choisi (autre programme). */
  function addingDuringPreparation(b: BackendApp, target: string, name: string): BackendApp {
    const call = b.call.bind(b) as (m: string, p?: unknown) => Promise<unknown>;
    return {
      call: async (m: string, p?: unknown) => {
        const r = await call(m, p);
        if (m === 'backup.restore') {
          mkdirSync(target, { recursive: true });
          writeFileSync(join(target, name), 'ajouté pendant la préparation');
        }
        return r;
      },
    } as unknown as BackendApp;
  }

  it('jonction (contexte `join`) vers un dossier vide où un fichier est ajouté pendant la préparation : WORKSPACE_EXISTS exact, préparation retirée, fichier intact', { timeout: 120_000 }, async () => {
    const o = await origin();
    const b = app('Poste-de-Lou');
    const target = join(root, 'espaces', 'B');
    mkdirSync(target, { recursive: true });
    const refusal = await restoreWithoutStationData(addingDuringPreparation(b, target, 'notes.txt'), o.archive, target, b.modules, 'join').then(
      () => null,
      (e: unknown) => e,
    );
    expect(refusal).toMatchObject({
      code: 'WORKSPACE_EXISTS',
      message:
        'Renommage de l’espace préparé impossible : le dossier choisi n’est pas vide, il contient « notes.txt ». Rien n\'a été créé dans le dossier choisi ; choisissez un dossier vide ou un nouveau dossier, puis réessayez.',
      details: { directory: target },
    });
    // Avant la correction : UNSUPPORTED « … verrouillé par un autre programme (antivirus ou indexation ?) (B) … ».
    expect((refusal as Error).message).not.toMatch(LOCK_MESSAGE);
    expect(readdirSync(target)).toEqual(['notes.txt']);
    expect(existsSync(preparationDirOf(target))).toBe(false);
  });

  it('premier démarrage du point : `espace` créé et rempli par un autre programme pendant la préparation : message exact', { timeout: 120_000 }, async () => {
    const o = await origin();
    const p = app('Point');
    const espace = join(root, 'point', 'espace');
    const refusal = await restoreWithoutStationData(addingDuringPreparation(p, espace, 'a.txt'), o.archive, espace, p.modules, 'initial-state').then(
      () => null,
      (e: unknown) => e,
    );
    expect(refusal).toMatchObject({ code: 'WORKSPACE_EXISTS', message: expect.stringMatching(/^Renommage de l’espace préparé impossible : le dossier choisi n’est pas vide, il contient « a\.txt »\./) });
    expect((refusal as Error).message).not.toMatch(LOCK_MESSAGE);
    expect(existsSync(preparationDirOf(espace))).toBe(false);
  });

  it.each([
    ['POSIX : ENOTEMPTY au renommage', false],
    ['Windows imité : EPERM au renommage vers un dossier existant (hypothèse)', true],
  ])('dossier choisi retiré puis recréé et rempli avant le renommage (%s) : reprises gardées, puis message exact', { timeout: 120_000 }, async (_label, windows) => {
    const o = await origin();
    const b = app('Poste-de-Lou');
    const target = join(root, 'espaces', 'B');
    mkdirSync(target, { recursive: true });
    fault.windowsRename = windows;
    // Un autre programme recrée le dossier choisi et y dépose un fichier entre son retrait et le renommage.
    fault.afterRmdir = {
      match: /[\\/]espaces[\\/]B$/,
      run: (path) => {
        mkdirSync(path);
        writeFileSync(join(path, 'recree.txt'), 'x');
      },
    };
    const t0 = performance.now();
    const refusal = await restoreWithoutStationData(b, o.archive, target, b.modules, 'join').then(
      () => null,
      (e: unknown) => e,
    );
    // Reprises du renommage inchangées (8 essais, 1,4 s) : le refus est classé après elles.
    expect(performance.now() - t0).toBeGreaterThanOrEqual(1300);
    if (windows) expect(fault.renameRefused).toBe(ATTEMPTS);
    expect(refusal).toMatchObject({ code: 'WORKSPACE_EXISTS', message: expect.stringMatching(/^Renommage de l’espace préparé impossible : le dossier choisi n’est pas vide, il contient « recree\.txt »\./) });
    expect((refusal as Error).message).not.toMatch(LOCK_MESSAGE);
    expect(readdirSync(target)).toEqual(['recree.txt']);
    expect(existsSync(preparationDirOf(target))).toBe(false);
  });

  it.each([
    ['ENOTEMPTY (élément en effacement en attente sous Windows, dossier qui paraît vide)', 'ENOTEMPTY'],
    ['EBUSY', 'EBUSY'],
  ])('vrai verrou sur le dossier choisi vide (%s, imité) : message « verrouillé » gardé, dossier vide rendu', { timeout: 120_000 }, async (_label, code) => {
    const o = await origin();
    const b = app('Poste-de-Lou');
    const target = join(root, 'espaces', 'B');
    mkdirSync(target, { recursive: true });
    rule(/[\\/]espaces[\\/]B$/, code, 1);
    const refusal = await restoreWithoutStationData(b, o.archive, target, b.modules, 'join').then(
      () => null,
      (e: unknown) => e,
    );
    expect(refusal).toMatchObject({ code: 'UNSUPPORTED', message: expect.stringMatching(/^Renommage de l’espace préparé impossible : un fichier est verrouillé par un autre programme \(antivirus ou indexation \?\) \(B\)\. Rien n'a été créé dans le dossier choisi ; réessayez dans un moment\.$/) });
    expect(readdirSync(target)).toEqual([]);
    expect(existsSync(preparationDirOf(target))).toBe(false);
  });
});

describe('erreur système brute et préparation laissée : copie nommée dans le message (point 3, contrat withLeftoverNotice)', () => {
  const notice = (prep: string) => `Une copie préparée de l’état reste dans ${prep} (retrait impossible) : elle sera retirée au prochain essai, ou supprimez-la.`;

  it('nettoyage d’une préparation interrompue refusé en EIO : INTERNAL, avertissement, code système, cause', { timeout: 120_000 }, async () => {
    const o = await origin();
    const p = app('Point');
    const espace = join(root, 'point', 'espace');
    const prep = preparationDirOf(espace);
    await p.call('backup.restore', { path: o.archive, directory: prep });
    const eio = rule(/preparation-pos$/, 'EIO');
    const refusal = await restoreWithoutStationData(p, o.archive, espace, p.modules, 'initial-state').then(
      () => null,
      (e: unknown) => e,
    );
    // Avant la correction : l'erreur système brute (EIO) relancée telle quelle, copie laissée jamais nommée.
    expect(refusal).toMatchObject({ name: 'PosError', code: 'INTERNAL', message: `Erreur interne inattendue. ${notice(prep)}`, details: { systemCode: 'EIO' } });
    expect((refusal as { cause?: unknown }).cause).toMatchObject({ code: 'EIO', path: prep });
    expect(eio.hits).toBe(1); // pas un verrou : aucune reprise
    expect(existsSync(prep)).toBe(true);
    expect(existsSync(espace)).toBe(false);
  });

  it('`sync.join` : retrait du dossier choisi refusé en EIO puis préparation verrouillée : la personne lit la copie laissée ; nouvel essai réussi', { timeout: 180_000 }, async () => {
    const o = await origin();
    const { url, token } = await point(o);
    const b = app('Poste-de-Noor');
    const previous = join(root, 'espaces', 'B-perso');
    await b.call('workspace.create', { directory: previous, name: 'Personnel' });
    const target = join(root, 'espaces', 'B');
    mkdirSync(target, { recursive: true });
    const prep = preparationDirOf(target);
    const jeton = await token(o.noor.id);
    rule(/[\\/]espaces[\\/]B$/, 'EIO', 1);
    const lock = rule(/preparation-pos$/, 'EBUSY');
    const refusal = await b.call('sync.join', { url, profile: 'poste', token: jeton, directory: target }).then(
      () => null,
      (e: unknown) => e,
    );
    // Avant la correction : « Erreur interne inattendue. L’espace ouvert auparavant a été rouvert. », sans la copie.
    expect(refusal).toMatchObject({ code: 'INTERNAL', message: `Erreur interne inattendue. ${notice(prep)} L’espace ouvert auparavant a été rouvert.`, details: { systemCode: 'EIO' } });
    expect(lock.hits).toBe(ATTEMPTS); // reprises du vrai verrou gardées
    expect(journal.filter((line) => line.startsWith('[sync] Retrait impossible après 8 essais (EBUSY)') && line.includes('.B.preparation-pos'))).toHaveLength(1);
    expect(existsSync(prep)).toBe(true);
    expect(readdirSync(target)).toEqual([]);
    expect(b.requireSession().info.directory).toBe(previous);
    // Verrou levé : la copie laissée est retirée au nouvel essai, la jonction aboutit.
    lock.count = 0;
    await b.call('sync.join', { url, profile: 'poste', token: jeton, directory: target });
    expect(b.requireSession().info.directory).toBe(target);
    expect(existsSync(prep)).toBe(false);
  });
});
