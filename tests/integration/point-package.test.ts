/**
 * Entrée empaquetée du point (chantier O, UC-42, lot C6) : `scripts/build-point.mjs`, lancement seul comme dans un
 * conteneur ou une unité systemd (sans l'application), verrou de lancement, arrêt par SIGTERM, outil `point-admin`
 * (sauvegarde refusée point en marche, sauvegarde et restauration, empreinte), cohérence des exemples de `deploy/point`
 * avec les variables lues par le point de K.
 */
import { execFileSync, spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { MemorySecretStore } from '../../src/backend/app/secrets';
import { STALE_MS } from '../../src/backend/point-admin/lock';
import { testEnv, type TestEnv } from '../helpers/backend';

const BOOT = 'jeton-d-amorcage-du-point-empaquete-0123456789';
let env: TestEnv;
let root: string;
let buildRoot: string;
let dist: string;

beforeAll(() => {
  env = testEnv();
  root = env.root;
  // Hors de dist/ (MC11-O-8) : dossier temporaire absent, seul autre cas accepté par build-point.mjs.
  buildRoot = mkdtempSync(join(tmpdir(), 'pos-point-pkg-build-'));
  dist = join(buildRoot, 'point');
  execFileSync(process.execPath, ['scripts/build-point.mjs', dist], { stdio: 'pipe' });
}, 120_000);
afterAll(() => {
  env.cleanup();
  rmSync(buildRoot, { recursive: true, force: true });
});

const admin = (...args: string[]) => spawnSync(process.execPath, [join(dist, 'point-admin.js'), ...args], { encoding: 'utf8' });

function startPoint(env: Record<string, string>) {
  const child = spawn(process.execPath, ['--disable-warning=ExperimentalWarning', join(dist, 'point.js')], {
    env: { PATH: process.env.PATH ?? '', POS_SYNC_TOKEN: BOOT, ...env },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  const exit = new Promise<number | null>((r) => child.on('exit', (c) => r(c)));
  const port = new Promise<number>((resolve, reject) => {
    let out = '';
    const on = (d: Buffer) => {
      out += String(d);
      const m = /LISTENING (\d+)/.exec(out);
      if (m) resolve(Number(m[1]));
    };
    child.stdout!.on('data', on);
    child.stderr!.on('data', on);
    void exit.then((c) => reject(new Error(`point arrêté (${c}) : ${out}`)));
  });
  return { child, port, exit };
}

describe('entrée empaquetée du point', () => {
  it('contenu construit : point.js, point-admin.js, package.json (Node >= 22.13)', () => {
    expect(readdirSync(dist).sort()).toEqual(['package.json', 'point-admin.js', 'point-admin.js.map', 'point.js', 'point.js.map']);
    expect(JSON.parse(readFileSync(join(dist, 'package.json'), 'utf8'))).toMatchObject({ main: 'point.js', engines: { node: '>=22.13' } });
    expect(admin().status).toBe(64);
  });

  it('lancé seul (conteneur, systemd) : verrou, sauvegarde refusée en marche, arrêt SIGTERM, sauvegarde et restauration par point-admin', async () => {
    const app = env.makeApp({ secrets: new MemorySecretStore(), settingsDir: join(root, 'reglages'), defaultWorkspacesDir: join(root, 'espaces'), defaultUserName: 'Camille' });
    await app.call('workspace.create', { directory: join(root, 'espaces', 'A'), name: 'Équipe' });
    await app.call('access.enableTeam', { confirm: true });
    await app.call('backup.create', { destination: join(root, 'etat-initial.posbackup') });
    await app.call('workspace.close');
    const data = join(root, 'point');
    const p = startPoint({ POS_SYNC_DATA: data, POS_SYNC_ARCHIVE: join(root, 'etat-initial.posbackup') });
    const port = await p.port;
    expect(JSON.parse(readFileSync(join(data, 'point-admin.lock'), 'utf8'))).toMatchObject({ pid: p.child.pid, nonce: expect.stringMatching(/^[0-9a-f]{32}$/) });
    const health = await fetch(`http://127.0.0.1:${port}/v1/health`, { headers: { authorization: `Bearer ${BOOT}` } });
    expect(await health.json()).toMatchObject({ protocol: 'project-os-sync/1' });
    // Second point sur le même dossier : refusé.
    const second = startPoint({ POS_SYNC_DATA: data });
    second.port.catch(() => undefined);
    expect(await second.exit).toBe(2);
    const refused = admin('sauvegarder', data, join(root, 'p.zip'));
    expect(refused.status).toBe(1);
    expect(refused.stderr).toMatch(/en marche/);

    p.child.kill('SIGTERM');
    expect(await p.exit).toBe(0);
    expect(existsSync(join(data, 'point-admin.lock'))).toBe(false);

    const saved = admin('sauvegarder', data, join(root, 'p.zip'));
    expect(saved.status, saved.stderr).toBe(0);
    expect(saved.stdout).toMatch(/SHA-256 [0-9a-f]{64}/);
    const restored = admin('restaurer', join(root, 'p.zip'), join(root, 'restaure'));
    expect(restored.status, restored.stderr).toBe(0);
    // Le dossier restauré redémarre sans archive (espace du point repris tel quel).
    const again = startPoint({ POS_SYNC_DATA: join(root, 'restaure') });
    expect(await again.port).toBeGreaterThan(0);
    again.child.kill('SIGTERM');
    expect(await again.exit).toBe(0);
  }, 120_000);

  it('battement : point en marche au-delà de STALE_MS toujours verrouillé ; arrêt par demande portant le nonce, pas un autre (MC11-O-3)', async () => {
    const data = join(root, 'restaure');
    const p = startPoint({ POS_SYNC_DATA: data });
    await p.port;
    await new Promise((r) => setTimeout(r, STALE_MS + 3_000));
    const second = startPoint({ POS_SYNC_DATA: data });
    second.port.catch(() => undefined);
    expect(await second.exit).toBe(2);
    expect(admin('sauvegarder', data, join(root, 'p2.zip')).status).toBe(1);
    // Demande d'arrêt d'un autre nonce : ignorée ; puis celle du verrou : arrêt propre, verrou retiré.
    writeFileSync(join(data, 'point-admin.stop'), '0'.repeat(32));
    await new Promise((r) => setTimeout(r, 3_000));
    expect(p.child.exitCode).toBeNull();
    const { nonce } = JSON.parse(readFileSync(join(data, 'point-admin.lock'), 'utf8')) as { nonce: string };
    writeFileSync(join(data, 'point-admin.stop'), nonce);
    expect(await p.exit).toBe(0);
    expect(existsSync(join(data, 'point-admin.lock'))).toBe(false);
    expect(existsSync(join(data, 'point-admin.stop'))).toBe(false);
  }, 120_000);

  it.skipIf(spawnSync('openssl', ['version']).status !== 0)('script de certificat autosigné et empreinte de point-admin : identiques à openssl', () => {
    const out = join(root, 'certs');
    const r = spawnSync('sh', ['deploy/point/generer-certificat.sh', 'point.exemple', out], { encoding: 'utf8' });
    expect(r.status, r.stderr).toBe(0);
    const printed = /Empreinte SHA-256 à épingler : ([0-9a-f]{64})/.exec(r.stdout)![1];
    expect(admin('empreinte', join(out, 'point.crt')).stdout.trim()).toBe(printed);
    const text = execFileSync('openssl', ['x509', '-in', join(out, 'point.crt'), '-noout', '-text'], { encoding: 'utf8' });
    expect(text).toContain('DNS:point.exemple');
  });

  it('build-point.mjs : cibles refusées, rien de supprimé, où que soit le dépôt (MC10-O-8, MC12-O-1, MC13-O-1, MC14-O-1 à O-4)', () => {
    const run = (target: string, env: NodeJS.ProcessEnv = process.env) => spawnSync(process.execPath, ['scripts/build-point.mjs', target], { encoding: 'utf8', env });
    // Traces possibles, retirées même en échec (MC14-O-4).
    const traces = ['autre-dossier', 'autre-x', 'dist-ext', join('src', 'essai'), join('dist', 'lx'), join('dist', 'y'), join('dist', 'y2')];
    const work = mkdtempSync(join(tmpdir(), 'pos-point-cibles-'));
    const distExisted = existsSync('dist');
    try {
      // Dossier temporaire non vide (propre à ce test, indépendant de l'ordre) : refusé, rien supprimé.
      const full = join(work, 'plein');
      mkdirSync(full);
      writeFileSync(join(full, 'garder.txt'), 'x');
      expect(run(full).status).toBe(64);
      expect(existsSync(join(full, 'garder.txt'))).toBe(true);
      expect(run(tmpdir()).status).toBe(64);
      for (const t of ['dist', '.', 'dist/..', 'src', 'dist/./', 'DIST']) expect(run(t).status, t).toBe(64);
      // Dépôt simulé sous le dossier temporaire du système (cas de la coordination).
      const parent = dirname(process.cwd());
      const tmpEnv = { ...process.env, TMPDIR: parent, TMP: parent, TEMP: parent };
      for (const t of ['dist', 'src/essai', 'autre-dossier']) expect(run(t, tmpEnv).status, `sous TMPDIR : ${t}`).toBe(64);
      // Liens hors du dépôt vers le dépôt et vers src/ : chemins réels, `..` appliqué après le lien (MC13-O-1, MC14-O-1).
      symlinkSync(process.cwd(), join(work, 'depot'));
      symlinkSync(join(process.cwd(), 'src'), join(work, 'lien-src'));
      for (const t of [join(work, 'depot', 'dist'), join(work, 'depot', 'autre-dossier'), `${join(work, 'lien-src')}/../dist-ext`, `${join(work, 'lien-src')}/../dist`]) {
        expect(run(t).status, t).toBe(64);
      }
      // Lien dans dist/ vers l'extérieur, puis `..` : jamais d'action hors du chemin contrôlé (MC14-O-1).
      mkdirSync(join(work, 'victime', 'inner'), { recursive: true });
      mkdirSync(join(work, 'victime', 'y'));
      writeFileSync(join(work, 'victime', 'y', 'garder.txt'), 'x');
      mkdirSync('dist', { recursive: true });
      symlinkSync(join(work, 'victime', 'inner'), join('dist', 'lx'));
      expect(run('dist/lx/../y').status).toBe(64);
      expect(existsSync(join(work, 'victime', 'y', 'garder.txt'))).toBe(true);
      // `..` après un segment absent : refusé comme par le système (MC15-O-1) ; rien supprimé ni écrit.
      mkdirSync(join(work, 'victime', 'inner', 'y2'));
      writeFileSync(join(work, 'victime', 'inner', 'y2', 'garder.txt'), 'x');
      symlinkSync(process.cwd(), join(work, 'lien-depot'));
      const absentDotDot = run('dist/absent/../lx/y2');
      expect([absentDotDot.status, absentDotDot.stderr]).toEqual([64, expect.stringMatching(/« \.\. » après un dossier absent/)]);
      expect(existsSync(join(work, 'victime', 'inner', 'y2', 'garder.txt'))).toBe(true);
      expect(run(`${join(work, 'absent')}/../lien-depot/autre-x`).status).toBe(64);
      // Cible acceptée à travers un lien : le point est écrit au chemin contrôlé, jamais au texte d'origine (MC15-O-3).
      mkdirSync(join(work, 'victime', 'vide'));
      expect(run('dist/lx/../vide').status).toBe(0);
      expect(readdirSync(join(work, 'victime', 'vide')).sort()).toEqual(['package.json', 'point-admin.js', 'point-admin.js.map', 'point.js', 'point.js.map']);
      expect(existsSync(join('dist', 'vide'))).toBe(false);
      // Cible qui est un fichier ou qui traverse un fichier : message clair (MC15-O-5).
      writeFileSync(join(work, 'fichier'), 'x');
      const file = run(join(work, 'fichier'));
      expect([file.status, file.stderr]).toEqual([64, expect.stringMatching(/la cible est un fichier/)]);
      const through = run(join(work, 'fichier', 'x'));
      expect([through.status, through.stderr]).toEqual([64, expect.stringMatching(/traverse un fichier/)]);
      // Liens en boucle ou pendants : message clair, sortie 64 (MC14-O-3).
      symlinkSync(join(work, 'b'), join(work, 'a'));
      symlinkSync(join(work, 'a'), join(work, 'b'));
      symlinkSync(join(work, 'nulle-part'), join(work, 'pendant'));
      const loop = run(join(work, 'a', 'x'));
      expect([loop.status, loop.stderr]).toEqual([64, expect.stringMatching(/lien symbolique en boucle/)]);
      const dangling = run(join(work, 'pendant', 'sous'));
      expect([dangling.status, dangling.stderr]).toEqual([64, expect.stringMatching(/lien symbolique pendant/)]);
      for (const t of ['autre-dossier', 'dist-ext', join('src', 'essai')]) expect(existsSync(t), t).toBe(false);
    } finally {
      for (const t of [...traces, join('dist', 'vide')]) rmSync(t, { recursive: true, force: true });
      // dist/ absent au départ : retiré avec ce qu'un échec du test aurait pu y construire (MC15-O-4) ; un dist/
      // qui contient autre chose (construit par un autre processus) est laissé tel quel.
      if (!distExisted && existsSync('dist')) {
        for (const f of ['package.json', 'point.js', 'point.js.map', 'point-admin.js', 'point-admin.js.map']) rmSync(join('dist', f), { force: true });
        if (readdirSync('dist').length === 0) rmSync('dist', { recursive: true });
      }
      rmSync(work, { recursive: true, force: true });
    }
  });

  it('exemples de deploy/point : seulement des variables lues par le point, entrée point.js', () => {
    const read = (f: string) => readFileSync(join('deploy', 'point', f), 'utf8');
    const main = readFileSync('src/backend/sync-server/main.ts', 'utf8');
    const known = new Set([...main.matchAll(/POS_SYNC_[A-Z_]+/g)].map((m) => m[0]));
    for (const f of ['Containerfile', 'compose.example.yaml', 'project-os-point.service', 'windows/project-os-point.xml']) {
      const text = read(f);
      for (const v of text.matchAll(/POS_SYNC_[A-Z_]+/g)) expect(known, `${f} : ${v[0]}`).toContain(v[0]);
      if (f !== 'compose.example.yaml') expect(text, f).toContain('point.js');
    }
  });
});
