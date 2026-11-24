/**
 * COORD-FUITES-D268, relance 4, points m3 et m4 (D14 ; règle des fuites de D-267) contre le vrai serveur.
 * - m3 : les quatre autres lignes « [api] … » de la sortie d'erreur (revalidation des droits, contrôle d'accès, filtrage des
 *   droits, fin d'opération) ne portent ni le message ni la pile de l'erreur d'origine — une panne y est provoquée dans chaque
 *   étape du vrai dispatcher de l'application.
 * - m4 : le code système d'une erreur n'est écrit sur la sortie d'erreur que s'il a la forme d'un code (même filtre que le
 *   journal technique) ; un `code` qui porte un nom, un chemin ou une phrase n'y part pas.
 */
import { join } from 'node:path';
import { inspect } from 'node:util';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ApiDispatcher } from '../../src/backend/api/dispatcher';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv | undefined;
afterEach(() => {
  vi.restoreAllMocks();
  env?.cleanup();
  env = undefined;
});

async function app(): Promise<{ a: BackendApp; dispatcher: ApiDispatcher }> {
  env = testEnv();
  const a = env.makeApp();
  await a.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Espace' });
  return { a, dispatcher: (a as unknown as { dispatcher: ApiDispatcher }).dispatcher };
}
const written = (spy: { mock: { calls: unknown[][] } }) => spy.mock.calls.map((args) => args.map((x) => (typeof x === 'string' ? x : inspect(x))).join(' '));
const SECRET = /panne|Marie|Durand|450|\n\s+at /;
const failure = () => new Error('panne Marie Durand 450');
const silence = () => vi.spyOn(console, 'error').mockImplementation(() => undefined);

describe('m3 — les quatre autres lignes « [api] … » : ni message ni pile de l’erreur d’origine', () => {
  it('contrôle d’accès en panne : refus INTERNAL, ligne « [api] contrôle d’accès <méthode> : INTERNAL »', async () => {
    const { a, dispatcher } = await app();
    dispatcher.setGuards([() => Promise.reject(failure())]);
    const spy = silence();
    await expect(a.call('people.list')).rejects.toMatchObject({ code: 'INTERNAL', message: 'Le contrôle des droits a échoué : l’opération est refusée.' });
    expect(written(spy)).toEqual(["[api] contrôle d'accès people.list : INTERNAL"]);
    expect(written(spy).join('\n')).not.toMatch(SECRET);
  }, 60_000);

  it('filtrage des droits en panne : refus INTERNAL, ligne « [api] filtrage des droits <méthode> : INTERNAL »', async () => {
    const { a, dispatcher } = await app();
    dispatcher.setResultFilters([() => Promise.reject(failure())]);
    const spy = silence();
    await expect(a.call('people.list')).rejects.toMatchObject({ code: 'INTERNAL', message: 'Le contrôle des droits a échoué : l’opération est refusée.' });
    expect(written(spy)).toEqual(['[api] filtrage des droits people.list : INTERNAL']);
    expect(written(spy).join('\n')).not.toMatch(SECRET);
  }, 60_000);

  it('revalidation des droits en panne (`checkAccess`) : refus INTERNAL, ligne « [api] revalidation des droits <méthode> : INTERNAL »', async () => {
    const { dispatcher } = await app();
    dispatcher.setGuards([() => Promise.reject(failure())]);
    const spy = silence();
    await expect(dispatcher.checkAccess('people.list', undefined)).rejects.toMatchObject({ code: 'INTERNAL', message: 'Le contrôle des droits a échoué : l’opération est refusée.' });
    expect(written(spy)).toEqual(['[api] revalidation des droits people.list : INTERNAL']);
    expect(written(spy).join('\n')).not.toMatch(SECRET);
  }, 60_000);

  it('fin d’opération en panne : l’écriture réussit, ligne « [api] fin d’opération <méthode> : INTERNAL »', async () => {
    const { a, dispatcher } = await app();
    dispatcher.setOperationEnd(() => {
      throw failure();
    });
    const spy = silence();
    const project = await a.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' });
    expect(project.name).toBe('Alpha');
    expect(written(spy)).toEqual(["[api] fin d'opération projects.create : INTERNAL"]);
    expect(written(spy).join('\n')).not.toMatch(SECRET);
  }, 60_000);
});

describe('m4 — code système à la sortie d’erreur : seulement s’il a la forme d’un code', () => {
  const broken = async (code: unknown) => {
    const { a } = await app();
    a.registerHandlers({ 'people.list': async () => Promise.reject(Object.assign(failure(), { code })) } as never, { override: true });
    const spy = silence();
    await expect(a.call('people.list')).rejects.toMatchObject({ code: 'INTERNAL' });
    return written(spy);
  };

  it.each(['Marie Durand 450', "C:\\Users\\marie.durand\\secret.xlsx", 'enospc', 'E', `E${'X'.repeat(41)}`, 'ENOSPC\n    at secret (C:\\x.js:1:1)'])('code « %s » : non écrit', async (code) => {
    expect(await broken(code)).toEqual(['[api] people.list : INTERNAL']);
  }, 60_000);

  it.each(['ENOSPC', 'SQLITE_BUSY', 'ERR_FS_CP_EINVAL'])('témoin : code « %s » écrit', async (code) => {
    expect(await broken(code)).toEqual([`[api] people.list : INTERNAL (${code})`]);
  }, 60_000);

  it('les autres lignes « [api] … » appliquent le même filtre', async () => {
    const { a, dispatcher } = await app();
    dispatcher.setGuards([() => Promise.reject(Object.assign(failure(), { code: 'Marie Durand 450' }))]);
    const spy = silence();
    await expect(a.call('people.list')).rejects.toMatchObject({ code: 'INTERNAL' });
    expect(written(spy)).toEqual(["[api] contrôle d'accès people.list : INTERNAL"]);
  }, 60_000);
});
