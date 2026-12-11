/**
 * SAV-FINALISATION, T-D (SAV-1b-2 ; UC-03, REV-DE-2) — une sauvegarde est toujours chiffrée dans l'application de bureau.
 *
 * Un appel de premier niveau de `backup.create` sans mot de passe (celui que l'écran ou le pont peut faire) est refusé
 * (`VALIDATION`) dans l'application de bureau, quel que soit le nom du fichier, sans rien écrire (ni archive ni dossier
 * temporaire). Restent permis, comme avant : l'appel imbriqué de `hosting.createLocal` (archive d'état initial d'un point,
 * transport interne en clair « .zip ») et le processus du serveur commun (`desktop: false`). Avec un mot de passe, la
 * sauvegarde réussit.
 */
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { MemorySecretStore } from '../../src/backend/app/secrets';
import { stopAllLocalPoints } from '../../src/backend/modules/hosting';
import { PosError } from '../../src/core/contracts/errors';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv | null = null;

afterEach(async () => {
  await stopAllLocalPoints();
  env?.cleanup();
  env = null;
});

/** Erreur rendue par un appel (code et message), ou `null` s'il réussit. */
async function failure(p: Promise<unknown>): Promise<{ code: string; message: string } | null> {
  try {
    await p;
  } catch (e) {
    if (PosError.is(e)) return { code: e.code, message: e.message };
    return { code: `autre: ${String(e)}`, message: '' };
  }
  return null;
}

async function openApp(desktop: boolean, name = 'Camille'): Promise<{ app: BackendApp; root: string; out: string }> {
  env = testEnv();
  const root = env.root;
  const app = env.makeApp({ desktop, secrets: new MemorySecretStore(), settingsDir: join(root, `reglages-${name}`), defaultWorkspacesDir: join(root, 'espaces'), defaultUserName: name });
  await app.call('workspace.create', { directory: join(root, 'espaces', name), name: 'Espace' });
  const out = join(root, 'sorties');
  mkdirSync(out, { recursive: true });
  return { app, root, out };
}

describe('sauvegarde toujours chiffrée dans l’application de bureau (SAV-1b-2)', () => {
  it('bureau, appel direct sans mot de passe vers « x.zip » : VALIDATION, aucun fichier ni temporaire écrit', async () => {
    const { app, out } = await openApp(true);
    for (const name of ['x.zip', 'X.ZIP', 'sauvegarde.bak', 'sans-extension']) {
      const r = await failure(app.call('backup.create', { destination: join(out, name) }));
      expect(r?.code, name).toBe('VALIDATION');
      // En mots simples : ce qu'il faut faire (un mot de passe), sans terme technique.
      expect(r?.message).toMatch(/mot de passe/);
      expect(r?.message).not.toMatch(/depth|desktop|profondeur|premier niveau|imbriqu|SEC-01/i);
      expect(readdirSync(out), name).toEqual([]);
    }
    // Rien inscrit à l'historique de l'espace.
    expect((await app.call('history.list', { limit: 50 })).map((e) => e.action)).not.toContain('backup.created');
  });

  it('bureau, avec mot de passe : la sauvegarde réussit, chiffrée', async () => {
    const { app, out } = await openApp(true);
    const info = await app.call('backup.create', { destination: join(out, 'espace.posbackup'), password: 'mot-de-passe-d-essai' });
    expect(info.encrypted).toBe(true);
    expect(existsSync(join(out, 'espace.posbackup'))).toBe(true);
    expect(readdirSync(out)).toEqual(['espace.posbackup']);
  });

  it('hors application de bureau (processus du serveur commun, `desktop: false`) : l’archive en clair reste permise', async () => {
    const { app, out } = await openApp(false);
    const info = await app.call('backup.create', { destination: join(out, 'etat.zip') });
    expect(info.encrypted).toBe(false);
    expect(existsSync(join(out, 'etat.zip'))).toBe(true);
    // La règle « .posbackup = chiffré » n'est pas assouplie.
    expect((await failure(app.call('backup.create', { destination: join(out, 'etat.posbackup') })))?.code).toBe('VALIDATION');
  });

  describe('appel imbriqué : `hosting.createLocal` dans l’application de bureau', () => {
    let build: string;
    beforeAll(() => {
      // Même préparation que tests/integration/hosting.test.ts : point empaqueté hors de dist/.
      build = mkdtempSync(join(tmpdir(), 'pos-point-build-'));
      execFileSync(process.execPath, ['scripts/build-point.mjs', join(build, 'point')], { stdio: 'pipe' });
      process.env.POS_POINT_ENTRY = join(build, 'point', 'point.js');
    }, 120_000);
    afterAll(() => {
      delete process.env.POS_POINT_ENTRY;
      rmSync(build, { recursive: true, force: true });
    });

    it('produit toujours son archive d’état initial (« .zip » en clair, dans les réglages du poste)', async () => {
      const { app, root } = await openApp(true);
      await app.call('access.enableTeam', { confirm: true });
      const created = await app.call('hosting.createLocal', { directory: join(root, 'point') });
      expect(created.status.state).toBe('running');
      const archive = join(root, 'reglages-Camille', 'hosting', `etat-initial-${created.status.point!.pointId}.zip`);
      expect(existsSync(archive)).toBe(true);
      await app.call('hosting.stopLocal');
    });
  });
});
