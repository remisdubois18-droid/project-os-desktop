/**
 * Entrée empaquetée du point (chantier O, UC-42, lot C6) : `scripts/build-point.mjs`, lancement seul comme dans un
 * conteneur ou une unité systemd (sans l'application), verrou de lancement, arrêt par SIGTERM, outil `point-admin`
 * (sauvegarde refusée point en marche, sauvegarde et restauration, empreinte), cohérence des exemples de `deploy/point`
 * avec les variables lues par le point de K.
 */
import { execFileSync, spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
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

  it('build-point.mjs : règle fermée, cibles refusées sans rien toucher (MC10-O-8 à MC16-O-6)', () => {
    const run = (target: string, opts: { cwd?: string; env?: NodeJS.ProcessEnv } = {}) =>
      spawnSync(process.execPath, [join(opts.cwd ?? process.cwd(), 'scripts', 'build-point.mjs'), target], { encoding: 'utf8', cwd: opts.cwd ?? process.cwd(), env: opts.env ?? process.env });
    const refused = (r: { status: number | null; stderr: string }, why: RegExp) => expect([r.status, r.stderr]).toEqual([64, expect.stringMatching(why)]);
    const work = mkdtempSync(join(tmpdir(), 'pos-point-cibles-'));
    try {
      // Dans le dépôt : seulement `dist/<nom>` (un segment sûr) ; jamais `dist`, une autre casse, plusieurs segments,
      // `..`, un antislash ni un nom trop long (MC16-O-1, O-3, O-4, O-6).
      for (const t of ['dist', 'dist/', '.', 'src', 'src/essai', 'DIST/x', 'Dist/x', 'dist/a/b', 'dist/..', 'dist/.', 'dist/a\\b', 'autre-dossier']) {
        expect(run(t).status, t).toBe(64);
      }
      refused(run(`dist/${'x'.repeat(300)}`), /255 octets au plus/);
      // Hors du dépôt : dossier temporaire existant, cible absente ; jamais un dossier non vide ni le dossier temporaire.
      mkdirSync(join(work, 'plein'));
      writeFileSync(join(work, 'plein', 'garder.txt'), 'x');
      refused(run(join(work, 'plein')), /doit être absente/);
      expect(existsSync(join(work, 'plein', 'garder.txt'))).toBe(true);
      refused(run(tmpdir()), /aucune cible dans le dépôt ni qui le contient|seul le dossier temporaire/);
      refused(run(join(work, 'absent', 'x')), /parent doit exister/);
      writeFileSync(join(work, 'fichier'), 'x');
      refused(run(join(work, 'fichier', 'x')), /parent doit/);
      refused(run(join(work, 'fichier')), /doit être absente/);
      // Liens hors du dépôt vers le dépôt ou vers src/ : refusés (cible dans le dépôt).
      symlinkSync(process.cwd(), join(work, 'depot'));
      symlinkSync(join(process.cwd(), 'src'), join(work, 'lien-src'));
      for (const t of [join(work, 'depot', 'dist'), join(work, 'depot', 'autre-x'), join(work, 'lien-src', 'essai-x'), `${join(work, 'lien-src')}/../dist-ext`]) {
        refused(run(t), /aucune cible dans le dépôt/);
      }
      // Dépôt simulé sous le dossier temporaire (cas de la coordination) : mêmes refus.
      const parent = dirname(process.cwd());
      const tmpEnv = { ...process.env, TMPDIR: parent, TMP: parent, TEMP: parent };
      for (const t of ['dist', 'src/essai', 'autre-dossier', join(process.cwd(), 'autre-x')]) expect(run(t, { env: tmpEnv }).status, `sous TMPDIR : ${t}`).toBe(64);
      // Cible acceptée hors du dépôt : le point est écrit au chemin réel affiché (MC16-O-4).
      const ok = run(join(work, 'neuf'));
      expect(ok.status, ok.stderr).toBe(0);
      expect(ok.stdout.trim()).toBe(`Point construit : ${join(realpathSync(work), 'neuf')}`);
      expect(readdirSync(join(work, 'neuf')).sort()).toEqual(['package.json', 'point-admin.js', 'point-admin.js.map', 'point.js', 'point.js.map']);

      // Dépôt factice dont `dist` est un lien vers la racine, vers src/ ou vers le dossier parent : refusé, rien vidé
      // (MC16-O-2).
      for (const [label, linkTo] of [['racine', '.'], ['src', 'src'], ['parent', '..']] as const) {
        const fake = join(work, `faux-depot-${label}`);
        mkdirSync(join(fake, 'scripts'), { recursive: true });
        mkdirSync(join(fake, 'src'));
        writeFileSync(join(fake, 'src', 'garder.txt'), 'x');
        writeFileSync(join(fake, 'garder.txt'), 'x');
        writeFileSync(join(fake, 'package.json'), readFileSync('package.json'));
        writeFileSync(join(fake, 'scripts', 'build-point.mjs'), readFileSync(join('scripts', 'build-point.mjs')));
        symlinkSync(join(process.cwd(), 'node_modules'), join(fake, 'node_modules'));
        symlinkSync(join(fake, linkTo), join(fake, 'dist'));
        for (const t of ['dist/src', 'dist/point', 'dist/x']) refused(run(t, { cwd: fake }), /jamais un lien/);
        expect(existsSync(join(fake, 'src', 'garder.txt')), label).toBe(true);
        expect(existsSync(join(fake, 'garder.txt')), label).toBe(true);
        // Cible `dist/<nom>` qui est elle-même un lien : refusée.
        rmSync(join(fake, 'dist'));
        mkdirSync(join(fake, 'dist'));
        symlinkSync(join(fake, 'src'), join(fake, 'dist', 'lien'));
        refused(run('dist/lien', { cwd: fake }), /jamais un lien/);
        expect(existsSync(join(fake, 'src', 'garder.txt')), label).toBe(true);
      }
    } finally {
      rmSync(work, { recursive: true, force: true });
    }
    for (const t of ['autre-dossier', 'autre-x', 'dist-ext', join('src', 'essai'), join('src', 'essai-x')]) expect(existsSync(t), t).toBe(false);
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
