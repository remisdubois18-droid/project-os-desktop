/**
 * Chantier A — durcissement : interruptions et concurrence (UC-03).
 *
 * Risques couverts, avec un arrêt BRUTAL réel (SIGKILL d'un processus enfant exécutant le vrai backend) :
 * - archive partielle : sauvegarde interrompue → aucun fichier de sauvegarde partiel à destination ;
 * - échec pendant la restauration : aucun espace (même incomplet) à la cible, reprise possible ;
 * - récupération après relance : sauvegarde automatique interrompue pendant l'ouverture → espace
 *   intact et non migré, rouvert normalement ensuite ;
 * - préservation de l'espace ouvert : écritures pendant une sauvegarde longue, fermeture en cours
 *   de sauvegarde, annulation d'une restauration.
 */
import { buildSync } from 'esbuild';
import { randomBytes } from 'node:crypto';
import { spawn } from 'node:child_process';
import { type Dirent, existsSync, mkdirSync, mkdtempSync, openSync, readdirSync, rmSync, statSync, closeSync, writeSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { BackendApp } from '../../src/backend/app/backend-app';
import { BACKEND_MODULES } from '../../src/backend/modules/registry';
import type { BackendModule } from '../../src/backend/modules/types';

/** Mot de passe des archives `.posbackup` de l'essai (chiffrement obligatoire, SEC-01). */
const PW = 'mot-de-passe-de-test';

const roots: string[] = [];
const apps: BackendApp[] = [];
afterEach(() => {
  for (const a of apps.splice(0)) a.dispose();
  for (const r of roots.splice(0)) rmSync(r, { recursive: true, force: true });
});

function root(): string {
  const r = mkdtempSync(join(tmpdir(), 'pos-interruption-'));
  roots.push(r);
  mkdirSync(join(r, 'sorties'), { recursive: true });
  return r;
}

const demo: BackendModule = {
  id: 'demo',
  migrations: [{ id: 'demo.0001_table', description: 'table de démonstration', up: (db) => db.exec('CREATE TABLE demo_x (id TEXT)') }],
};

function makeApp(r: string, installation: string, modules: BackendModule[] = BACKEND_MODULES): BackendApp {
  const app = new BackendApp({ rememberWithoutProtection: true,
    settingsDir: join(r, `reglages-${installation}`),
    appName: 'Project OS',
    appVersion: '0.0.0-test',
    platform: process.platform,
    desktop: false,
    defaultWorkspacesDir: join(r, 'espaces'),
    defaultUserName: 'Testeur',
    modules,
  });
  apps.push(app);
  return app;
}

/** Fichier de `mb` Mio compressible à ~50 % : la compression prend du temps (fenêtre d'interruption fiable). */
function bigFile(path: string, mb: number): void {
  mkdirSync(join(path, '..'), { recursive: true });
  // Quartets aléatoires : ~50 % de compression, donc un vrai travail de compression à chaque bloc.
  const block = Buffer.from(randomBytes(1024 * 1024).map((b) => 0x40 + (b & 0x0f)));
  const fd = openSync(path, 'w');
  for (let i = 0; i < mb; i++) {
    block[0] = i & 0xff;
    writeSync(fd, block);
  }
  closeSync(fd);
}

async function populated(r: string, mb = 48) {
  const dir = join(r, 'espaces', 'source');
  const app = makeApp(r, 'poste1');
  await app.call('workspace.create', { password: 'essai-chiffrement', rememberOnStation: true, directory: dir, name: 'Espace' });
  const p = await app.call('projects.create', { name: 'Projet', methodKey: 'builtin.simple' });
  await app.call('items.create', { projectId: p.id, typeKey: 'action', title: 'Avant interruption' });
  bigFile(join(dir, 'files', 'demo', 'gros.bin'), mb);
  return { app, dir, projectId: p.id };
}

/* ------------------------------------------------------------------ Processus enfant (vrai backend) */

// Le module natif de SQLite chiffrant (D-315) est désigné par son chemin : le script regroupé ne le trouve pas seul.
const CHILD_SOURCE = `
import { configureSqliteBinding } from './src/backend/db/sqlite';
import { BackendApp } from './src/backend/app/backend-app';
configureSqliteBinding(${JSON.stringify(resolve(`node_modules/better-sqlite3-multiple-ciphers/prebuilds/${process.platform}-${process.arch}.node`))});
import { BACKEND_MODULES } from './src/backend/modules/registry';
const [mode, settingsDir, a, b, pw] = process.argv.slice(2);
const demo = { id: 'demo', migrations: [{ id: 'demo.0001_table', description: 'x', up: (db: any) => db.exec('CREATE TABLE demo_x (id TEXT)') }] };
const app = new BackendApp({ rememberWithoutProtection: true, settingsDir, appName: 'Project OS', appVersion: '0.0.0-test', platform: process.platform, desktop: false,
  defaultWorkspacesDir: settingsDir, defaultUserName: 'Enfant', modules: mode === 'open-migrate' ? [...BACKEND_MODULES, demo] : BACKEND_MODULES });
async function main() {
  if (mode === 'create') { await app.call('workspace.open', { password: 'essai-chiffrement', rememberOnStation: true, directory: a }); await app.call('backup.create', { destination: b, password: pw }); }
  if (mode === 'restore') await app.call('backup.restore', { path: a, directory: b, password: pw });
  if (mode === 'open-migrate') await app.call('workspace.open', { password: 'essai-chiffrement', rememberOnStation: true, directory: a });
  process.stdout.write('TERMINE');
}
main().catch((e) => { process.stdout.write('ERREUR ' + e.message); process.exit(3); });
`;
let childScript: string;
let childDir: string;

beforeAll(() => {
  childDir = mkdtempSync(join(tmpdir(), 'pos-enfant-'));
  childScript = join(childDir, 'enfant.cjs');
  buildSync({
    stdin: { contents: CHILD_SOURCE, resolveDir: resolve('.'), loader: 'ts' },
    bundle: true,
    platform: 'node',
    format: 'cjs',
    outfile: childScript,
    logLevel: 'error',
  });
});
afterAll(() => rmSync(childDir, { recursive: true, force: true }));

/** Taille cumulée des fichiers d'un dossier (récursif). */
function bytesUnder(dir: string): number {
  // Le processus observé écrit et supprime des fichiers pendant la mesure (journal SQLite, dossier temporaire) :
  // un élément disparu entre la liste et la lecture ne compte pas, au lieu de lever une erreur hors du test.
  let entries: Dirent[] | undefined;
  try {
    entries = existsSync(dir) ? readdirSync(dir, { withFileTypes: true }) : undefined;
  } catch {
    return 0;
  }
  let n = 0;
  for (const e of entries ?? []) {
    const p = join(dir, e.name);
    try {
      n += e.isDirectory() ? bytesUnder(p) : statSync(p).size;
    } catch {
      /* supprimé entre-temps */
    }
  }
  return n;
}

/**
 * FDP-15 (audit du 21/12/2026) : un processus tué puis relancé sur le même poste utilise le même dossier de réglages (celui de
 * l'application) ; c'est lui qui identifie le poste dans le verrou. Les essais qui tuent une ouverture passent donc le dossier
 * de réglages de la relance (`reglages-poste1`) : la reprise du verrou orphelin reste automatique (D-379).
 *
 * Lance le vrai backend dans un processus enfant et le tue brutalement (SIGKILL, comme une coupure
 * de courant ou un arrêt forcé) dès que `killWhen()` est vrai. Échoue si l'opération se termine avant.
 */
function runAndKill(args: string[], killWhen: () => boolean): Promise<void> {
  return new Promise((done, fail) => {
    const child = spawn(process.execPath, [childScript, ...args], { stdio: ['ignore', 'pipe', 'pipe'] });
    let out = '';
    child.stdout.on('data', (d) => (out += String(d)));
    child.stderr.on('data', (d) => (out += String(d)));
    let killed = false;
    let polls = 0;
    const timer = setInterval(() => {
      polls++;
      if (!killed && killWhen()) {
        killed = true;
        child.kill('SIGKILL');
      }
    }, 2);
    child.on('exit', () => {
      clearInterval(timer);
      if (killed) done();
      else fail(new Error(`le processus s’est terminé avant l’interruption (${polls} contrôles) : ${out}`));
    });
  });
}

const tempDirs = (parent: string, prefix: string) => (existsSync(parent) ? readdirSync(parent).filter((n) => n.startsWith(prefix)) : []);

/* ------------------------------------------------------------------ Tests */

describe('arrêt brutal pendant une opération (processus tué)', () => {
  it('sauvegarde interrompue : aucune archive partielle ; la sauvegarde suivante nettoie et réussit', async () => {
    const r = root();
    const { app, dir } = await populated(r);
    app.dispose();
    const sorties = join(r, 'sorties');
    const dest = join(sorties, 'espace.posbackup');

    await runAndKill(['create', join(r, 'reglages-poste1'), dir, dest, PW], () => tempDirs(sorties, '.posbackup-en-cours-').some((t) => bytesUnder(join(sorties, t)) > 4 * 1024 * 1024));
    // Jamais de fichier de sauvegarde à la destination tant qu'il n'est pas complet et relu.
    expect(existsSync(dest)).toBe(false);
    expect(tempDirs(sorties, '.posbackup-en-cours-')).toHaveLength(1);

    // Relance : l'espace (verrou orphelin repris) et la sauvegarde fonctionnent ; les restes sont supprimés.
    const again = makeApp(r, 'poste1');
    await again.call('workspace.open', { password: 'essai-chiffrement', rememberOnStation: true, directory: dir });
    const info = await again.call('backup.create', { destination: dest, password: PW });
    expect(info.summary.files).toBe(1);
    expect(readdirSync(sorties)).toEqual(['espace.posbackup']);
    await expect(again.call('backup.inspect', { path: dest, password: PW })).resolves.toMatchObject({ valid: true });
  });

  it('restauration interrompue : pas d’espace à la cible, dossier temporaire non ouvrable ; nouvelle restauration propre', async () => {
    const r = root();
    const { app, projectId } = await populated(r);
    const archive = join(r, 'sorties', 'espace.posbackup');
    await app.call('backup.create', { destination: archive, password: PW });
    app.dispose();
    const parent = join(r, 'restaurations');
    const target = join(parent, 'Espace de travail restauré');

    await runAndKill(['restore', join(r, 'reglages-enfant'), archive, target, PW], () =>
      tempDirs(parent, '.Espace restauré.restauration-').some((t) => bytesUnder(join(parent, t)) > 8 * 1024 * 1024),
    );
    expect(existsSync(target)).toBe(false);
    const leftovers = tempDirs(parent, '.Espace restauré.restauration-');
    expect(leftovers).toHaveLength(1);
    // Le manifeste de l'espace n'est écrit qu'en dernier : le reste interrompu n'est jamais pris pour un espace.
    const other = makeApp(r, 'poste2');
    await expect(other.call('workspace.open', { password: 'essai-chiffrement', rememberOnStation: true, directory: join(parent, leftovers[0]!) })).rejects.toMatchObject({ code: 'WORKSPACE_INVALID' });

    const restored = await other.call('backup.restore', { path: archive, directory: target, password: PW });
    expect(restored.directory).toBe(target);
    expect(readdirSync(parent)).toEqual(['Espace de travail restauré']);
    await other.call('workspace.open', { password: 'essai-chiffrement', rememberOnStation: true, directory: target });
    expect((await other.call('items.list', { projectId })).map((i) => i.title)).toEqual(['Avant interruption']);
  });

  it('sauvegarde automatique interrompue pendant l’ouverture : espace intact et non migré, relance normale', async () => {
    const r = root();
    const { app, dir, projectId } = await populated(r);
    const eventsBefore = await app.call('history.list', { limit: 1000 });
    app.dispose();
    const auto = join(dir, 'files', 'backup', 'auto');

    await runAndKill(['open-migrate', join(r, 'reglages-poste1'), dir], () => tempDirs(auto, '.posbackup-en-cours-').some((t) => bytesUnder(join(auto, t)) > 4 * 1024 * 1024));
    // L'ouverture n'est pas allée jusqu'à la migration.
    const check = makeApp(r, 'poste1');
    const info = await check.call('workspace.open', { password: 'essai-chiffrement', rememberOnStation: true, directory: dir });
    expect(info.modules).not.toContain('demo');
    expect(await check.call('history.list', { limit: 1000 })).toEqual(eventsBefore);
    // Les restes de la sauvegarde interrompue sont supprimés à l'ouverture.
    expect(tempDirs(auto, '.posbackup-')).toEqual([]);
    check.dispose();

    // Relance avec la nouvelle version : sauvegarde automatique complète puis migration.
    const v2 = makeApp(r, 'poste1', [...BACKEND_MODULES, demo]);
    const migrated = await v2.call('workspace.open', { password: 'essai-chiffrement', rememberOnStation: true, directory: dir });
    expect(migrated.modules).toContain('demo');
    const autos = await v2.call('backup.listAutomatic');
    expect(autos).toHaveLength(1);
    expect(autos[0]).toMatchObject({ valid: true, pendingMigrations: ['demo.0001_table'] });
    expect(readdirSync(auto)).toEqual([autos[0]!.fileName]);
    expect((await v2.call('items.list', { projectId })).map((i) => i.title)).toEqual(['Avant interruption']);
  });
});

describe('espace ouvert préservé pendant les opérations longues', () => {
  it('l’espace reste utilisable pendant une sauvegarde ; la sauvegarde reflète l’instant de son début', async () => {
    const r = root();
    const { app, projectId } = await populated(r);
    const dest = join(r, 'sorties', 'pendant.posbackup');
    const running = app.call('backup.create', { destination: dest, password: PW });
    // Écritures et lectures servies pendant la sauvegarde (l'interface n'est pas figée).
    let servedWhileRunning = 0;
    for (let i = 0; i < 3; i++) {
      await app.call('items.create', { projectId, typeKey: 'action', title: `Pendant ${i}` });
      if (await app.call('backup.progress')) servedWhileRunning++;
    }
    expect(servedWhileRunning).toBeGreaterThan(0);
    await expect(app.call('backup.create', { destination: join(r, 'sorties', 'seconde.posbackup'), password: PW })).rejects.toMatchObject({ code: 'CONFLICT' });
    const info = await running;
    expect(info.summary.items).toBe(1);
    expect(await app.call('backup.progress')).toBeNull();
    expect((await app.call('items.list', { projectId })).length).toBe(4);
    expect(existsSync(join(r, 'sorties', 'seconde.posbackup'))).toBe(false);
  });

  it('fermer l’espace pendant la sauvegarde n’altère ni l’espace ni l’archive', async () => {
    const r = root();
    const { app, dir, projectId } = await populated(r);
    const dest = join(r, 'sorties', 'fermeture.posbackup');
    const running = app.call('backup.create', { destination: dest, password: PW });
    while (!(await app.call('backup.progress'))?.doneBytes) await new Promise((x) => setTimeout(x, 1));
    await app.call('workspace.close');
    const info = await running;
    expect(info.summary.items).toBe(1);
    await expect(app.call('backup.inspect', { path: dest, password: PW })).resolves.toMatchObject({ valid: true });
    await app.call('workspace.open', { password: 'essai-chiffrement', rememberOnStation: true, directory: dir });
    expect((await app.call('items.list', { projectId })).map((i) => i.title)).toEqual(['Avant interruption']);
    // Pas d'inscription de la sauvegarde au journal : l'espace était fermé à la fin de l'opération.
    expect((await app.call('history.list', { limit: 1 }))[0]!.action).not.toBe('backup.created');
  });

  it('annuler une restauration en cours ne laisse rien et n’affecte pas l’espace ouvert', async () => {
    const r = root();
    const { app, projectId } = await populated(r);
    const archive = join(r, 'sorties', 'espace.posbackup');
    await app.call('backup.create', { destination: archive, password: PW });
    const eventsBefore = await app.call('history.list', { limit: 1000 });
    const parent = join(r, 'restaurations');
    const running = app.call('backup.restore', { path: archive, directory: join(parent, 'Copie'), password: PW });
    while (!(await app.call('backup.progress'))?.doneBytes) await new Promise((x) => setTimeout(x, 1));
    expect(await app.call('backup.cancel')).toEqual({ cancelled: true });
    await expect(running).rejects.toMatchObject({ code: 'CANCELLED', details: { cancelled: true } });
    expect(existsSync(parent)).toBe(false);
    expect(await app.call('history.list', { limit: 1000 })).toEqual(eventsBefore);
    await app.call('items.create', { projectId, typeKey: 'action', title: 'Toujours utilisable' });
  });
});
