/**
 * Audit du 18/12/2026, chantier S3 — options de mise au point refusées dans la version installée.
 *
 * Essai sur un vrai moteur Electron, sans electron-builder : le binaire est copié sous le nom `project-os` (Electron le
 * compte alors comme installé, `app.isPackaged` vrai) avec le processus principal construit depuis `src/main/main.ts`.
 *   - « paquet remis » : fusible EnableNodeCliInspectArguments coupé, comme dans `electron-builder.yml` ;
 *   - « paquet de recette » : fusible gardé, comme avec `POS_DIST_RECETTE=1` (Playwright sur l'application installée).
 * Avant la correction, le paquet remis lancé avec `--remote-debugging-port=0` ouvrait le port de pilotage
 * (« DevTools listening ») : un autre programme du poste pouvait piloter l'écran et le pont.
 *
 * Linux seulement (dans les Vérifications automatiques, sous xvfb) : sous Windows le refus montre une boîte de message
 * qui attend la personne ; ce cas relève de la recette Windows, qui joue le paquet de recette par Playwright.
 */
import { spawn, spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { build } from 'esbuild';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

const require = createRequire(import.meta.url);
const root = resolve(__dirname, '..', '..');
const electronBin = (() => {
  try {
    const p = require('electron') as unknown as string;
    return existsSync(p) ? p : null;
  } catch {
    return null;
  }
})();
const display = !!process.env.DISPLAY || spawnSync('which', ['xvfb-run']).status === 0;
const runnable = process.platform === 'linux' && electronBin !== null && display;
// Vérifications automatiques (Linux, CI=true) : Electron et xvfb sont préparés, l'essai ne doit jamais s'y ignorer en silence.
if (!runnable && process.platform === 'linux' && process.env.CI) throw new Error('[s3] essai exigé en CI Linux : binaire Electron et écran (DISPLAY ou xvfb-run) introuvables.');
if (!runnable) console.warn('[s3] essai ignoré : Linux, binaire Electron et écran (DISPLAY ou xvfb-run) exigés.');

let work = '';
const pkg = { remis: '', recette: '' };

/** Paquet « installé » : dossier d'Electron en liens durs, exécutable copié sous le nom `project-os`, application dans `resources/app`. */
function makePackage(name: string, mainJs: string): string {
  const dir = join(work, name);
  // Liens durs (rapide) ; copie ordinaire si le dossier temporaire est sur un autre disque que node_modules.
  let r = spawnSync('cp', ['-al', dirname(electronBin!), dir]);
  if (r.status !== 0) {
    rmSync(dir, { recursive: true, force: true });
    r = spawnSync('cp', ['-a', dirname(electronBin!), dir]);
  }
  if (r.status !== 0) throw new Error(`copie d'Electron impossible : ${String(r.stderr)}`);
  copyFileSync(electronBin!, join(dir, 'project-os')); // vraie copie : le fusible peut y être retourné sans toucher l'original
  const app = join(dir, 'resources', 'app');
  mkdirSync(join(app, 'dist', 'main'), { recursive: true });
  copyFileSync(mainJs, join(app, 'dist', 'main', 'main.js'));
  writeFileSync(join(app, 'package.json'), JSON.stringify({ name: 'project-os-desktop', productName: 'Project OS', version: '0.0.0', main: 'dist/main/main.js' }));
  return dir;
}

/** Lance le paquet et rend sa sortie ; arrêt dès que `until` apparaît ou au bout de `ms`. */
function launch(dir: string, args: string[], until: RegExp, ms = 15_000): Promise<{ code: number | null; out: string }> {
  const home = mkdtempSync(join(work, 'home-'));
  const exe = join(dir, 'project-os');
  const [cmd, argv] = process.env.DISPLAY ? [exe, ['--no-sandbox', ...args]] : ['xvfb-run', ['-a', exe, '--no-sandbox', ...args]];
  return new Promise((done) => {
    const child = spawn(cmd, argv, { env: { PATH: process.env.PATH ?? '', HOME: home, DISPLAY: process.env.DISPLAY ?? '', XAUTHORITY: process.env.XAUTHORITY ?? '' }, detached: true });
    let out = '';
    const stop = () => {
      try {
        process.kill(-child.pid!, 'SIGKILL');
      } catch {
        /* déjà arrêté */
      }
    };
    const timer = setTimeout(stop, ms);
    const read = (b: Buffer) => {
      out += b.toString('utf8');
      if (until.test(out)) stop();
    };
    child.stdout.on('data', read);
    child.stderr.on('data', read);
    child.on('exit', (code) => {
      clearTimeout(timer);
      done({ code, out });
    });
  });
}

const REFUSED = /\[securite\] lancement refusé, option de mise au point/;
const DEVTOOLS = /DevTools listening on ws:/;
/** Ligne écrite juste après le contrôle quand le lancement est admis (`--no-sandbox` est toujours passé ici). */
const ADMITTED = /\[securite\] options de lancement affaiblissantes détectées/;

describe.runIf(runnable)('version installée : options de mise au point (chantier S3)', () => {
  beforeAll(async () => {
    work = mkdtempSync(join(tmpdir(), 'pos-s3-'));
    const mainJs = join(work, 'main.js');
    const { oneManifestPins } = (await import(join(root, 'scripts', 'one-manifest-pins.mjs'))) as { oneManifestPins: () => Promise<unknown> };
    await build({
      entryPoints: [join(root, 'src', 'main', 'main.ts')],
      outfile: mainJs,
      bundle: true,
      platform: 'node',
      format: 'cjs',
      target: 'node22',
      external: ['electron'],
      logLevel: 'error',
      define: { __PROJECT_OS_ONE_MANIFEST_PINS__: JSON.stringify(await oneManifestPins()), 'process.env.POS_APP_VERSION': '"0.0.0"' },
    });
    pkg.remis = makePackage('remis', mainJs);
    pkg.recette = makePackage('recette', mainJs);
    const { flipFuses, FuseVersion, FuseV1Options } = (await import('@electron/fuses')) as typeof import('@electron/fuses');
    await flipFuses(join(pkg.remis, 'project-os'), { version: FuseVersion.V1, [FuseV1Options.EnableNodeCliInspectArguments]: false });
  }, 120_000);
  afterAll(() => {
    if (work) rmSync(work, { recursive: true, force: true });
  });

  it.each([
    [['--remote-debugging-port=0'], '--remote-debugging-port'],
    [['--inspect=0', '--remote-debugging-port=0'], '--remote-debugging-port, --inspect'],
    [['--remote-debugging-pipe'], '--remote-debugging-pipe'],
    [['--inspect-brk=0'], '--inspect-brk'],
  ])('paquet remis lancé avec %j : refus, sortie 1, aucun port ouvert', async (args, named) => {
    const r = await launch(pkg.remis, args, /(?!)/);
    expect(r.out).toMatch(REFUSED);
    expect(r.out).toContain(`option de mise au point : ${named}.`);
    expect(r.out).not.toMatch(DEVTOOLS);
    expect(r.code).toBe(1);
  }, 30_000);

  it('paquet remis lancé normalement : admis', async () => {
    const r = await launch(pkg.remis, [], ADMITTED);
    expect(r.out).toMatch(ADMITTED);
    expect(r.out).not.toMatch(REFUSED);
  }, 30_000);

  it('paquet de recette lancé comme par Playwright : admis, port ouvert', async () => {
    const r = await launch(pkg.recette, ['--inspect=0', '--remote-debugging-port=0'], DEVTOOLS);
    expect(r.out).not.toMatch(REFUSED);
    expect(r.out).toMatch(DEVTOOLS);
  }, 30_000);

  it('paquet de recette sans débogueur de Node : refusé aussi', async () => {
    const r = await launch(pkg.recette, ['--remote-debugging-port=0'], /(?!)/);
    expect(r.out).toMatch(REFUSED);
    expect(r.code).toBe(1);
  }, 30_000);
});
