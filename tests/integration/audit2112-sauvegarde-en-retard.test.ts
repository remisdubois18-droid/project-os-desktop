/**
 * Audit du 21/12/2026, FSE-02 : la sauvegarde programmée manquée (application ou espace fermés à l'heure prévue) est dite
 * en tête de l'écran, avec l'âge de la dernière sauvegarde réussie, puis rattrapée au passage suivant. Partie locale réelle,
 * horloge injectée, vrai coffre et vrai dossier de destination.
 */
import { mkdirSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { MemorySecretStore } from '../../src/backend/app/secrets';
import { VaultManager } from '../../src/backend/app/vault';
import { MISSED_AFTER_MS, runScheduleTick } from '../../src/backend/modules/backup/schedule';
import { SCHEDULE_DIR, SCHEDULE_FILE } from '../../src/backend/modules/backup/schedule-store';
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

const WEEKLY = { kind: 'weekly', day: 5, time: '12:00' } as const;
const copies = (dest: string) => readdirSync(dest).filter((n) => n.endsWith('.posbackup'));
const stationFile = () => JSON.parse(readFileSync(join(env.settingsDir, SCHEDULE_DIR, SCHEDULE_FILE), 'utf8')) as { version: number; workspaces: Record<string, Record<string, unknown>> };
type Setup = Awaited<ReturnType<typeof setup>>;
/** Réglage refait depuis l'écran : mot de passe laissé vide, le coffre garde l'actuel. */
const again = (c: Setup, over: Record<string, unknown> = {}) => c.app.call('backup.scheduleSet', { destination: c.dest, rhythm: DAILY, keep: 9, ...over } as never);
const noOperation = (c: Setup) => expect.poll(async () => c.app.call('backup.progress'), { timeout: 20_000 }).toBeNull();

describe('V-04 : un réglage enregistré ne fait jamais disparaître un retard', () => {
  it('nombre de copies changé pendant un retard : la sauvegarde se fait aussitôt, avec le nouveau réglage', async () => {
    const c = await setup(true);
    c.clock.t = new Date(2026, 9, 6, 18, 0, 0).getTime();
    expect((await c.app.call('backup.freshness')).missed).toMatchObject({ automatic: true });
    await again(c);
    await expect.poll(() => copies(c.dest).length, { timeout: 20_000 }).toBe(1);
    await noOperation(c);
    expect(await c.app.call('backup.scheduleGet')).toMatchObject({ settings: { keep: 9 }, due: false, lastError: null, lastSuccessAt: new Date(c.clock.t).toISOString() });
    expect((await c.app.call('backup.freshness')).missed).toBeUndefined();
    // Une seule copie : le passage suivant du minuteur ne la refait pas.
    expect(await runScheduleTick(c.app)).toBe('idle');
    expect(copies(c.dest)).toHaveLength(1);
  });

  it('réglage refait pendant le rattrapage : refusé avec la raison, une seule sauvegarde, comptée', async () => {
    const c = await setup(true);
    c.clock.t = new Date(2026, 9, 6, 18, 0, 0).getTime();
    await again(c);
    await expect.poll(async () => (await c.app.call('backup.progress'))?.scheduled, { timeout: 10_000, interval: 5 }).toBe(true);
    await expect(again(c, { keep: 8 })).rejects.toMatchObject({ code: 'CONFLICT', message: expect.stringContaining('Une sauvegarde programmée est en cours') });
    await noOperation(c);
    expect(await c.app.call('backup.scheduleGet')).toMatchObject({ settings: { keep: 9 }, due: false, lastSuccessAt: new Date(c.clock.t).toISOString() });
    await again(c, { keep: 8 });
    await noOperation(c);
    expect(await runScheduleTick(c.app)).toBe('idle');
    expect(copies(c.dest)).toHaveLength(1);
    expect(Object.values(stationFile().workspaces)[0]!.files).toHaveLength(1);
  });

  it('premier réglage, ou réglage refait sans retard : rien ne se lance', async () => {
    const c = await setup(true);
    expect(copies(c.dest)).toEqual([]);
    await again(c);
    await noOperation(c);
    expect(await runScheduleTick(c.app)).toBe('idle');
    expect(copies(c.dest)).toEqual([]);
    expect((await c.app.call('backup.freshness')).missed).toBeUndefined();
  });

  it('rien ne se lance seul hors de l’application de bureau : le retard reste dit, même en passant à chaque semaine', async () => {
    const c = await setup(false);
    // Copie réussie le mardi ; échéance du mercredi manquée ; le jeudi matin, passage à « chaque vendredi ».
    c.clock.t = new Date(2026, 9, 6, 12, 5, 0).getTime();
    expect(await runScheduleTick(c.app)).toBe('ran');
    c.clock.t = new Date(2026, 9, 8, 9, 0, 0).getTime();
    const slotAt = new Date(2026, 9, 7, 12, 0, 0).toISOString();
    expect((await c.app.call('backup.freshness')).missed).toMatchObject({ slotAt });
    await again(c, { rhythm: WEEKLY });
    expect((await c.app.call('backup.freshness')).missed).toMatchObject({ slotAt });
    expect((await c.app.call('backup.scheduleGet')).due).toBe(true);
    // Un second enregistrement ne l'efface pas non plus.
    c.clock.t += MIN;
    await again(c, { rhythm: WEEKLY, keep: 8 });
    expect((await c.app.call('backup.freshness')).missed).toMatchObject({ slotAt });
    expect(await runScheduleTick(c.app)).toBe('ran');
    expect((await c.app.call('backup.freshness')).missed).toBeUndefined();
    expect(copies(c.dest)).toHaveLength(2);
    // Retard rattrapé : le fichier du poste revient au format d'avant, sans trace du retard.
    expect(stationFile().version).toBe(1);
    expect(Object.values(stationFile().workspaces)[0]).not.toHaveProperty('lateSlotAt');
    expect(await runScheduleTick(c.app)).toBe('idle');
  });

  it('série d’échecs : un changement du nombre de copies ne l’oublie pas ; un autre dossier repart de zéro, retard gardé', async () => {
    const c = await setup(false);
    c.clock.t = new Date(2026, 9, 6, 12, 30, 0).getTime();
    rmSync(c.dest, { recursive: true, force: true });
    expect(await runScheduleTick(c.app)).toBe('ran');
    c.clock.t += 40 * MIN;
    expect(await runScheduleTick(c.app)).toBe('ran');
    const failedAt = new Date(c.clock.t).toISOString();
    mkdirSync(c.dest);
    c.clock.t += MIN;
    await again(c);
    expect(await c.app.call('backup.scheduleGet')).toMatchObject({ failureStreak: 2, lastAttemptAt: failedAt, lastError: { kind: 'destination' } });
    expect((await c.app.call('backup.freshness')).missed).toMatchObject({ blockedMessage: expect.stringContaining('La dernière tentative a échoué') });
    // Autre dossier : la cause de l'échec ne vaut plus, mais la sauvegarde reste en retard et se fait au passage suivant.
    const other = join(env.root, 'autre-cle');
    mkdirSync(other);
    await again(c, { destination: other });
    expect(await c.app.call('backup.scheduleGet')).toMatchObject({ failureStreak: 0, lastError: null, due: true });
    expect((await c.app.call('backup.freshness')).missed).toMatchObject({ slotAt: new Date(2026, 9, 6, 12, 0, 0).toISOString() });
    expect(await runScheduleTick(c.app)).toBe('ran');
    expect(copies(other)).toHaveLength(1);
    expect((await c.app.call('backup.freshness')).missed).toBeUndefined();
  });

  it('passage hebdomadaire déjà couvert, rattrapage en échec : le retard et sa cause restent dits, la reprise se fait', async () => {
    const c = await setup(false);
    c.clock.t = new Date(2026, 9, 6, 12, 5, 0).getTime();
    expect(await runScheduleTick(c.app)).toBe('ran');
    c.clock.t = new Date(2026, 9, 8, 9, 0, 0).getTime();
    await again(c, { rhythm: WEEKLY });
    // Clé retirée : le passage échoue, alors que la dernière copie est postérieure au vendredi précédent.
    rmSync(c.dest, { recursive: true, force: true });
    expect(await runScheduleTick(c.app)).toBe('ran');
    expect((await c.app.call('backup.freshness')).missed).toMatchObject({ slotAt: new Date(2026, 9, 7, 12, 0, 0).toISOString(), blockedMessage: expect.stringContaining('introuvable') });
    expect(await runScheduleTick(c.app)).toBe('idle');
    mkdirSync(c.dest);
    c.clock.t += 31 * MIN;
    expect(await runScheduleTick(c.app)).toBe('ran');
    expect(copies(c.dest)).toHaveLength(1);
    expect((await c.app.call('backup.freshness')).missed).toBeUndefined();
  });

  it('annulation voulue puis réglage refait : pas de retard inventé', async () => {
    const c = await setup(false);
    c.clock.t = new Date(2026, 9, 6, 12, 30, 0).getTime();
    const file = join(env.settingsDir, SCHEDULE_DIR, SCHEDULE_FILE);
    const data = stationFile();
    for (const e of Object.values(data.workspaces)) e.lastAttemptAt = new Date(c.clock.t).toISOString();
    const { writeFileSync } = await import('node:fs');
    writeFileSync(file, JSON.stringify(data));
    c.clock.t += MIN;
    await again(c);
    expect(await c.app.call('backup.scheduleGet')).toMatchObject({ due: false });
    expect((await c.app.call('backup.freshness')).missed).toBeUndefined();
  });
});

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
