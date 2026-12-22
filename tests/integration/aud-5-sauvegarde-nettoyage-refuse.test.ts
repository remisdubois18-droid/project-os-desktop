/**
 * AUD-5 : une sauvegarde déjà publiée n'est pas déclarée « échouée » parce que le retrait de son dossier de travail est refusé
 * (antivirus, fichier retenu : EPERM / EBUSY sous Windows). Panne injectée à la frontière du système de fichiers.
 */
import { mkdtempSync, rmSync as vraiRm, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { testEnv, type TestEnv } from '../helpers/backend';

const panne = vi.hoisted(() => ({ active: false, refus: 0 }));
vi.mock('node:fs', async (importOriginal) => {
  const real = await importOriginal<typeof import('node:fs')>();
  // Le dossier est retiré élément par élément (`removeTreeSync`) : le refus porte sur chacun.
  const refuser = (path: unknown): void => {
    if (!panne.active || !/\.posbackup-en-cours-|pos-controle-/.test(String(path))) return;
    panne.refus++;
    throw Object.assign(new Error(`EPERM, Permission denied: ${String(path)}`), { code: 'EPERM', syscall: 'rm', path: String(path) });
  };
  const rmSync: typeof real.rmSync = (path, options) => {
    if (options?.recursive) refuser(path);
    return real.rmSync(path, options);
  };
  const unlinkSync: typeof real.unlinkSync = (path) => {
    refuser(path);
    return real.unlinkSync(path);
  };
  const rmdirSync: typeof real.rmdirSync = (path, options) => {
    refuser(path);
    return real.rmdirSync(path, options);
  };
  return { ...real, rmSync, unlinkSync, rmdirSync };
});

let env: TestEnv;
afterEach(() => {
  panne.active = false;
  env?.cleanup();
});

describe('AUD-5 : retrait refusé du dossier de travail après publication', () => {
  it('la sauvegarde publiée est rendue, pas une erreur', async () => {
    env = testEnv();
    const app = env.makeApp();
    await app.call('workspace.create', { directory: join(env.root, 'espaces', 'e'), name: 'E' });
    const sorties = mkdtempSync(join(tmpdir(), 'pos-aud5-sortie-'));
    const destination = join(sorties, 'copie.posbackup');
    panne.active = true;
    let info: Awaited<ReturnType<typeof app.call<'backup.create'>>> | null = null;
    let erreur: unknown = null;
    try {
      info = await app.call('backup.create', { destination, password: 'mot-de-passe-de-test' });
    } catch (e) {
      erreur = e;
    }
    panne.active = false;
    expect(panne.refus).toBeGreaterThan(0);
    expect(existsSync(destination)).toBe(true);
    expect(erreur).toBeNull();
    expect(info).not.toBeNull();
    // Même refus au retrait du dossier de contrôle : le résultat de la vérification n'est pas remplacé par l'erreur système.
    panne.refus = 0;
    panne.active = true;
    let controle: unknown = null;
    let verifiee: unknown = null;
    try {
      verifiee = await app.call('backup.inspect', { path: destination, password: 'mot-de-passe-de-test' });
    } catch (e) {
      controle = e;
    }
    panne.active = false;
    expect(panne.refus).toBeGreaterThan(0);
    expect(controle).toBeNull();
    expect(verifiee).not.toBeNull();
    vraiRm(sorties, { recursive: true, force: true });
  });
});
