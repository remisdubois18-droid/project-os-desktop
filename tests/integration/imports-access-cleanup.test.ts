/**
 * Retrait des dossiers de travail du lecteur Access : témoin (`project-os-access-probe-*` : copies du composant et bases
 * témoins fictives) et lecture (`project-os-access-*` : copie de la base de la personne, copies du composant, résultats).
 * Tous leurs fichiers privés sont écrits en 0o400, soit l'attribut lecture seule sous Windows.
 *
 * Même défaut probable que l'export XLSB (tests/unit/documents-xlsb-cleanup.test.ts), établi par lecture des sources et
 * non exécuté sous Windows : dans le processus principal (Node d'Electron, lié à libc++), `rmSync` ne lève pas
 * l'attribut lecture seule ; l'erreur du `finally` remplaçait alors l'état du lecteur (jamais « disponible ») ou la table
 * lue (« Erreur interne inattendue »). Panne injectée à la frontière du système de fichiers (`libcxx` : refus EPERM tant
 * que le dossier contient un fichier sans droit d'écriture ; `remaining` : refus passagers, sur `rmSync` comme sur `rm`).
 *
 * Composant réel et Java 21 requis, comme tests/integration/imports-access.test.ts (`npm run prepare:access`, ou
 * PROJECT_OS_ACCESS_DIR vers un composant préparé).
 */
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const fault = vi.hoisted(() => ({ remaining: 0, calls: 0, libcxx: 0, pattern: /project-os-access-/ }));
vi.mock('node:fs', async (importOriginal) => {
  const real = await importOriginal<typeof import('node:fs')>();
  const readOnlyInside = (path: string): boolean => {
    try { return (real.readdirSync(path, { recursive: true }) as string[]).some((name) => (real.statSync(`${path}/${name}`).mode & 0o200) === 0); }
    catch { return false; }
  };
  const rmSync: typeof real.rmSync = (path, options) => {
    const text = String(path);
    if (fault.pattern.test(text)) {
      if (fault.remaining > 0) { fault.remaining--; fault.calls++; throw Object.assign(new Error(`EPERM, Permission denied: ${text}`), { code: 'EPERM', syscall: 'rm' }); }
      if (fault.libcxx && readOnlyInside(text)) { fault.libcxx++; throw Object.assign(new Error(`EPERM, Permission denied: ${text}`), { code: 'EPERM', syscall: 'rm' }); }
    }
    return real.rmSync(path, options);
  };
  return { ...real, default: { ...real, rmSync }, rmSync };
});
vi.mock('node:fs/promises', async (importOriginal) => {
  const real = await importOriginal<typeof import('node:fs/promises')>();
  const rm: typeof real.rm = async (path, options) => {
    const text = String(path);
    if (fault.pattern.test(text) && fault.remaining > 0) { fault.remaining--; fault.calls++; throw Object.assign(new Error(`EPERM: operation not permitted, unlink '${text}'`), { code: 'EPERM', syscall: 'unlink' }); }
    return real.rm(path, options);
  };
  return { ...real, default: { ...real, rm }, rm };
});

import type { BackendApp } from '../../src/backend/app/backend-app';
import { accessStatus, readAccess } from '../../src/backend/modules/imports/access';
import { PosError } from '../../src/core/contracts/errors';
import { pilotageSimpleMethod } from '../fixtures/example-methods';
import { testEnv, type TestEnv } from '../helpers/backend';

const PROBE = /project-os-access-probe-/, READ = /project-os-access-(?!probe-)/;
const fixture = (name: string) => readFileSync(resolve('tests/fixtures/imports/access', name));
const left = (pattern: RegExp) => readdirSync(tmpdir()).filter((name) => pattern.test(name));
const READ_LEFTOVER = 'Le dossier de travail temporaire de la lecture Access n’a pas pu être supprimé : il contient une copie de la base.';
const PROBE_LEFTOVER = 'Le dossier de travail temporaire du témoin Access n’a pas pu être supprimé (copies du composant et bases témoins fictives, aucune donnée de l’espace) : supprimez-le (';
const leftoverDiagnostic = { code: 'WORK_DIRECTORY_LEFT', severity: 'warning', message: expect.stringContaining(READ_LEFTOVER) };

beforeAll(async () => {
  const status = await accessStatus(true);
  expect(status.state, `Composant Access ou Java 21 absent (npm run prepare:access) : ${status.message}`).toBe('available');
}, 120_000);
beforeEach(async () => {
  Object.assign(fault, { remaining: 0, calls: 0, libcxx: 0, pattern: /project-os-access-/ });
  const { rmSync } = await vi.importActual<typeof import('node:fs')>('node:fs');
  for (const name of left(/^project-os-access-/)) rmSync(join(tmpdir(), name), { recursive: true, force: true });
});

describe('lecteur Access : témoin', () => {
  it('rmSync du processus principal sous Windows imité : lecteur disponible, sans avertissement, rien ne reste', async () => {
    Object.assign(fault, { libcxx: 1, pattern: PROBE });
    const status = await accessStatus(true);
    expect(status.state, status.message).toBe('available');
    expect(status.message).not.toContain('dossier de travail');
    expect(left(PROBE)).toEqual([]);
  }, 60_000);

  it('retrait impossible : les témoins relus restent acquis (disponible), avec un avertissement ; état mémorisé sans lui', async () => {
    Object.assign(fault, { remaining: 1000, pattern: PROBE });
    const status = await accessStatus(true);
    expect(status.state, status.message).toBe('available');
    expect(status.message).toMatch(/^Lecteur Access disponible : .*témoins MDB et ACCDB relus\. /);
    expect(status.message).toContain(PROBE_LEFTOVER);
    expect(left(PROBE)).toHaveLength(1);
    expect(status.message).toContain(left(PROBE)[0]);
    fault.remaining = 0;
    expect((await accessStatus()).message).not.toContain('dossier de travail');
  }, 60_000);
});

describe('lecteur Access : lecture d’une base', () => {
  it('rmSync du processus principal sous Windows imité : table lue, sans avertissement, rien ne reste', async () => {
    Object.assign(fault, { libcxx: 1, pattern: READ });
    const { result } = await readAccess(fixture('V2010.accdb'), '.accdb', { sheet: 'Actions' });
    expect(result.table).toBe('Actions');
    expect(result.rows).toHaveLength(3);
    expect(result.diagnostics).not.toContainEqual(expect.objectContaining({ code: 'WORK_DIRECTORY_LEFT' }));
    expect(left(READ)).toEqual([]);
  }, 60_000);

  it('verrou passager : repris, table lue sans avertissement', async () => {
    Object.assign(fault, { remaining: 2, pattern: READ });
    const { result } = await readAccess(fixture('V2003.mdb'), '.mdb', { sheet: 'Actions' });
    expect(result.rows).toHaveLength(3);
    expect(result.diagnostics).not.toContainEqual(expect.objectContaining({ code: 'WORK_DIRECTORY_LEFT' }));
    expect(fault.calls).toBe(2);
    expect(left(READ)).toEqual([]);
  }, 60_000);

  it('retrait impossible : table lue conservée, avertissement non bloquant au texte stable d’une lecture à l’autre', async () => {
    Object.assign(fault, { remaining: 1000, pattern: READ });
    const first = await readAccess(fixture('V2010.accdb'), '.accdb', { sheet: 'Actions' });
    expect(first.result.rows).toHaveLength(3);
    expect(first.result.diagnostics).toContainEqual({ ...leftoverDiagnostic, table: 'Actions' });
    expect(left(READ)).toHaveLength(1);
    const second = await readAccess(fixture('V2010.accdb'), '.accdb', { sheet: 'Actions' });
    // Texte sans le nom aléatoire du dossier : l'empreinte de l'aperçu (diagnostics compris) reste la même.
    expect(second.result.diagnostics).toEqual(first.result.diagnostics);
    expect(left(READ)).toHaveLength(2);
  }, 60_000);

  it('refus de la lecture (table externe) et retrait impossible : refus d’origine conservé, suivi de l’avertissement', async () => {
    Object.assign(fault, { remaining: 1000, pattern: READ });
    const error = await readAccess(fixture('V2010.accdb'), '.accdb', { sheet: 'Source externe' }).then(() => null, (e: unknown) => e);
    expect(PosError.is(error)).toBe(true);
    expect(error).toMatchObject({ code: 'VALIDATION' });
    expect((error as PosError).message.startsWith('Aucune table locale sélectionnable dans cette base Access ; les tables externes ne sont pas ouvertes. ')).toBe(true);
    expect((error as PosError).message).toContain(READ_LEFTOVER);
    expect(left(READ)).toHaveLength(1);
  }, 60_000);
});

describe('aperçu d’import par l’API', () => {
  let env: TestEnv, app: BackendApp;
  beforeEach(async () => {
    env = testEnv(); app = env.makeApp();
    await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Access fictif' });
    await app.call('methods.importDefinition', { definition: pilotageSimpleMethod() });
  });
  afterEach(() => { env.cleanup(); });

  it('retrait impossible : l’avertissement figure parmi les diagnostics affichés, sans bloquer l’aperçu', async () => {
    const projectId = (await app.call('projects.create', { name: 'Tables Access', methodKey: pilotageSimpleMethod().key })).id;
    Object.assign(fault, { remaining: 1000, pattern: READ });
    const preview = await app.call('imports.preview', { target: { projectId }, typeKey: 'action', sourcePath: resolve('tests/fixtures/imports/access/V2010.accdb'), settings: { sheet: 'Actions', mapping: ['title', '', '', '', '', '', ''] } });
    expect(preview.problems).toEqual([]);
    expect(preview.source.access!.diagnostics).toContainEqual({ ...leftoverDiagnostic, table: 'Actions' });
    expect(left(READ)).toHaveLength(1);
  }, 60_000);
});
