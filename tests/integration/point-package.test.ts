/**
 * Entrée empaquetée du point (chantier O, UC-42, lot C6) : `scripts/build-point.mjs`, lancement seul comme dans un
 * conteneur ou une unité systemd (sans l'application), verrou de lancement, arrêt sans signal par demande portant le
 * nonce et arrêt forcé par le système (selon `process.platform`, recette Windows RW-O-1), outil `point-admin`
 * (sauvegarde refusée point en marche, sauvegarde et restauration, empreinte), cohérence des exemples de `deploy/point`
 * avec les variables lues par le point de K.
 */
import { execFileSync, spawn, spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { MemorySecretStore } from '../../src/backend/app/secrets';
import { heldPointLock, STALE_MS } from '../../src/backend/point-admin/lock';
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

/** Archive de l'état initial d'un espace d'équipe neuf, propre à chaque essai (recette Windows RW-O-2). */
async function initialArchive(tag: string): Promise<string> {
  const app = env.makeApp({ secrets: new MemorySecretStore(), settingsDir: join(root, `reglages-${tag}`), defaultWorkspacesDir: join(root, 'espaces'), defaultUserName: 'Camille' });
  await app.call('workspace.create', { directory: join(root, 'espaces', tag), name: 'Équipe' });
  await app.call('access.enableTeam', { confirm: true });
  const archive = join(root, `etat-initial-${tag}.zip`);
  await app.call('backup.create', { destination: archive });
  await app.call('workspace.close');
  return archive;
}

/**
 * Arrêt sans signal, identique sur tous les systèmes : demande `point-admin.stop` portant le nonce du verrou (chemin de
 * l'application pour un point qu'elle n'a pas lancé). Arrêt propre : code 0, verrou et demande retirés.
 */
async function stopByNonce(p: ReturnType<typeof startPoint>, data: string): Promise<void> {
  const { nonce } = JSON.parse(readFileSync(join(data, 'point-admin.lock'), 'utf8')) as { nonce: string };
  writeFileSync(join(data, 'point-admin.stop'), nonce);
  expect(await p.exit).toBe(0);
  expect(existsSync(join(data, 'point-admin.lock'))).toBe(false);
  expect(existsSync(join(data, 'point-admin.stop'))).toBe(false);
}

describe('entrée empaquetée du point', () => {
  it('contenu construit : point.js, point-admin.js, package.json (Node >= 22.13)', () => {
    expect(readdirSync(dist).sort()).toEqual(['package.json', 'point-admin.js', 'point-admin.js.map', 'point.js', 'point.js.map']);
    expect(JSON.parse(readFileSync(join(dist, 'package.json'), 'utf8'))).toMatchObject({ main: 'point.js', engines: { node: '>=22.13' } });
    expect(admin().status).toBe(64);
  });

  it('lancé seul (conteneur, systemd, service) : verrou, sauvegarde refusée en marche, arrêt forcé puis redémarrage à la même adresse, arrêt par demande, sauvegarde et restauration par point-admin', async () => {
    const data = join(root, 'point');
    const p = startPoint({ POS_SYNC_DATA: data, POS_SYNC_ARCHIVE: await initialArchive('seul') });
    const port = await p.port;
    expect(JSON.parse(readFileSync(join(data, 'point-admin.lock'), 'utf8'))).toMatchObject({ pid: p.child.pid, nonce: expect.stringMatching(/^[0-9a-f]{32}$/) });
    const health = await fetch(`http://127.0.0.1:${port}/v1/health`, { headers: { authorization: `Bearer ${BOOT}` } });
    expect(await health.json()).toMatchObject({ protocol: 'project-os-sync/2' });
    // Second point sur le même dossier : refusé.
    const second = startPoint({ POS_SYNC_DATA: data });
    second.port.catch(() => undefined);
    expect(await second.exit).toBe(2);
    const refused = admin('sauvegarder', data, join(root, 'p.zip'));
    expect(refused.status).toBe(1);
    expect(refused.stderr).toMatch(/en marche/);

    // Arrêt par le système (recette Windows RW-O-1). POSIX : SIGTERM, arrêt propre du point (K), code 0, verrou retiré.
    // Windows : pas de signaux POSIX, `kill` termine le processus (TerminateProcess) sans code de sortie ni crochet de
    // sortie ; le fichier du verrou reste (exigé ci-dessous, à vérifier sous Windows), mais il n'est plus tenu
    // (processus disparu). Sur les deux systèmes : processus terminé, verrou non tenu, redémarrage à la même adresse.
    p.child.kill('SIGTERM');
    const code = await p.exit;
    const lockFile = join(data, 'point-admin.lock');
    if (process.platform === 'win32') {
      // Aucun crochet de sortie : le fichier du verrou reste (MC55-O-6), non tenu.
      expect([code, p.child.signalCode, existsSync(lockFile)]).toEqual([null, 'SIGTERM', true]);
    } else {
      expect(code).toBe(0);
      expect(existsSync(lockFile)).toBe(false);
    }
    expect(heldPointLock(data)).toBeNull();
    const restartAtSamePort = async () => {
      const r = startPoint({ POS_SYNC_DATA: data, POS_SYNC_PORT: String(port) });
      expect(await r.port).toBe(port);
      const health2 = await fetch(`http://127.0.0.1:${port}/v1/health`, { headers: { authorization: `Bearer ${BOOT}` } });
      expect(await health2.json()).toMatchObject({ protocol: 'project-os-sync/2' });
      return r;
    };
    let restarted = await restartAtSamePort();
    if (process.platform !== 'win32') {
      // Arrêt brutal sous POSIX (SIGKILL, MC55-O-1) : même cas que l'arrêt forcé sous Windows, verrou laissé sur le
      // disque mais non tenu (processus disparu), redémarrage à la même adresse.
      restarted.child.kill('SIGKILL');
      expect([await restarted.exit, restarted.child.signalCode, existsSync(lockFile)]).toEqual([null, 'SIGKILL', true]);
      expect(heldPointLock(data)).toBeNull();
      restarted = await restartAtSamePort();
    }
    await stopByNonce(restarted, data);

    const saved = admin('sauvegarder', data, join(root, 'p.zip'));
    expect(saved.status, saved.stderr).toBe(0);
    expect(saved.stdout).toMatch(/SHA-256 [0-9a-f]{64}/);
    const restored = admin('restaurer', join(root, 'p.zip'), join(root, 'restaure'));
    expect(restored.status, restored.stderr).toBe(0);
    // Le dossier restauré redémarre sans archive (espace du point repris tel quel).
    const again = startPoint({ POS_SYNC_DATA: join(root, 'restaure') });
    expect(await again.port).toBeGreaterThan(0);
    await stopByNonce(again, join(root, 'restaure'));
  }, 120_000);

  it('battement : point en marche au-delà de STALE_MS toujours verrouillé ; arrêt par demande portant le nonce, pas un autre (MC11-O-3)', async () => {
    // Dossier et archive propres à cet essai : indépendant des essais précédents (recette Windows RW-O-2).
    const data = join(root, 'point-battement');
    const p = startPoint({ POS_SYNC_DATA: data, POS_SYNC_ARCHIVE: await initialArchive('battement') });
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
    const printed = /Empreinte SHA-256 : ([0-9a-f]{64})/.exec(r.stdout)![1];
    // Sortie entière, ligne à ligne (MC36-O-2, MC38-O-2), et sortie d'erreur vide (MC39-O-1) : une ligne ajoutée, un
    // préfixe ou un texte qui dirait le contraire de l'épinglage font échouer le test.
    expect(r.stderr).toBe('');
    expect(r.stdout.split('\n')).toEqual([
      `Certificat : ${out}/point.crt (valable 825 jours)`,
      `Clé        : ${out}/point.key (à protéger)`,
      `Empreinte SHA-256 : ${printed}`,
      "Empreinte à épingler sur chaque poste (champ « Empreinte du certificat du point » de la section « Point de synchronisation » ou, pour un poste qui rejoint, de l'assistant « Rejoindre une équipe ») : voir docs/exploitation/POINT_SYNCHRONISATION.md, §6.",
      '',
    ]);
    expect(admin('empreinte', join(out, 'point.crt')).stdout.trim()).toBe(printed);
    const text = execFileSync('openssl', ['x509', '-in', join(out, 'point.crt'), '-noout', '-text'], { encoding: 'utf8' });
    expect(text).toContain('DNS:point.exemple');
  });

  it('build-point.mjs : règle fermée, essais dans un dépôt factice uniquement (MC10-O-8 à MC17-O-5)', () => {
    // Aucun essai n'est lancé avec le dépôt réel comme dossier courant (MC17-O-1, MC17-O-3) : le dépôt factice a ses
    // propres fichiers à garder et sa **copie** de `src` (MC18-O-1 : aucun lien vers le dépôt réel) ; seul
    // `node_modules` y est un lien, jamais une cible admise.
    const work = realpathSync.native(mkdtempSync(join(tmpdir(), 'pos-point-cibles-')));
    // Dépôts factices et cibles temporaires dans deux sous-dossiers distincts (un dossier qui contient un dépôt est refusé).
    const c = join(work, 'c');
    mkdirSync(c);
    const fakeRepo = (name: string) => {
      const fake = join(work, 'depots', name);
      mkdirSync(join(fake, 'scripts'), { recursive: true });
      mkdirSync(join(fake, '.git'));
      writeFileSync(join(fake, '.git', 'garder'), 'x');
      writeFileSync(join(fake, 'garder.txt'), 'x');
      writeFileSync(join(fake, 'package.json'), readFileSync('package.json'));
      for (const script of ['build-point.mjs', 'one-manifest-pins.mjs', 'licences-lib.mjs']) {
        writeFileSync(join(fake, 'scripts', script), readFileSync(join('scripts', script)));
      }
      symlinkSync(join(process.cwd(), 'node_modules'), join(fake, 'node_modules'));
      cpSync(join(process.cwd(), 'src'), join(fake, 'src'), { recursive: true });
      return fake;
    };
    const intact = (fake: string) => {
      expect(existsSync(join(fake, 'garder.txt')), fake).toBe(true);
      expect(existsSync(join(fake, '.git', 'garder')), fake).toBe(true);
      expect(existsSync(join(fake, 'scripts', 'build-point.mjs')), fake).toBe(true);
      expect(existsSync(join(fake, 'src', 'backend', 'point-admin', 'launcher.ts')), fake).toBe(true);
    };
    // Traces dans le dépôt réel : inventaire du premier niveau (dont `dist/`), de `src/` et de `scripts/` en entier, et
    // contenu de `package.json`, avant et après, vérifié même si une assertion échoue (MC18-O-1, MC19-O-4, MC20-O-2).
    // Seul `test-results/` est exclu (sorties de Playwright, hors de vitest) ; aucun test vitest ne construit dans le
    // `dist/` du dépôt réel (l'e2e, qui y construit, tourne après vitest).
    const inventory = () =>
      [
        readdirSync('.').filter((n) => n !== 'test-results').sort().join('|'),
        ...['src', 'scripts'].map((d) => (readdirSync(d, { recursive: true }) as string[]).sort().join('|')),
        readFileSync('package.json', 'utf8'),
      ].join('\n');
    const before = inventory();
    const run = (cwd: string, target: string, env: NodeJS.ProcessEnv = process.env) =>
      spawnSync(process.execPath, [join(cwd, 'scripts', 'build-point.mjs'), target], { encoding: 'utf8', cwd, env });
    const refused = (r: { status: number | null; stderr: string }, why: RegExp) => expect([r.status, r.stderr]).toEqual([64, expect.stringMatching(why)]);
    try {
      const repo = fakeRepo('depot');
      // Dans le dépôt : seulement `dist/<nom>` ; jamais `dist`, une autre casse, plusieurs segments, `..`, un antislash, un
      // nom trop long ni un nom que Windows normalise ou réserve (MC16-O-1, O-3, O-4, O-6, MC17-O-4).
      for (const t of ['dist', 'dist/', '.', 'src', 'src/essai', 'DIST/x', 'Dist/x', 'dist/a/b', 'dist/..', 'dist/.', 'dist/a\\b', 'autre-dossier']) {
        expect(run(repo, t).status, t).toBe(64);
        intact(repo);
      }
      for (const n of ['x.', '...', 'NUL', 'nul.txt', 'COM1', 'LPT9.log', 'COM0', 'lpt0', 'a b', 'é', 'a$b']) refused(run(repo, `dist/${n}`), /nom de dossier non admis/);
      refused(run(repo, `dist/${'x'.repeat(300)}`), /255 octets au plus/);
      intact(repo);
      // Hors du dépôt : dossier temporaire existant, cible absente.
      mkdirSync(join(c, 'plein'));
      writeFileSync(join(c, 'plein', 'garder.txt'), 'x');
      refused(run(repo, join(c, 'plein')), /doit être absente/);
      expect(existsSync(join(c, 'plein', 'garder.txt'))).toBe(true);
      refused(run(repo, tmpdir()), /aucune cible dans le dépôt ni qui le contient|seul le dossier temporaire/);
      refused(run(repo, join(c, 'absent', 'x')), /parent doit exister/);
      // Gardes observables séparément (MC19-O-2) : cible relative hors du dépôt factice ; noms réservés ou non admis
      // hors du dépôt.
      mkdirSync(join(work, 'depots', 'autre'));
      refused(run(repo, '../autre/x'), /attendu : dist\/<nom>/);
      expect(existsSync(join(work, 'depots', 'autre', 'x'))).toBe(false);
      for (const n of ['NUL', 'x.', 'a b']) refused(run(repo, join(c, n)), /nom de dossier non admis/);
      writeFileSync(join(c, 'fichier'), 'x');
      refused(run(repo, join(c, 'fichier', 'x')), /parent doit/);
      refused(run(repo, join(c, 'fichier')), /doit être absente/);
      // Liens hors du dépôt vers le dépôt : refusés (cible dans le dépôt).
      symlinkSync(repo, join(c, 'lien-depot'));
      for (const t of [join(c, 'lien-depot', 'dist'), join(c, 'lien-depot', 'autre-x')]) {
        expect(run(repo, t).status, t).toBe(64);
      }
      // Segment « .. » ou « . » dans le chemin écrit (après un lien ou non) : refusé sur tous les systèmes, même message,
      // rien écrit (recette Windows RW-O-3 : Windows résout « .. » avant les liens, Linux après).
      for (const t of [`${join(c, 'lien-depot')}/../neuf-lien`, `${join(c, 'lien-depot')}\\..\\neuf-lien`, `${c}/./neuf-point`, `${c}/x/../neuf-point`]) {
        refused(run(repo, t), /sans segment « \. » ni « \.\. »/);
      }
      for (const n of ['neuf-lien', 'neuf-point']) expect(existsSync(join(c, n)), n).toBe(false);
      expect(existsSync(join(repo, 'neuf-lien'))).toBe(false);
      expect(existsSync(join(work, 'depots', 'neuf-lien'))).toBe(false);
      intact(repo);
      // Règles de fermeture (MC17-O-2) : cible hors du dossier temporaire ; dossier temporaire qui contient le dépôt.
      mkdirSync(join(c, 't'));
      mkdirSync(join(c, 'autre'));
      refused(run(repo, join(c, 'autre', 'neuf'), { ...process.env, TMPDIR: join(c, 't'), TMP: join(c, 't'), TEMP: join(c, 't') }), /seul le dossier temporaire/);
      refused(run(repo, join(work, 'depots', 'neuf-parent'), { ...process.env, TMPDIR: work, TMP: work, TEMP: work }), /qui le contient/);
      expect(existsSync(join(c, 'autre', 'neuf'))).toBe(false);
      // Dépôt sous le dossier temporaire (cas de la coordination) : mêmes refus.
      const tmpEnv = { ...process.env, TMPDIR: work, TMP: work, TEMP: work };
      for (const t of ['dist', 'src/essai', 'autre-dossier', join(repo, 'autre-x')]) expect(run(repo, t, tmpEnv).status, `sous TMPDIR : ${t}`).toBe(64);
      intact(repo);
      // Cibles acceptées : `dist/<nom>` du dépôt factice, et un dossier temporaire absent ; chemin réel affiché (MC16-O-4,
      // MC17-O-5 : `realpathSync.native`, comme le script).
      const files = ['package.json', 'point-admin.js', 'point-admin.js.map', 'point.js', 'point.js.map'];
      const inDist = run(repo, 'dist/x');
      expect(inDist.status, inDist.stderr).toBe(0);
      expect(inDist.stdout.trim()).toBe(`Point construit : ${join(realpathSync.native(repo), 'dist', 'x')}`);
      expect(readdirSync(join(repo, 'dist', 'x')).sort()).toEqual(files);
      const outside = run(repo, join(c, 'neuf'));
      expect(outside.status, outside.stderr).toBe(0);
      expect(outside.stdout.trim()).toBe(`Point construit : ${join(realpathSync.native(c), 'neuf')}`);
      expect(readdirSync(join(c, 'neuf')).sort()).toEqual(files);
      intact(repo);

      // `dist` lien vers la racine, vers src/ ou vers le dossier parent : refusé, rien vidé (MC16-O-2) ; cible
      // `dist/<nom>` qui est un lien : refusée.
      for (const [label, linkTo] of [['racine', '.'], ['src', 'src'], ['parent', '..']] as const) {
        const fake = fakeRepo(`faux-depot-${label}`);
        symlinkSync(join(fake, linkTo), join(fake, 'dist'));
        for (const t of ['dist/src', 'dist/point', 'dist/x']) refused(run(fake, t), /jamais un lien/);
        intact(fake);
        rmSync(join(fake, 'dist'));
        mkdirSync(join(fake, 'dist'));
        mkdirSync(join(fake, 'cible-du-lien'));
        writeFileSync(join(fake, 'cible-du-lien', 'garder.txt'), 'x');
        symlinkSync(join(fake, 'cible-du-lien'), join(fake, 'dist', 'lien'));
        refused(run(fake, 'dist/lien'), /jamais un lien/);
        expect(existsSync(join(fake, 'cible-du-lien', 'garder.txt')), label).toBe(true);
        intact(fake);
      }

      // Dépôt du script, pas le dossier courant (MC18-O-3) : lancé depuis un autre dossier, refusé sans rien créer.
      const elsewhere = join(c, 'ailleurs');
      mkdirSync(elsewhere);
      writeFileSync(join(elsewhere, 'package.json'), '{}');
      for (const t of ['dist/neuf-d', join(c, 'neuf-e')]) {
        const r = spawnSync(process.execPath, [join(repo, 'scripts', 'build-point.mjs'), t], { encoding: 'utf8', cwd: elsewhere });
        expect([r.status, r.stderr]).toEqual([64, expect.stringMatching(/racine de son dépôt/)]);
      }
      expect(existsSync(join(repo, 'dist', 'neuf-d'))).toBe(false);
      expect(existsSync(join(elsewhere, 'dist'))).toBe(false);
      expect(existsSync(join(c, 'neuf-e'))).toBe(false);
      // Construction échouée : la cible créée est retirée (MC18-O-3).
      const broken = fakeRepo('casse');
      rmSync(join(broken, 'src', 'backend', 'point-admin', 'launcher.ts'));
      // Voisins dans dist/ (construits par scripts/build.mjs dans un vrai dépôt) : jamais retirés (MC20-O-1).
      mkdirSync(join(broken, 'dist', 'voisin'), { recursive: true });
      writeFileSync(join(broken, 'dist', 'garder.txt'), 'x');
      writeFileSync(join(broken, 'dist', 'voisin', 'garder.txt'), 'x');
      const failed = run(broken, 'dist/x');
      expect([failed.status, failed.stderr]).toEqual([1, expect.stringMatching(/Construction du point échouée/)]);
      expect(existsSync(join(broken, 'dist', 'x'))).toBe(false);
      expect(existsSync(join(broken, 'dist', 'garder.txt'))).toBe(true);
      expect(existsSync(join(broken, 'dist', 'voisin', 'garder.txt'))).toBe(true);
      // dist/ absent au départ : créé, puis laissé (vide) après l'échec (MC19-O-3).
      const broken2 = fakeRepo('casse-sans-dist');
      rmSync(join(broken2, 'src', 'backend', 'point-admin', 'launcher.ts'));
      expect(run(broken2, 'dist/x').status).toBe(1);
      expect(readdirSync(join(broken2, 'dist'))).toEqual([]);
    } finally {
      rmSync(work, { recursive: true, force: true });
      expect(inventory(), 'traces dans le dépôt réel').toBe(before);
    }
    // Plusieurs constructions esbuild réelles dans un dépôt factice : 8 s sous Linux, > 20 s sous Windows 10 (recette
    // de nuit du 2026-10-13) — délai propre, comme les autres essais de ce fichier.
  }, 120_000);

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
