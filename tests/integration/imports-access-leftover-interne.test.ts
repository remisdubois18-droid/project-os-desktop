/**
 * Import Access (UC-06) : dossier de travail de la lecture resté ET erreur qui n'est pas une `PosError` (erreur SQLite,
 * disque) à l'exécution ou à l'aperçu, par l'API réelle (`app.call`). Relecture croisée du 2026-10-16, constat
 * « retraits », vérifié avant correction par un essai jetable : la personne recevait seulement « Erreur interne
 * inattendue. L’opération n’a pas été enregistrée. », l'avertissement (copie de sa base dans le dossier temporaire)
 * n'allait que sur la console d'un poste sans journal.
 *
 * Contrat éprouvé, celui de `runInWorkDirectory` (util/files.ts) : aucun dossier n'est laissé sans avertissement montré
 * à la personne. L'erreur passe par la traduction de la frontière de l'API (`toErrorData`), inchangée : `IMMUTABLE` et
 * `CONFLICT` (« valeur déjà utilisée ») restent traduits, toute autre erreur devient `INTERNAL` avec le seul code
 * système en détail ; le message est suivi de l'avertissement ; l'erreur d'origine reste au journal du poste (`cause`).
 *
 * Pannes injectées : retrait du dossier de lecture refusé (EPERM sur `fs.promises.rm`, reprises épuisées, comme
 * tests/integration/imports-access-leftover.test.ts) ; erreur levée par l'exécution (`executePrepared`) ou l'analyse de
 * l'aperçu (`analyse`), méthodes privées remplacées pour l'essai. La lecture Access, elle, est réelle : composant Access
 * et Java 21 requis (`npm run prepare:access`, ou PROJECT_OS_ACCESS_DIR) ; absents, essais ignorés avec leur motif
 * (PROJECT_OS_REQUIRE_ACCESS=1 : échec).
 */
import { afterAll, afterEach, beforeEach, describe, expect, it, vi, type MockInstance, type TestContext } from 'vitest';
import { existsSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const fault = vi.hoisted(() => ({ remaining: 0, pattern: /project-os-access-(?!probe-)/ }));
vi.mock('node:fs/promises', async (importOriginal) => {
  const real = await importOriginal<typeof import('node:fs/promises')>();
  const rm: typeof real.rm = async (path, options) => {
    const text = String(path);
    if (fault.pattern.test(text) && fault.remaining > 0) {
      fault.remaining--;
      throw Object.assign(new Error(`EPERM: operation not permitted, unlink '${text}'`), { code: 'EPERM', syscall: 'unlink' });
    }
    return real.rm(path, options);
  };
  return { ...real, default: { ...real, rm }, rm };
});

import type { BackendApp } from '../../src/backend/app/backend-app';
import { ImportService } from '../../src/backend/modules/imports/service';
import { removeTreeSync } from '../../src/backend/util/files';
import { pilotageSimpleMethod } from '../fixtures/example-methods';
import { testEnv, type TestEnv } from '../helpers/backend';

function requireAccessComponent(context: TestContext): void {
  const configured = process.env.PROJECT_OS_ACCESS_DIR;
  if (existsSync(join(configured ? resolve(configured) : resolve('build/access'), 'component.json'))) return;
  const where = configured ? 'PROJECT_OS_ACCESS_DIR' : 'build/access';
  if (process.env.PROJECT_OS_REQUIRE_ACCESS === '1') throw new Error(`PROJECT_OS_REQUIRE_ACCESS=1 : composant Access exigé mais non préparé (component.json absent de ${where}). Lancez npm run prepare:access avec un JDK 21.`);
  context.skip(`Composant Access non préparé sur ce poste (component.json absent de ${where} ; npm run prepare:access, JDK 21) : essai Access non exécuté, rien n’est prouvé`);
}

const READ = /^project-os-access-(?!probe-)/;
const left = () => readdirSync(tmpdir()).filter((name) => READ.test(name));
const removeLeftovers = () => {
  for (const name of left()) removeTreeSync(join(tmpdir(), name));
};
const READ_LEFTOVER = 'Le dossier de travail temporaire de la lecture Access n’a pas pu être supprimé : il contient une copie de la base.';
const INTERNAL_MESSAGE = 'Erreur interne inattendue. L’opération n’a pas été enregistrée.';

/** Erreurs qui ne sont pas des `PosError`, et leur traduction par la frontière de l'API (`toErrorData`). */
const CASES = [
  {
    label: 'erreur SQLite (disque plein, DATA-N06)',
    error: () => Object.assign(new Error('database or disk is full'), { name: 'SqliteError', code: 'SQLITE_FULL' }),
    code: 'STORAGE',
    message: 'L’opération n’a pas été enregistrée. Le disque de l’Espace de travail est plein : libérez de la place, puis réessayez.',
    details: { systemCode: 'SQLITE_FULL' },
  },
  {
    label: 'erreur SQLite imprévue',
    error: () => Object.assign(new Error('database or disk is full'), { name: 'SqliteError', code: 'SQLITE_MISUSE' }),
    code: 'INTERNAL',
    message: INTERNAL_MESSAGE,
    details: { systemCode: 'SQLITE_MISUSE' },
  },
  {
    label: 'contrainte d’unicité',
    error: () => Object.assign(new Error('UNIQUE constraint failed: items.id'), { name: 'SqliteError', code: 'SQLITE_CONSTRAINT_UNIQUE' }),
    code: 'CONFLICT',
    message: 'Cette valeur est déjà utilisée.',
    details: { message: 'UNIQUE constraint failed: items.id' },
  },
  {
    label: 'donnée figée (déclencheur IMMUTABLE)',
    error: () => Object.assign(new Error('IMMUTABLE: version figée'), { name: 'SqliteError', code: 'SQLITE_CONSTRAINT_TRIGGER' }),
    code: 'IMMUTABLE',
    message: 'Cette donnée est figée et ne peut pas être modifiée.',
    details: { message: 'IMMUTABLE: version figée' },
  },
] as const;

let env: TestEnv, app: BackendApp, projectId: string, journal: MockInstance<typeof console.error>;
const params = () => ({ target: { projectId }, typeKey: 'action', sourcePath: resolve('tests/fixtures/imports/access/V2010.accdb'), settings: { sheet: 'Actions', mapping: ['title', '', '', '', '', '', ''] } });
const failure = (p: Promise<unknown>) => p.then(() => null, (e: unknown) => e as { code: string; message: string; details?: unknown });
/** Méthode privée du service remplacée pour l'essai : lève `error`. */
const throwFrom = (method: 'executePrepared' | 'analyse', error: Error) =>
  vi.spyOn(ImportService.prototype as unknown as Record<typeof method, () => never>, method).mockImplementation(() => {
    throw error;
  });
/** L'erreur d'origine est-elle parvenue au journal du poste (`console.error` de la frontière, en `cause`) ? */
const journalHolds = (original: Error) =>
  journal.mock.calls.some((args) => args.some((a) => a === original || (a instanceof Error && (a as { cause?: unknown }).cause === original)));

beforeEach(async (context) => {
  requireAccessComponent(context);
  fault.remaining = 0;
  removeLeftovers();
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Access fictif' });
  await app.call('methods.importDefinition', { definition: pilotageSimpleMethod() });
  projectId = (await app.call('projects.create', { name: 'Tables Access', methodKey: pilotageSimpleMethod().key })).id;
  journal = vi.spyOn(console, 'error').mockImplementation(() => undefined);
});
afterEach(() => {
  vi.restoreAllMocks();
  env?.cleanup();
  fault.remaining = 0;
});
afterAll(removeLeftovers);

describe('import Access : dossier de lecture resté et erreur qui n’est pas une PosError, avertissement toujours montré', () => {
  it.each(CASES)('exécution, $label : $code de la frontière, message suivi de l’avertissement, dossier resté', async (c) => {
    const original = c.error();
    throwFrom('executePrepared', original);
    fault.remaining = 1000;
    const err = await failure(app.call('imports.execute', { ...params(), fingerprint: 'essai' }));
    expect(err).toMatchObject({ code: c.code, details: c.details });
    expect(err!.message.startsWith(`${c.message} `)).toBe(true);
    expect(err!.message).toContain(READ_LEFTOVER);
    if (c.code === 'INTERNAL' || c.code === 'STORAGE') {
      expect(err!.message, 'message natif jamais montré').not.toContain('database or disk is full');
      // COORD-FUITES-D268, relance 2, D14 : la sortie d'erreur ne porte plus le message ni la pile d'une erreur INTERNAL.
      expect(journalHolds(original), 'erreur d’origine absente de la sortie d’erreur (D14)').toBe(false);
    }
    expect(left()).toHaveLength(1);
    expect(await app.call('items.list', { projectId })).toEqual([]);
  }, 90_000);

  it('aperçu, erreur de l’analyse qui n’est pas une PosError : INTERNAL suivi de l’avertissement, code système seul en détail', async () => {
    const original = Object.assign(new Error('disk I/O error'), { name: 'SqliteError', code: 'SQLITE_NOMEM' });
    throwFrom('analyse', original);
    fault.remaining = 1000;
    const err = await failure(app.call('imports.preview', params()));
    expect(err).toMatchObject({ code: 'INTERNAL', details: { systemCode: 'SQLITE_NOMEM' } });
    expect(err!.message.startsWith(`${INTERNAL_MESSAGE} `)).toBe(true);
    expect(err!.message).toContain(READ_LEFTOVER);
    expect(err!.message).not.toContain('disk I/O error');
    // COORD-FUITES-D268, relance 2, D14 : la sortie d'erreur ne porte plus le message ni la pile d'une erreur INTERNAL.
    expect(journalHolds(original)).toBe(false);
    expect(left()).toHaveLength(1);
  }, 90_000);

  it.each(CASES)('témoin sans dossier resté, $label : traduction de la frontière inchangée, aucun avertissement', async (c) => {
    throwFrom('executePrepared', c.error());
    const err = await failure(app.call('imports.execute', { ...params(), fingerprint: 'essai' }));
    expect({ code: err!.code, message: err!.message, details: err!.details }).toEqual({ code: c.code, message: c.message, details: c.details });
    expect(left()).toEqual([]);
  }, 90_000);
});
