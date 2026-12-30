/**
 * D-1311 — ouvrir un autre Espace de travail depuis celui qui est ouvert : un mot de passe à demander ou faux est dit AVANT de fermer
 * l'espace en cours. Avant, l'espace se fermait d'abord ; la fenêtre qui devait demander le mot de passe disparaissait avec lui et
 * « Ouvrir l'Espace de travail restauré » ramenait à l'accueil sans un mot. L'espace restauré partage la clé de l'espace ouvert.
 */
import { mkdirSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { BackendApp } from '../../src/backend/app/backend-app';
import { removeTreeSync } from '../../src/backend/util/files';

const PW = 'mot-de-passe-espace-QA';
const roots: string[] = [];
const apps: BackendApp[] = [];

afterEach(() => {
  for (const a of apps.splice(0)) a.dispose();
  for (const r of roots.splice(0)) removeTreeSync(r);
});

async function banc(opts: { remember?: boolean; copy?: boolean } = {}) {
  const r = mkdtempSync(join(tmpdir(), 'pos-d1311-'));
  roots.push(r);
  mkdirSync(join(r, 'sorties'));
  const app = new BackendApp({ rememberWithoutProtection: true, settingsDir: join(r, 'reglages'), appName: 'Project OS', appVersion: '0.0.0-test', platform: process.platform, desktop: false, defaultWorkspacesDir: join(r, 'espaces'), defaultUserName: 'Testeur', keyCipher: null });
  apps.push(app);
  const premier = join(r, 'espaces', 'Premier');
  const restaure = join(r, 'espaces', 'Restauré');
  await app.call('workspace.create', { directory: premier, name: 'Premier', password: PW, ...(opts.remember ? { rememberOnStation: true } : {}) });
  await app.call('projects.create', { name: 'Projet gardé', methodKey: 'builtin.simple' });
  const fichier = join(r, 'sorties', 'copie.posbackup');
  await app.call('backup.create', { destination: fichier, password: 'mot-de-passe-sauvegarde' });
  await app.call('backup.restore', { path: fichier, directory: restaure, password: 'mot-de-passe-sauvegarde', ...(opts.copy === false ? {} : { copy: { name: 'Restauré' } }) });
  const ouvert = async () => resolve((await app.call('workspace.current'))?.directory ?? 'aucun');
  return { app, premier: resolve(premier), restaure: resolve(restaure), ouvert };
}

describe('D-1311 : ouvrir l’espace restauré depuis l’espace ouvert', () => {
  it('sans mot de passe : demandé, et l’espace en cours reste ouvert ; avec lui, l’espace restauré s’ouvre', async () => {
    for (const copy of [true, false]) {
      const { app, premier, restaure, ouvert } = await banc({ copy });
      await expect(app.call('workspace.open', { directory: restaure })).rejects.toMatchObject({ code: 'WORKSPACE_KEY_NEEDED', details: { wrongPassword: false, passwordSet: true } });
      expect(await ouvert()).toBe(premier);
      expect((await app.call('projects.list', {})).length).toBe(1);
      await app.call('workspace.open', { directory: restaure, password: PW });
      expect(await ouvert()).toBe(restaure);
    }
  });

  it('mot de passe faux : refusé et compté, l’espace en cours reste ouvert', async () => {
    const { app, premier, restaure, ouvert } = await banc();
    let attente: unknown;
    for (let i = 0; i < 12 && attente === undefined; i += 1) {
      const e = await app.call('workspace.open', { directory: restaure, password: 'un-autre-mot-de-passe' }).then(() => null, (x: unknown) => x as { code: string; details: { wrongPassword?: boolean; retryAfterMs?: number } });
      expect(e?.code).toBe('WORKSPACE_KEY_NEEDED');
      expect(await ouvert()).toBe(premier);
      attente = e?.details.retryAfterMs;
    }
    expect(attente, 'le délai croissant après plusieurs essais manqués doit rester actif').toBeGreaterThan(0);
  });

  it('clé écrite sur ce poste : l’espace restauré s’ouvre sans rien demander', async () => {
    const { app, restaure, ouvert } = await banc({ remember: true });
    await app.call('workspace.open', { directory: restaure });
    expect(await ouvert()).toBe(restaure);
  });

  it('après un refus, fermer l’espace en cours ne laisse pas l’espace restauré ouvrable sans mot de passe', async () => {
    const { app, premier, restaure } = await banc();
    await expect(app.call('workspace.open', { directory: restaure })).rejects.toMatchObject({ code: 'WORKSPACE_KEY_NEEDED' });
    await app.call('workspace.close');
    for (const directory of [restaure, premier]) await expect(app.call('workspace.open', { directory })).rejects.toMatchObject({ code: 'WORKSPACE_KEY_NEEDED' });
  });
});
