/**
 * D-341 (audit US-040 / INT-02) — runtime Java livré avec le produit pour les lecteurs Access et `.mpp`.
 *
 * Les essais réels exigent le runtime préparé (`node scripts/prepare-java.mjs`, build/java/<plateforme>-<arch>) et les
 * composants Access et `.mpp` préparés. Absent, chaque essai s'ignore avec son motif ; PROJECT_OS_REQUIRE_JAVA=1 fait de
 * l'absence du runtime un échec. Le Java du poste est masqué (PATH et JAVA_HOME vidés) : la lecture ne peut venir que du
 * runtime livré.
 */
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterEach, describe, expect, it, vi, type TestContext } from 'vitest';

const packaged = vi.hoisted(() => ({ value: false }));
vi.mock('../../src/backend/app/packaged', () => ({ appIsPackaged: () => packaged.value }));

import { bundledJava, bundledJavaDirectory, locateJava } from '../../src/backend/util/java-runtime';
import { accessStatus, readAccess } from '../../src/backend/modules/imports/access';
import { mppStatus, readMpp } from '../../src/backend/modules/imports/mpp';

const target = `${process.platform}-${process.arch}`;
const runtime = resolve('build', 'java', target);
const exe = join(runtime, 'bin', process.platform === 'win32' ? 'java.exe' : 'java');

function requireRuntime(context: TestContext): void {
  if (existsSync(exe)) return;
  if (process.env.PROJECT_OS_REQUIRE_JAVA === '1') throw new Error(`PROJECT_OS_REQUIRE_JAVA=1 : runtime Java exigé mais absent de build/java/${target} (node scripts/prepare-java.mjs).`);
  context.skip(`Runtime Java livré non préparé sur ce poste (build/java/${target} ; node scripts/prepare-java.mjs) : rien n’est prouvé`);
}
function requireComponent(context: TestContext, dir: string): void {
  requireRuntime(context);
  if (!existsSync(join(dir, 'component.json'))) context.skip(`Composant ${dir} non préparé : essai non exécuté, rien n’est prouvé`);
}
/** Aucun Java du poste : seul le runtime livré peut répondre. */
function hideInstalledJava(): void {
  vi.stubEnv('PATH', '');
  vi.stubEnv('JAVA_HOME', '');
  vi.stubEnv('PROJECT_OS_ACCESS_JAVA', '');
}

const saved = (process as NodeJS.Process & { resourcesPath?: string }).resourcesPath;
let scratch: string | undefined;
afterEach(() => {
  vi.unstubAllEnvs();
  packaged.value = false;
  (process as NodeJS.Process & { resourcesPath?: string }).resourcesPath = saved;
  if (scratch) rmSync(scratch, { recursive: true, force: true });
  scratch = undefined;
});

describe('localisation du runtime Java livré', () => {
  it('sources : build/java/<plateforme>-<arch>, choisi avant tout Java du poste', (context) => {
    requireRuntime(context);
    expect(bundledJavaDirectory()).toBe(join(process.cwd(), 'build', 'java', target));
    expect(bundledJava()).toBe(join(process.cwd(), 'build', 'java', target, 'bin', process.platform === 'win32' ? 'java.exe' : 'java'));
    vi.stubEnv('JAVA_HOME', '/usr/lib/jvm/autre');
    expect(locateJava()).toBe(bundledJava());
  });

  it('application installée : resources/java/bin/java ; sans lui, jamais JAVA_HOME (SEC-N12)', () => {
    packaged.value = true;
    scratch = mkdtempSync(join(tmpdir(), 'd341-java-'));
    (process as NodeJS.Process & { resourcesPath?: string }).resourcesPath = scratch;
    const fakeHome = join(scratch, 'poste');
    const name = process.platform === 'win32' ? 'java.exe' : 'java';
    mkdirSync(join(fakeHome, 'bin'), { recursive: true });
    writeFileSync(join(fakeHome, 'bin', name), '', { mode: 0o755 });
    vi.stubEnv('PATH', '');
    vi.stubEnv('JAVA_HOME', fakeHome);
    expect(bundledJava()).toBeNull();
    // SEC-N12 : JAVA_HOME est pilotable par l'environnement du compte ; l'application installée ne le lit plus.
    expect(locateJava()).not.toBe(join(fakeHome, 'bin', name));
    mkdirSync(join(scratch, 'java', 'bin'), { recursive: true });
    writeFileSync(join(scratch, 'java', 'bin', name), '', { mode: 0o755 });
    expect(bundledJava()).toBe(join(scratch, 'java', 'bin', name));
    expect(locateJava()).toBe(join(scratch, 'java', 'bin', name));
  });

  it('runtime réduit : modules attendus, textes de licence gardés, version épinglée', (context) => {
    requireRuntime(context);
    const manifest = JSON.parse(readFileSync(join(runtime, 'component.json'), 'utf8')) as { version: string; license: string; modules: string[] };
    expect(manifest.version).toBe('21.0.13+9');
    expect(manifest.license).toContain('Classpath-exception');
    expect(existsSync(join(runtime, 'legal', 'java.base', 'LICENSE'))).toBe(true);
    const release = readFileSync(join(runtime, 'release'), 'utf8');
    for (const m of manifest.modules) expect(release).toContain(m);
    expect(release).not.toContain('jdk.compiler'); // aucun outil de développement livré
  });
});

describe('formats:accdb:import et formats:mpp:import sans Java installé sur le poste', () => {
  it('Access : le lecteur est disponible et lit une vraie base ACCDB avec le seul runtime livré', async (context) => {
    requireComponent(context, resolve('build', 'access'));
    hideInstalledJava();
    const status = await accessStatus(true);
    expect(status.state).toBe('available');
    expect(status.runtime?.path).toBe(exe);
    const bytes = readFileSync(resolve('tests/fixtures/imports/access/V2010.accdb'));
    const { result } = await readAccess(bytes, '.accdb', { sheet: 'Actions' });
    expect(JSON.stringify(result)).toContain('Actions');
  });

  it('.mpp : le lecteur est disponible et lit un vrai planning avec le seul runtime livré', async (context) => {
    requireComponent(context, resolve('build', 'mpp'));
    const sample = resolve('build', 'mpp-echantillons', 'mpp14relations.mpp');
    if (!existsSync(sample)) context.skip('Échantillons .mpp non préparés (node scripts/prepare-mpp.mjs --echantillons)');
    hideInstalledJava();
    const status = await mppStatus({}, true);
    expect(status.state).toBe('available');
    const { result } = await readMpp(readFileSync(sample), 100, {});
    expect(result.tasks.length).toBeGreaterThan(0);
  });
});
