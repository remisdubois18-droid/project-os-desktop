/**
 * Audit du 21/12/2026, FSE-02 : la sauvegarde programmée manquée (application ou espace fermés à l'heure prévue) est dite
 * en tête de l'écran, avec l'âge de la dernière sauvegarde réussie, puis rattrapée au passage suivant. Partie locale réelle,
 * horloge injectée, vrai coffre et vrai dossier de destination.
 */
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { MemorySecretStore } from '../../src/backend/app/secrets';
import { VaultManager } from '../../src/backend/app/vault';
import { MISSED_AFTER_MS, runScheduleTick } from '../../src/backend/modules/backup/schedule';
import { testEnv, type TestEnv } from '../helpers/backend';

const PW = 'mot-de-passe-retard-secret-42';
const DAILY = { kind: 'daily', time: '12:00' } as const;
const MIN = 60_000;
const DAY = 24 * 60 * MIN;

let env: TestEnv;
afterEach(() => env?.cleanup());

async function setup(desktop: boolean) {
  env = testEnv();
  const os = new MemorySecretStore(true);
  const vault = new VaultManager({ settingsDir: env.settingsDir, osStore: os });
  // Lundi 5 octobre 2026, 13 h : réglage après l'échéance de midi (qui ne compte donc pas).
  const clock = { t: new Date(2026, 9, 5, 13, 0, 0).getTime() };
  const app: BackendApp = env.makeApp({ vault, clock: () => new Date(clock.t), desktop });
  // SAP-07 (D-467) : l'application de bureau exige le mot de passe d'un nouvel espace ; clé gardée sur le poste pour que la
  // réouverture du minuteur ne le redemande pas (même réglage que backup-schedule-run.test.ts).
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Espace de test', ...(desktop ? { password: 'essai-chiffrement', rememberOnStation: true } : {}) });
  const dest = join(env.root, 'cle-usb');
  mkdirSync(dest, { recursive: true });
  await app.call('backup.scheduleSet', { destination: dest, rhythm: DAILY, keep: null, password: PW });
  return { app, clock, dest };
}

describe('FSE-02 : sauvegarde programmée en retard', () => {
  it('échéance manquée dite avec l’âge de la dernière sauvegarde, puis effacée par le rattrapage', async () => {
    const c = await setup(true);
    expect((await c.app.call('backup.freshness')).missed).toBeUndefined();

    // Mardi 12 h 05 : application ouverte, le minuteur va passer ; rien n'est encore dit.
    c.clock.t = new Date(2026, 9, 6, 12, 5, 0).getTime();
    expect((await c.app.call('backup.freshness')).missed).toBeUndefined();
    // Au-delà du délai du minuteur, l'échéance est manquée (application ou espace fermés).
    c.clock.t = new Date(2026, 9, 6, 12, 0, 0).getTime() + MISSED_AFTER_MS;
    expect(await c.app.call('backup.freshness')).toMatchObject({
      configured: true,
      lastSuccessAt: null,
      missed: { slotAt: new Date(2026, 9, 6, 12, 0, 0).toISOString(), automatic: true, blockedMessage: null },
    });

    // Rattrapage : une sauvegarde, puis plus rien en retard ; l'âge de la dernière sauvegarde repart de zéro.
    expect(await runScheduleTick(c.app)).toBe('ran');
    const after = await c.app.call('backup.freshness');
    expect(after.missed).toBeUndefined();
    expect(after).toMatchObject({ daysSince: 0, stale: false });
    expect(after.lastSuccessAt).not.toBeNull();

    // Trois jours fermés : une seule échéance manquée est dite (la dernière), avec l'âge de la copie.
    c.clock.t = new Date(2026, 9, 9, 18, 0, 0).getTime();
    expect(await c.app.call('backup.freshness')).toMatchObject({
      daysSince: 3,
      missed: { slotAt: new Date(2026, 9, 9, 12, 0, 0).toISOString(), automatic: true },
    });
    // Un rattrapage pour les trois échéances.
    expect(await runScheduleTick(c.app)).toBe('ran');
    expect(await runScheduleTick(c.app)).toBe('idle');
    expect((await c.app.call('backup.freshness')).missed).toBeUndefined();
  });

  it('rattrapage en échec : le bandeau reste, avec la cause, jusqu’à une sauvegarde réussie', async () => {
    const c = await setup(true);
    c.clock.t = new Date(2026, 9, 6, 12, 30, 0).getTime();
    expect((await c.app.call('backup.freshness')).missed).toMatchObject({ automatic: true });
    // Support débranché : le passage échoue (cause dite aussi dans la carte de la page Sauvegarde).
    const { mkdirSync: mk, rmSync } = await import('node:fs');
    rmSync(c.dest, { recursive: true, force: true });
    expect(await runScheduleTick(c.app)).toBe('ran');
    expect((await c.app.call('backup.scheduleGet')).lastError).not.toBeNull();
    // Le bandeau ne disparaît pas comme si la sauvegarde était faite : plus de promesse, la cause de l'échec.
    c.clock.t += 40 * MIN;
    expect((await c.app.call('backup.freshness')).missed).toMatchObject({
      slotAt: new Date(2026, 9, 6, 12, 0, 0).toISOString(),
      automatic: false,
      blockedMessage: expect.stringContaining('La dernière tentative a échoué : Le dossier des sauvegardes est introuvable'),
    });
    // Support rebranché : la nouvelle tentative réussit, plus rien en retard.
    mk(c.dest, { recursive: true });
    expect(await runScheduleTick(c.app)).toBe('ran');
    expect((await c.app.call('backup.freshness')).missed).toBeUndefined();
  });

  it('annulation voulue par la personne : rien n’est dit avant l’échéance suivante', async () => {
    const c = await setup(true);
    c.clock.t = new Date(2026, 9, 6, 12, 30, 0).getTime();
    // Tentative terminée sans erreur ni réussite (annulation par la personne), notée comme le fait le passage.
    const { readFileSync, writeFileSync } = await import('node:fs');
    const { SCHEDULE_DIR, SCHEDULE_FILE } = await import('../../src/backend/modules/backup/schedule-store');
    const file = join(env.settingsDir, SCHEDULE_DIR, SCHEDULE_FILE);
    const data = JSON.parse(readFileSync(file, 'utf8')) as { workspaces: Record<string, { lastAttemptAt: string | null }> };
    for (const e of Object.values(data.workspaces)) e.lastAttemptAt = new Date(c.clock.t).toISOString();
    writeFileSync(file, JSON.stringify(data));
    expect((await c.app.call('backup.freshness')).missed).toBeUndefined();
    c.clock.t += DAY;
    expect((await c.app.call('backup.freshness')).missed).toMatchObject({ slotAt: new Date(2026, 9, 7, 12, 0, 0).toISOString() });
  });

  it('hors de l’application de bureau : la raison est dite au lieu d’un rattrapage promis', async () => {
    const c = await setup(false);
    c.clock.t = new Date(2026, 9, 7, 9, 0, 0).getTime();
    const f = await c.app.call('backup.freshness');
    expect(f.missed).toMatchObject({ automatic: false, blockedMessage: expect.stringContaining('Sauvegarder maintenant') });
  });
});
