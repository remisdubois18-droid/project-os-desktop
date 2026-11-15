/**
 * Point de synchronisation lancé sur ce poste (chantier O, UC-42, lot C6) : `hosting.*` par l'API réelle, point du
 * chantier K en processus séparé depuis l'entrée empaquetée (`scripts/build-point.mjs`), jeton d'amorçage rendu une
 * seule fois, sauvegarde et restauration du dossier du point, reprise d'un dossier restauré.
 */
import { execFileSync, spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, symlinkSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { StreamZipReader } from '../../src/backend/modules/backup/stream-zip';
import { MemorySecretStore } from '../../src/backend/app/secrets';
import { hostingBackupTick, stopAllLocalPoints } from '../../src/backend/modules/hosting';
import type { HostingStatusWithBackup } from '../../src/backend/modules/hosting/service';
import { newLockNonce, STALE_MS } from '../../src/backend/point-admin/lock';
import { ACL_MARKER_FILE } from '../../src/backend/util/acl';
import { PosError } from '../../src/core/contracts/errors';
import { testEnv, type TestEnv } from '../helpers/backend';

let build: string;
let root: string;
let env: TestEnv | null = null;

/** Nouvel environnement de test (`env.makeApp`, recette Windows ; MC11-O-4). */
function fresh(): string {
  env = testEnv();
  return env.root;
}

beforeAll(() => {
  // Hors de dist/ : un passage interrompu ne laisse rien qu'electron-builder empaquetterait (MC11-O-8).
  build = mkdtempSync(join(tmpdir(), 'pos-point-build-'));
  execFileSync(process.execPath, ['scripts/build-point.mjs', join(build, 'point')], { stdio: 'pipe' });
  process.env.POS_POINT_ENTRY = join(build, 'point', 'point.js');
}, 120_000);

afterAll(() => {
  delete process.env.POS_POINT_ENTRY;
  rmSync(build, { recursive: true, force: true });
});

afterEach(async () => {
  await stopAllLocalPoints();
  env?.cleanup();
  env = null;
});

function app(name: string, secrets = new MemorySecretStore()): BackendApp {
  return env!.makeApp({ secrets, settingsDir: join(root, `reglages-${name}`), defaultWorkspacesDir: join(root, 'espaces'), defaultUserName: name });
}

async function code(p: Promise<unknown>): Promise<string> {
  try {
    await p;
  } catch (e) {
    return PosError.is(e) ? e.code : `autre: ${String(e)}`;
  }
  return 'aucune erreur';
}

async function teamApp(name = 'Camille') {
  const a = app(name);
  await a.call('workspace.create', { directory: join(root, 'espaces', name), name: 'Équipe' });
  const account = (await a.call('access.enableTeam', { confirm: true })).currentAccount!;
  return { a, account };
}

/** `hosting.localStatus` avec l'état de la sauvegarde planifiée joint par le module (L6-c). */
async function statusOf(a: BackendApp): Promise<HostingStatusWithBackup> {
  return (await a.call('hosting.localStatus')) as HostingStatusWithBackup;
}

describe('point lancé sur ce poste (`hosting.*`)', () => {
  it('création, jeton d’amorçage rendu une seule fois, synchronisation réelle, arrêt, relance à la même adresse', async () => {
    root = fresh();
    const solo = app('Solo');
    await solo.call('workspace.create', { directory: join(root, 'espaces', 'Solo'), name: 'Seul' });
    expect((await solo.call('hosting.localStatus')).state).toBe('absent');
    expect(await code(solo.call('hosting.createLocal', { directory: join(root, 'point-solo') }))).toBe('VALIDATION');
    expect(existsSync(join(root, 'point-solo'))).toBe(false);

    const { a, account } = await teamApp();
    const dir = join(root, 'point');
    // Dossier dans l'espace : refusé.
    expect(await code(a.call('hosting.createLocal', { directory: join(root, 'espaces', 'Camille', 'point') }))).toBe('VALIDATION');
    // Hors de la boucle locale sans certificat : refusé.
    expect(await code(a.call('hosting.createLocal', { directory: dir, host: '0.0.0.0' }))).toBe('VALIDATION');

    const created = await a.call('hosting.createLocal', { directory: dir });
    const boot = created.bootstrapToken;
    expect(boot.length).toBeGreaterThanOrEqual(24);
    expect(created.status).toMatchObject({ available: true, state: 'running', bootstrapToken: 'present', lastError: null, status: 'simulated' });
    const url = created.status.point!.url!;
    expect(url).toMatch(/^http:\/\/127\.0\.0\.1:\d+$/);
    expect(existsSync(join(dir, 'point-admin.lock'))).toBe(true);

    // Le jeton n'est jamais relu : ni l'état ni l'espace ne le contiennent.
    const status = await a.call('hosting.localStatus');
    expect(JSON.stringify(status)).not.toContain(boot);
    expect(readFileSync(join(root, 'espaces', 'Camille', 'workspace.sqlite')).includes(Buffer.from(boot))).toBe(false);
    expect(await code(a.call('hosting.createLocal', { directory: join(root, 'autre') }))).toBe('CONFLICT');

    // Point réel : protocole, jeton de compte émis avec le jeton d'amorçage, inscription, envoi.
    const health = await fetch(`${url}/v1/health`, { headers: { authorization: `Bearer ${boot}` } });
    expect(await health.json()).toMatchObject({ protocol: 'project-os-sync/2' });
    await a.call('sync.configure', { url, profile: 'poste' });
    const tok = await a.call('sync.issueAccountToken', { accountId: account.id, bootstrapToken: boot });
    await a.call('sync.setToken', { token: tok.token });
    expect((await a.call('sync.register')).node).toMatchObject({ state: 'registered' });
    await a.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' });
    expect(await a.call('sync.syncNow')).toMatchObject({ ok: true, sent: 1 });
    // Les appels `hosting.*` ne sont jamais captés.
    await a.call('hosting.localStatus');
    expect((await a.call('sync.journal')).counts.pending).toBe(0);

    // En marche : sauvegarde, renouvellement et oubli refusés.
    expect(await code(a.call('hosting.backupPoint', { destination: join(root, 'p.zip') }))).toBe('CONFLICT');
    expect(await code(a.call('hosting.renewBootstrapToken', { confirm: true }))).toBe('CONFLICT');
    expect(await code(a.call('hosting.forgetLocal', { confirm: true }))).toBe('CONFLICT');

    const stopped = await a.call('hosting.stopLocal');
    expect(stopped.state).toBe('stopped');
    expect(existsSync(join(dir, 'point-admin.lock'))).toBe(false);
    // Table propre au poste : jamais chargée au point.
    const pdb = new DatabaseSync(join(dir, 'espace', 'workspace.sqlite'), { readOnly: true });
    expect((pdb.prepare('SELECT count(*) AS n FROM hosting_local_point').get() as { n: number }).n).toBe(0);
    pdb.close();

    // Relance : même adresse (port retenu), opérations conservées.
    const again = await a.call('hosting.startLocal');
    expect(again.state).toBe('running');
    expect(again.point!.url).toBe(url);
    await a.call('projects.create', { name: 'Beta', methodKey: 'builtin.simple' });
    expect(await a.call('sync.syncNow')).toMatchObject({ ok: true, sent: 1 });
    expect(await code(a.call('hosting.startLocal'))).toBe('CONFLICT');

    // Renouvellement : l'ancien jeton d'amorçage ne vaut plus.
    await a.call('hosting.stopLocal');
    const renewed = await a.call('hosting.renewBootstrapToken', { confirm: true });
    expect(renewed.bootstrapToken).not.toBe(boot);
    await a.call('hosting.startLocal');
    expect(await code(a.call('sync.issueAccountToken', { accountId: account.id, bootstrapToken: boot }))).not.toBe('aucune erreur');
    expect((await a.call('sync.issueAccountToken', { accountId: account.id, bootstrapToken: renewed.bootstrapToken })).accountId).toBe(account.id);
    await a.call('hosting.stopLocal');

    // Oubli : configuration et jeton retirés, dossier conservé.
    expect((await a.call('hosting.forgetLocal', { confirm: true })).state).toBe('absent');
    expect(existsSync(join(dir, 'espace'))).toBe(true);
  }, 120_000);

  it('sauvegarde du dossier du point, restauration telle quelle, reprise du dossier restauré (numérotation conservée)', async () => {
    root = fresh();
    const { a, account } = await teamApp();
    const dir = join(root, 'point');
    const { bootstrapToken: boot, status } = await a.call('hosting.createLocal', { directory: dir });
    const url = status.point!.url!;
    await a.call('sync.configure', { url, profile: 'poste' });
    await a.call('sync.setToken', { token: (await a.call('sync.issueAccountToken', { accountId: account.id, bootstrapToken: boot })).token });
    await a.call('sync.register');
    await a.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' });
    await a.call('sync.syncNow');
    await a.call('hosting.stopLocal');

    const archive = join(root, 'sauvegardes', 'point.zip');
    mkdirSync(join(root, 'sauvegardes'));
    const saved = await a.call('hosting.backupPoint', { destination: archive });
    expect(saved.files).toBeGreaterThan(2);
    expect(saved.sha256).toMatch(/^[0-9a-f]{64}$/);
    expect(await code(a.call('hosting.backupPoint', { destination: archive }))).toBe('CONFLICT');
    expect((await a.call('hosting.backupPoint', { destination: archive, overwrite: true })).files).toBe(saved.files);
    // Archive dans le dossier du point : refusée.
    expect(await code(a.call('hosting.backupPoint', { destination: join(dir, 'x.zip') }))).toBe('VALIDATION');

    // Restauration dans un dossier non vide : refusée ; dans un dossier neuf : fichier par fichier identique.
    mkdirSync(join(root, 'plein'));
    writeFileSync(join(root, 'plein', 'f'), 'x');
    expect(await code(a.call('hosting.restorePoint', { path: archive, directory: join(root, 'plein') }))).toBe('CONFLICT');
    const restored = join(root, 'point-restaure');
    expect((await a.call('hosting.restorePoint', { path: archive, directory: restored })).files).toBe(saved.files);
    // Le marqueur de durcissement NTFS (CH-102) est propre au poste : jamais sauvegardé, donc hors comparaison
    // — comme le verrou et la demande d'arrêt, exclus eux-mêmes parce qu'absents au moment de la copie.
    const list = (d: string): string[] =>
      readdirSync(d, { recursive: true, withFileTypes: true })
        .filter((e) => e.isFile())
        .map((e) => join(e.parentPath, e.name).slice(d.length))
        .filter((f) => f.split(/[\\/]/).pop() !== ACL_MARKER_FILE)
        .sort();
    expect(list(restored)).toEqual(list(dir));
    for (const f of list(dir)) expect(readFileSync(join(restored, f)).equals(readFileSync(join(dir, f)))).toBe(true);

    // Reprise du dossier restauré (déménagement sur ce poste) : même numérotation, les envois continuent.
    await a.call('hosting.forgetLocal', { confirm: true });
    const moved = await a.call('hosting.createLocal', { directory: restored, port: Number(new URL(url).port) });
    expect(moved.status.point!.url).toBe(url);
    await a.call('projects.create', { name: 'Beta', methodKey: 'builtin.simple' });
    expect(await a.call('sync.syncNow')).toMatchObject({ ok: true, sent: 1 });
    const r = await fetch(`${url}/v1/ops?after=0`, { headers: { authorization: `Bearer ${(await a.call('sync.issueAccountToken', { accountId: account.id, bootstrapToken: moved.bootstrapToken })).token}` } });
    const body = (await r.json()) as { ops: { seq: number }[] };
    expect(body.ops.map((o) => o.seq)).toEqual([1, 2]);
    await a.call('hosting.stopLocal');

    // Le dossier du point d'un autre espace n'est pas repris.
    const other = await teamApp('Dominique');
    expect(await code(other.a.call('hosting.createLocal', { directory: restored }))).toBe('VALIDATION');
  }, 120_000);

  it('arrêt inattendu du point : état « arrêté sur une erreur » et message lisible', async () => {
    root = fresh();
    const { a } = await teamApp();
    await a.call('hosting.createLocal', { directory: join(root, 'point') });
    const pid = (JSON.parse(readFileSync(join(root, 'point', 'point-admin.lock'), 'utf8')) as { pid: number }).pid;
    process.kill(pid, 'SIGKILL');
    for (let i = 0; i < 50 && (await a.call('hosting.localStatus')).state === 'running'; i++) await new Promise((r) => setTimeout(r, 100));
    const s = await a.call('hosting.localStatus');
    expect(s.state).toBe('failed');
    expect(s.lastError).toMatch(/arrêté|point/);
    // Relance possible (verrou d'un processus mort ignoré).
    expect((await a.call('hosting.startLocal')).state).toBe('running');
  }, 120_000);

  it('coffre sans chiffrement : jeton d’amorçage gardé en mémoire seulement, jamais écrit ; relance dans la session', async () => {
    root = fresh();
    const vault = new MemorySecretStore(false);
    const a = app('Camille', vault);
    await a.call('workspace.create', { directory: join(root, 'espaces', 'Camille'), name: 'Équipe' });
    await a.call('access.enableTeam', { confirm: true });
    const created = await a.call('hosting.createLocal', { directory: join(root, 'point') });
    expect(created.status).toMatchObject({ available: true, state: 'running', bootstrapToken: 'memory' });
    expect(vault.keys()).toEqual([]);
    await a.call('hosting.stopLocal');
    expect((await a.call('hosting.startLocal')).state).toBe('running');
    // Fermeture de l'application (mémoire perdue) : relance refusée, renouvellement demandé.
    await stopAllLocalPoints();
    expect((await a.call('hosting.localStatus')).bootstrapToken).toBe('absent');
    expect(await code(a.call('hosting.startLocal'))).toBe('NOT_FOUND');
    expect((await a.call('hosting.renewBootstrapToken', { confirm: true })).status.bootstrapToken).toBe('memory');
    expect((await a.call('hosting.startLocal')).state).toBe('running');
  }, 120_000);

  it('verrou d’un processus étranger : jamais signalé ; périmé, il n’empêche ni le démarrage ni la sauvegarde (MC10-O-1)', async () => {
    root = fresh();
    const { a } = await teamApp();
    const dir = join(root, 'point');
    await a.call('hosting.createLocal', { directory: dir });
    await a.call('hosting.stopLocal');
    const foreign = spawn(process.execPath, ['-e', 'setTimeout(() => {}, 120000)'], { stdio: 'ignore' });
    const exited = new Promise((r) => foreign.on('exit', r));
    try {
      const lock = join(dir, 'point-admin.lock');
      // Verrou frais d'un processus étranger (pid réattribué) : « en marche » au plus STALE_MS, mais jamais tué.
      writeFileSync(lock, JSON.stringify({ pid: foreign.pid, nonce: newLockNonce(), startedAt: '' }));
      expect((await a.call('hosting.localStatus')).state).toBe('running');
      expect((await a.call('hosting.stopLocal')).state).toBe('stopped');
      expect(foreign.exitCode).toBeNull();
      // Verrou périmé : ignoré ; démarrage et sauvegarde possibles ; l'étranger vit toujours.
      writeFileSync(lock, JSON.stringify({ pid: foreign.pid, nonce: newLockNonce(), startedAt: '' }));
      const old = new Date(Date.now() - STALE_MS - 5_000);
      utimesSync(lock, old, old);
      expect((await a.call('hosting.localStatus')).state).toBe('stopped');
      expect((await a.call('hosting.backupPoint', { destination: join(root, 'p.zip') })).files).toBeGreaterThan(0);
      expect((await a.call('hosting.startLocal')).state).toBe('running');
      await a.call('hosting.stopLocal');
      expect(foreign.exitCode).toBeNull();
      expect(foreign.signalCode).toBeNull();
    } finally {
      foreign.kill('SIGKILL');
      await exited;
    }
  }, 120_000);

  it('chemins sur le chemin réel : jamais dans l’espace ouvert, remplacement réservé à une archive de point (MC10-O-2)', async () => {
    root = fresh();
    const { a } = await teamApp();
    const ws = join(root, 'espaces', 'Camille');
    symlinkSync(join(ws, 'files'), join(root, 'lien-espace'));
    expect(await code(a.call('hosting.createLocal', { directory: join(root, 'lien-espace', 'point') }))).toBe('VALIDATION');
    const dir = join(root, 'point');
    const created = await a.call('hosting.createLocal', { directory: dir });
    // État initial conservé dans les réglages de ce poste, hors du dossier du point (MC10-O-6, MC11-O-1).
    expect(existsSync(join(root, 'reglages-Camille', 'hosting', `etat-initial-${created.status.point!.pointId}.zip`))).toBe(true);
    expect(existsSync(join(dir, 'etat-initial.posbackup'))).toBe(false);
    await a.call('hosting.stopLocal');
    const base = readFileSync(join(ws, 'workspace.sqlite'));
    expect(await code(a.call('hosting.backupPoint', { destination: join(ws, 'workspace.sqlite'), overwrite: true }))).toBe('VALIDATION');
    expect(await code(a.call('hosting.backupPoint', { destination: join(ws, 'files', 'p.zip') }))).toBe('VALIDATION');
    expect(await code(a.call('hosting.backupPoint', { destination: join(root, 'lien-espace', 'p.zip') }))).toBe('VALIDATION');
    expect(readFileSync(join(ws, 'workspace.sqlite')).equals(base)).toBe(true);
    writeFileSync(join(root, 'autre.txt'), 'garder');
    expect(await code(a.call('hosting.backupPoint', { destination: join(root, 'autre.txt'), overwrite: true }))).toBe('VALIDATION');
    expect(readFileSync(join(root, 'autre.txt'), 'utf8')).toBe('garder');
    await a.call('hosting.backupPoint', { destination: join(root, 'p.zip') });
    expect(await code(a.call('hosting.restorePoint', { path: join(root, 'p.zip'), directory: join(ws, 'files', 'restaure') }))).toBe('VALIDATION');
    expect(await code(a.call('hosting.restorePoint', { path: join(root, 'p.zip'), directory: join(root, 'lien-espace', 'restaure') }))).toBe('VALIDATION');
  }, 120_000);

  it('état initial : hors du dossier du point et de ses sauvegardes, jamais repris d’un dossier (MC11-O-1, MC11-O-2)', async () => {
    root = fresh();
    const { a } = await teamApp();
    const ws = join(root, 'espaces', 'Camille');
    mkdirSync(join(ws, 'files', 'recordings'), { recursive: true });
    writeFileSync(join(ws, 'files', 'recordings', 'audio-du-poste.bin'), 'donnée propre au poste');
    // Archive d'un autre espace laissée à l'ancien emplacement : jamais reprise.
    const other = await teamApp('Dominique');
    const dir = join(root, 'point');
    mkdirSync(dir);
    await other.a.call('backup.create', { destination: join(dir, 'etat-initial.posbackup'), password: 'mot-de-passe-de-test' });
    const { status, bootstrapToken } = await a.call('hosting.createLocal', { directory: dir });
    const camille = (await a.call('access.status')).currentAccount!;
    await a.call('sync.configure', { url: status.point!.url!, profile: 'poste' });
    // Le point sert bien cet espace (compte connu), pas celui de l'archive trouvée sur place.
    expect((await a.call('sync.issueAccountToken', { accountId: camille.id, bootstrapToken })).accountId).toBe(camille.id);
    const kept = join(root, 'reglages-Camille', 'hosting', `etat-initial-${status.point!.pointId}.zip`);
    expect(existsSync(kept)).toBe(true);
    await a.call('hosting.stopLocal');
    const names = (d: string): string[] =>
      readdirSync(d, { recursive: true, withFileTypes: true }).filter((e) => e.isFile()).map((e) => join(e.parentPath, e.name).slice(d.length + 1));
    expect(names(dir).filter((n) => n.includes('audio-du-poste'))).toEqual([]);
    const archive = join(root, 'point.zip');
    await a.call('hosting.backupPoint', { destination: archive });
    const archiveReader = StreamZipReader.open(archive);
    const entries = archiveReader.entries.map((e) => e.name);
    archiveReader.close();
    expect(entries.some((n) => n.includes('audio-du-poste') || n.includes('recordings/'))).toBe(false);
    expect(entries).not.toContain('etat-initial.posbackup');
    // Oubli du point : l'état initial gardé sur ce poste est retiré.
    await a.call('hosting.forgetLocal', { confirm: true });
    expect(existsSync(kept)).toBe(false);
  }, 120_000);

  it('création échouée : état initial retiré des réglages ; message lisible, jamais « Node.js v… » (MC12-O-2, MC12-O-5)', async () => {
    root = fresh();
    const { a } = await teamApp();
    const entry = process.env.POS_POINT_ENTRY;
    process.env.POS_POINT_ENTRY = join(root, 'absent', 'point.js');
    try {
      let message = '';
      try {
        await a.call('hosting.createLocal', { directory: join(root, 'point') });
      } catch (e) {
        message = e instanceof Error ? e.message : String(e);
      }
      expect(message).toMatch(/n’a pas démarré : erreur interne du point ou installation incomplète/);
      expect(message).not.toMatch(/Node\.js v/);
      const kept = join(root, 'reglages-Camille', 'hosting');
      expect(existsSync(kept) ? readdirSync(kept) : []).toEqual([]);
      expect((await a.call('hosting.localStatus')).state).toBe('absent');
    } finally {
      process.env.POS_POINT_ENTRY = entry;
    }
  }, 120_000);

  it('refus de configuration du point (code 2) : message du point conservé (MC13-O-2)', async () => {
    root = fresh();
    const { a } = await teamApp();
    const fake = join(root, 'point-refus.js');
    writeFileSync(fake, "process.stderr.write('Configuration refusée : essai du code 2.\\n'); process.exit(2);\n");
    const entry = process.env.POS_POINT_ENTRY;
    process.env.POS_POINT_ENTRY = fake;
    try {
      let message = '';
      try {
        await a.call('hosting.createLocal', { directory: join(root, 'point') });
      } catch (e) {
        message = e instanceof Error ? e.message : String(e);
      }
      expect(message).toBe('Le point n’a pas démarré : Configuration refusée : essai du code 2.');
    } finally {
      process.env.POS_POINT_ENTRY = entry;
    }
  }, 120_000);

  it('arrêt brutal puis pid réattribué : notre verrou mort n’est plus « en marche », arrêt immédiat (MC11-O-7)', async () => {
    root = fresh();
    const { a } = await teamApp();
    const dir = join(root, 'point');
    await a.call('hosting.createLocal', { directory: dir });
    const lockPath = join(dir, 'point-admin.lock');
    const lock = JSON.parse(readFileSync(lockPath, 'utf8')) as { pid: number; nonce: string; startedAt: string };
    process.kill(lock.pid, 'SIGKILL');
    // Arrêt du point constaté avant la suite (recette Windows du 2026-10-16, run 38912913209 : sur la machine hébergée
    // chargée, la sortie n'était pas encore vue au bout de 5 s ; l'essai continuait sans le savoir et le verrou réécrit
    // ci-dessous passait pour celui d'un point en marche). Attente bornée à 30 s, puis exigée.
    let observed = (await a.call('hosting.localStatus')).state;
    for (let i = 0; i < 300 && observed === 'running'; i++) {
      await new Promise((r) => setTimeout(r, 100));
      observed = (await a.call('hosting.localStatus')).state;
    }
    expect(observed).not.toBe('running');
    const foreign = spawn(process.execPath, ['-e', 'setTimeout(() => {}, 120000)'], { stdio: 'ignore' });
    const exited = new Promise((r) => foreign.on('exit', r));
    try {
      writeFileSync(lockPath, JSON.stringify({ ...lock, pid: foreign.pid }));
      expect((await a.call('hosting.localStatus')).state).toBe('failed');
      const t0 = Date.now();
      await a.call('hosting.stopLocal');
      expect(Date.now() - t0).toBeLessThan(2_000);
      expect(foreign.exitCode).toBeNull();
    } finally {
      foreign.kill('SIGKILL');
      await exited;
    }
  }, 120_000);

  it.skipIf(process.platform !== 'linux')('processus du point : jeton jamais dans la ligne de commande ; variables transmises exactement listées (MC10-O-3)', async () => {
    root = fresh();
    const { a } = await teamApp();
    const dir = join(root, 'point');
    const { bootstrapToken } = await a.call('hosting.createLocal', { directory: dir });
    await a.call('hosting.stopLocal');
    await a.call('hosting.startLocal');
    const pid = (JSON.parse(readFileSync(join(dir, 'point-admin.lock'), 'utf8')) as { pid: number }).pid;
    const cmdline = readFileSync(`/proc/${pid}/cmdline`, 'utf8');
    expect(cmdline).not.toContain(bootstrapToken);
    const env = readFileSync(`/proc/${pid}/environ`, 'utf8').split('\0').filter(Boolean).map((l) => l.slice(0, l.indexOf('=')));
    const copied = ['SystemRoot', 'TEMP', 'TMP', 'HOME', 'USERPROFILE', 'LANG'].filter((k) => process.env[k]);
    const expected = ['PATH', 'POS_SYNC_TOKEN', 'POS_SYNC_HOST', 'POS_SYNC_PORT', 'POS_SYNC_DATA', 'POS_POINT_PARENT', ...copied, ...(process.versions.electron ? ['ELECTRON_RUN_AS_NODE'] : [])];
    expect(env.sort()).toEqual(expected.sort());
  }, 120_000);

  // Témoin Windows de l'essai ci-dessus : pas de /proc, l'environnement d'un autre processus n'est pas relisible ; la ligne
  // de commande l'est (WMI, Windows PowerShell présent sur le poste) — le jeton n'y figure jamais (MC10-O-3).
  it.skipIf(process.platform !== 'win32')('processus du point (Windows) : jeton jamais dans la ligne de commande, lue par WMI (MC10-O-3 ; environnement non relisible sans /proc)', async () => {
    root = fresh();
    const { a } = await teamApp();
    const dir = join(root, 'point');
    const { bootstrapToken } = await a.call('hosting.createLocal', { directory: dir });
    const pid = (JSON.parse(readFileSync(join(dir, 'point-admin.lock'), 'utf8')) as { pid: number }).pid;
    const r = spawnSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', `(Get-CimInstance Win32_Process -Filter 'ProcessId=${pid}').CommandLine`], { encoding: 'utf8' });
    expect(r.status, r.stderr).toBe(0);
    expect(r.stdout, 'ligne de commande du point lue').toContain('point.js');
    expect(r.stdout).not.toContain(bootstrapToken);
  }, 120_000);

  const hasOpenssl = spawnSync('openssl', ['version']).status === 0;
  it.skipIf(!hasOpenssl)('certificat autosigné : empreinte SHA-256 conforme à openssl, adresse https, clé contrôlée', async () => {
    root = fresh();
    const cert = join(root, 'point.crt');
    const key = join(root, 'point.key');
    execFileSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-keyout', key, '-out', cert, '-days', '2', '-subj', '/CN=127.0.0.1', '-addext', 'subjectAltName=IP:127.0.0.1'], { stdio: 'pipe' });
    const expected = /Fingerprint=([0-9A-F:]+)/.exec(execFileSync('openssl', ['x509', '-in', cert, '-noout', '-fingerprint', '-sha256'], { encoding: 'utf8' }))![1]!.replace(/:/g, '').toLowerCase();
    const other = join(root, 'autre.key');
    execFileSync('openssl', ['genpkey', '-algorithm', 'RSA', '-out', other], { stdio: 'pipe' });
    const { a } = await teamApp();
    expect(await code(a.call('hosting.createLocal', { directory: join(root, 'point'), certificatePath: cert, keyPath: other }))).toBe('VALIDATION');
    expect(await code(a.call('hosting.createLocal', { directory: join(root, 'point'), certificatePath: cert }))).toBe('VALIDATION');
    const created = await a.call('hosting.createLocal', { directory: join(root, 'point'), certificatePath: cert, keyPath: key });
    expect(created.status.point).toMatchObject({ tls: true, certificateSha256: expected });
    expect(created.status.point!.url).toMatch(/^https:\/\/127\.0\.0\.1:\d+$/);
    expect(created.status.state).toBe('running');
  }, 120_000);

  it('lancement refusé sous un compte non réservé (L6-b, Q-17) : un autre exemplaire de l’espace ouvert par ce compte', async () => {
    root = fresh();
    const { a } = await teamApp();
    const ws = join(root, 'espaces', 'Camille');
    // Second exemplaire du même espace (même identifiant de manifeste) ouvert par ce compte : non réservé à l'équipe.
    const copie = join(root, 'autre-exemplaire');
    mkdirSync(copie, { recursive: true });
    writeFileSync(join(copie, 'project-os-workspace.json'), readFileSync(join(ws, 'project-os-workspace.json')));
    a.settings.update((s) => {
      s.recent.unshift({ directory: copie, name: 'Autre exemplaire', lastOpenedAt: new Date().toISOString() });
    });

    const dir = join(root, 'point');
    let message = '';
    try {
      await a.call('hosting.createLocal', { directory: dir });
    } catch (e) {
      message = e instanceof Error ? e.message : String(e);
    }
    expect(message).toMatch(/Lancement refusé : ce compte a ouvert un autre exemplaire/);
    expect(message).toMatch(/Autre exemplaire/);
    expect(message).toMatch(/réservé/);
    expect(await code(a.call('hosting.createLocal', { directory: dir }))).toBe('CONFLICT');
    expect(existsSync(dir)).toBe(false);

    // Un espace d'une autre équipe dans les récents ne bloque pas davantage (lecture stricte : même espace seulement).
    const autreEquipe = join(root, 'espace-autre-equipe');
    mkdirSync(autreEquipe, { recursive: true });
    writeFileSync(join(autreEquipe, 'project-os-workspace.json'), JSON.stringify({ format: 'project-os/workspace', formatVersion: 1, id: 'autre-id', createdAt: '2026-10-08T00:00:00Z' }));
    a.settings.update((s) => {
      s.recent.unshift({ directory: autreEquipe, name: 'Autre équipe', lastOpenedAt: new Date().toISOString() });
    });
    expect(await code(a.call('hosting.createLocal', { directory: dir }))).toBe('CONFLICT');

    // Refus levé quand l'autre exemplaire n'y est plus (retiré des récents) : création puis arrêt.
    a.settings.update((s) => {
      s.recent = s.recent.filter((r) => r.directory !== copie && r.directory !== autreEquipe);
    });
    await a.call('hosting.createLocal', { directory: dir });
    await a.call('hosting.stopLocal');

    // startLocal : re-détection à chaque lancement (les espaces récents du compte évoluent).
    a.settings.update((s) => {
      s.recent.unshift({ directory: copie, name: 'Autre exemplaire', lastOpenedAt: new Date().toISOString() });
    });
    expect(await code(a.call('hosting.startLocal'))).toBe('CONFLICT');
    const refused = await statusOf(a);
    expect(refused.state).toBe('failed');
    expect(refused.lastError).toMatch(/autre exemplaire/);

    // Le refus est levé quand l'autre exemplaire disparaît du disque (manifeste illisible : plus une preuve).
    rmSync(copie, { recursive: true, force: true });
    const again = await a.call('hosting.startLocal');
    expect(again.state).toBe('running');
    await a.call('hosting.stopLocal');
  }, 120_000);

  it('sauvegarde planifiée (L6-c) : échéance atteinte point arrêté → archive ; en marche → report « en retard »', async () => {
    root = fresh();
    let t = Date.parse('2026-10-08T12:00:00.000Z');
    const a = env!.makeApp({ clock: () => new Date(t), settingsDir: join(root, 'reglages-Camille'), defaultWorkspacesDir: join(root, 'espaces'), defaultUserName: 'Camille' });
    await a.call('workspace.create', { directory: join(root, 'espaces', 'Camille'), name: 'Équipe' });
    await a.call('access.enableTeam', { confirm: true });
    const dir = join(root, 'point');
    const created = await a.call('hosting.createLocal', { directory: dir });
    const pointId = created.status.point!.pointId;

    // Le plan est dit : prochaine échéance ≈ création + 24 h, aucune archive encore.
    const s0 = await statusOf(a);
    expect(s0.backup).toMatchObject({ everyHours: 24, overdue: false, lastAt: null, lastPath: null, lastError: null });
    expect(s0.backup!.destinationDir).toBe(join(root, 'sauvegardes-du-point'));
    expect(Date.parse(s0.backup!.nextDueAt!)).toBeGreaterThan(t);

    await a.call('hosting.stopLocal');
    // Avant l'échéance : rien ; sans espace ouvert non plus.
    expect((await hostingBackupTick(a)).ran).toBe(false);
    expect((await hostingBackupTick(env!.makeApp({ settingsDir: join(root, 'reglages-vide') }))).ran).toBe(false);

    // Échéance atteinte, point arrêté : archive roulante écrite à côté du dossier du point.
    t += 25 * 3_600_000;
    const dest = join(root, 'sauvegardes-du-point', `point-${pointId}.zip`);
    expect(await hostingBackupTick(a)).toMatchObject({ ran: true, overdue: false, error: null });
    expect(existsSync(dest)).toBe(true);
    const destReader = StreamZipReader.open(dest);
    expect(destReader.entries.some((e) => e.name === 'project-os-point.json')).toBe(true);
    destReader.close();
    const s1 = await statusOf(a);
    expect(s1.backup).toMatchObject({ overdue: false, lastAt: new Date(t).toISOString(), lastPath: dest, lastError: null });
    expect(Date.parse(s1.backup!.nextDueAt!)).toBeGreaterThan(t);

    // En marche à l'échéance : reporté, affiché « en retard », jamais d'arrêt automatique du point.
    await a.call('hosting.startLocal');
    t += 25 * 3_600_000;
    expect(await hostingBackupTick(a)).toMatchObject({ ran: false, overdue: true });
    const s2 = await statusOf(a);
    expect(s2.backup!.overdue).toBe(true);
    expect(s2.state).toBe('running');

    // Au prochain arrêt du point, l'échéance est honorée (archive réécrite, « en retard » levé).
    await a.call('hosting.stopLocal');
    expect(await hostingBackupTick(a)).toMatchObject({ ran: true, overdue: false });
    expect((await statusOf(a)).backup!.overdue).toBe(false);

    // Oubli : le plan disparaît avec le point ; l'archive est conservée (comme le dossier du point).
    await a.call('hosting.forgetLocal', { confirm: true });
    expect((await statusOf(a)).backup).toBeNull();
    expect(existsSync(dest)).toBe(true);
  }, 120_000);
});
