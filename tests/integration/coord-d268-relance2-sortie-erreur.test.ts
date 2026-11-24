/**
 * COORD-FUITES-D268, relance 2, point D14 (demande BAO-8-D14 ; règle des fuites de D-267) contre le vrai serveur — la ligne de
 * la sortie d'erreur du processus (`console.error`, « [api] … ») écrite pour une erreur traduite en `INTERNAL` ne porte plus le
 * message de l'erreur d'origine ni sa pile (ils peuvent citer un nom, un taux, un chemin) : seulement ce que porte le journal
 * technique (`logInternal`) — le code `INTERNAL`, la méthode, le code système éventuel.
 */
import { join } from 'node:path';
import { inspect } from 'node:util';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { PosError } from '../../src/core/contracts/errors';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv | undefined;
afterEach(() => {
  vi.restoreAllMocks();
  env?.cleanup();
  env = undefined;
});

async function app(): Promise<BackendApp> {
  env = testEnv();
  const a = env.makeApp();
  await a.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Espace' });
  return a;
}
/** Tout ce que la sortie d'erreur a reçu, rendu comme le fait `console.error` (une erreur y est écrite avec son message et sa pile). */
const written = (spy: { mock: { calls: unknown[][] } }) => spy.mock.calls.map((args) => args.map((x) => (typeof x === 'string' ? x : inspect(x))).join(' '));
const breakHandler = (a: BackendApp, method: string, error: () => unknown) => a.registerHandlers({ [method]: async () => Promise.reject(error()) } as never, { override: true });

describe('D14 — sortie d’erreur d’une erreur `INTERNAL` : ni message ni pile', () => {
  it('panne d’un gestionnaire (« panne Marie Durand 450 ») : la ligne dit « [api] », la méthode et INTERNAL, rien de l’erreur', async () => {
    const a = await app();
    const spy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    breakHandler(a, 'people.list', () => new Error('panne Marie Durand 450'));
    await expect(a.call('people.list')).rejects.toMatchObject({ code: 'INTERNAL', message: 'Erreur interne inattendue. L’opération n’a pas été enregistrée.' });
    const lines = written(spy);
    expect(lines).toEqual(['[api] people.list : INTERNAL']);
    expect(lines.join('\n')).not.toMatch(/panne|Marie|Durand|450|\n\s+at /);
  }, 60_000);

  it('erreur du système (code `ENOSPC`, chemin dans le message) : le code système passe, jamais le chemin', async () => {
    const a = await app();
    const spy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    breakHandler(a, 'people.list', () => Object.assign(new Error("ENOSPC: no space left on device, write 'C:\\Users\\marie.durand\\secret.xlsx'"), { code: 'ENOSPC' }));
    await expect(a.call('people.list')).rejects.toMatchObject({ code: 'INTERNAL', details: { systemCode: 'ENOSPC' } });
    const lines = written(spy);
    expect(lines).toEqual(['[api] people.list : INTERNAL (ENOSPC)']);
    expect(lines.join('\n')).not.toMatch(/marie|secret|no space|\n\s+at /);
  }, 60_000);

  it('valeur levée qui n’est pas une erreur (texte, objet) : rien n’en sort non plus', async () => {
    const a = await app();
    const spy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    breakHandler(a, 'people.list', () => 'taux de Paul Petit : 300');
    await expect(a.call('people.list')).rejects.toMatchObject({ code: 'INTERNAL' });
    breakHandler(a, 'people.list', () => ({ personne: 'Paul Petit', taux: 300 }));
    await expect(a.call('people.list')).rejects.toMatchObject({ code: 'INTERNAL' });
    expect(written(spy)).toEqual(['[api] people.list : INTERNAL', '[api] people.list : INTERNAL']);
  }, 60_000);

  it('témoin : un refus explicite (`PosError`) n’écrit rien à la sortie d’erreur', async () => {
    const a = await app();
    const spy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    breakHandler(a, 'people.list', () => new PosError('VALIDATION', 'Nom attendu.'));
    await expect(a.call('people.list')).rejects.toMatchObject({ code: 'VALIDATION', message: 'Nom attendu.' });
    expect(written(spy)).toEqual([]);
  }, 60_000);
});
