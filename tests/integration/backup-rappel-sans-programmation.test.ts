/**
 * D-371 (rouvre D-251 ; constat DATA-N03 de l'audit du 16/12/2026) — rappel de sauvegarde sans programmation, backend réel,
 * horloge injectée. Critères de la fiche B5 : proposition « Où garder une copie ? » à la création ; espace sans
 * programmation ni sauvegarde depuis 7 jours : rappel « jamais sauvegardé » ; une sauvegarde chiffrée faite à la main
 * l'éteint ; « Me le rappeler dans 30 jours » le masque 30 jours ; au-delà de 30 jours sans programmation après une
 * sauvegarde à la main : « dernière sauvegarde il y a N jours » ; programmation réglée : comportement de D-251 inchangé.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { MemorySecretStore } from '../../src/backend/app/secrets';
import { VaultManager } from '../../src/backend/app/vault';
import { REMINDER_FILE } from '../../src/backend/modules/backup/reminder';
import { SCHEDULE_DIR } from '../../src/backend/modules/backup/schedule-store';
import { testEnv, type TestEnv } from '../helpers/backend';

const PW = 'mot-de-passe-copie-secret-42';
const MIN = 60_000;
const DAY = 24 * 60 * MIN;

let env: TestEnv;
afterEach(() => env?.cleanup());

interface Ctx {
  app: BackendApp;
  clock: { t: number };
  dest: string;
}

async function setup(advance = 0): Promise<Ctx> {
  env = testEnv();
  const vault = new VaultManager({ settingsDir: env.settingsDir, osStore: new MemorySecretStore(true) });
  const clock = { t: new Date(2026, 9, 5, 13, 0, 0).getTime() + advance };
  const app = env.makeApp({ vault, clock: () => new Date(clock.t), desktop: false });
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Espace de test' });
  const dest = join(env.root, 'cle-usb');
  mkdirSync(dest, { recursive: true });
  clock.t -= advance;
  return { app, clock, dest };
}

const freshness = (c: Ctx) => c.app.call('backup.freshness');
const manual = (c: Ctx, name: string) => c.app.call('backup.create', { destination: join(env.root, `${name}.posbackup`), password: PW });

describe('proposition « Où garder une copie ? » (D-371)', () => {
  it('espace neuf : proposée, sans rappel ; « Plus tard » la retire, sur ce poste seulement', async () => {
    const c = await setup();
    expect(await freshness(c)).toEqual({ configured: false, lastSuccessAt: null, daysSince: null, thresholdDays: 7, stale: false, offer: true, unscheduled: null });
    expect(await c.app.call('backup.reminderAnswer', { answer: 'later' })).toMatchObject({ offer: false, unscheduled: null });
    expect(await freshness(c)).toMatchObject({ offer: false, unscheduled: null });
    // Réponse gardée par identifiant d'espace dans les réglages du poste : rien dans l'espace.
    const file = JSON.parse(readFileSync(join(env.settingsDir, SCHEDULE_DIR, REMINDER_FILE), 'utf8')) as { version: number; workspaces: Record<string, unknown> };
    const id = (await c.app.call('workspace.current'))!.id;
    expect(file).toMatchObject({ version: 1, workspaces: { [id]: { offerAnsweredAt: new Date(c.clock.t).toISOString() } } });
  });

  it('programmation réglée depuis la proposition : plus de proposition, rappel de D-251 inchangé', async () => {
    const c = await setup();
    await c.app.call('backup.scheduleSet', { destination: c.dest, rhythm: { kind: 'weekly', day: 5, time: '12:00' }, keep: null, password: PW });
    expect(await freshness(c)).toEqual({ configured: true, lastSuccessAt: null, daysSince: 0, thresholdDays: 7, stale: false, offer: false, unscheduled: null });
    c.clock.t += 8 * DAY;
    // Programmation réglée : seul « Sauvegarde ancienne » parle (aucun passage fait, desktop: false).
    expect(await freshness(c)).toMatchObject({ configured: true, stale: true, daysSince: 8, offer: false, unscheduled: null });
  });

  it('sauvegarde chiffrée faite à la main : la proposition disparaît, la sauvegarde est datée', async () => {
    const c = await setup();
    await manual(c, 'premiere');
    expect(await freshness(c)).toMatchObject({ offer: false, unscheduled: null, lastSuccessAt: new Date(c.clock.t).toISOString() });
  });

  it('la proposition ne dure que les 7 premiers jours, puis le rappel prend le relais', async () => {
    const c = await setup();
    c.clock.t += 7 * DAY - MIN;
    expect(await freshness(c)).toMatchObject({ offer: true, unscheduled: null });
    c.clock.t += MIN;
    expect(await freshness(c)).toMatchObject({ offer: false, unscheduled: { kind: 'never', days: 7 } });
  });
});

describe('rappel sans programmation (D-371)', () => {
  it('jamais sauvegardé après 7 jours, même après « Plus tard » ; éteint par une sauvegarde chiffrée faite à la main', async () => {
    const c = await setup();
    await c.app.call('backup.reminderAnswer', { answer: 'later' });
    c.clock.t += 6 * DAY;
    expect(await freshness(c)).toMatchObject({ unscheduled: null });
    c.clock.t += DAY;
    expect(await freshness(c)).toMatchObject({ configured: false, stale: false, offer: false, unscheduled: { kind: 'never', days: 7 } });
    c.clock.t += 113 * DAY;
    expect(await freshness(c)).toMatchObject({ unscheduled: { kind: 'never', days: 120 } });
    await manual(c, 'enfin');
    expect(await freshness(c)).toMatchObject({ unscheduled: null });
  });

  it('instantané en clair et export chiffré ne comptent pas', async () => {
    const c = await setup();
    c.clock.t += 8 * DAY;
    await c.app.call('backup.create', { destination: join(env.root, 'instantane.zip') });
    await c.app.call('backup.exportData', { destination: join(env.root, 'export.posexport'), password: PW } as never);
    expect(await freshness(c)).toMatchObject({ unscheduled: { kind: 'never', days: 8 } });
  });

  it('« Me le rappeler dans 30 jours » : masqué 30 jours, puis de retour', async () => {
    const c = await setup();
    c.clock.t += 8 * DAY;
    expect(await c.app.call('backup.reminderAnswer', { answer: 'snooze' })).toMatchObject({ unscheduled: null });
    c.clock.t += 30 * DAY - MIN;
    expect(await freshness(c)).toMatchObject({ unscheduled: null });
    c.clock.t += MIN;
    expect(await freshness(c)).toMatchObject({ unscheduled: { kind: 'never', days: 38 } });
  });

  it('report écrit pendant que l’horloge du poste avançait : ne fait pas taire le rappel au-delà de 30 jours', async () => {
    const c = await setup();
    c.clock.t += 400 * DAY;
    await c.app.call('backup.reminderAnswer', { answer: 'snooze' });
    c.clock.t -= 390 * DAY; // horloge remise à l'heure : 10 jours après la création
    expect(await freshness(c)).toMatchObject({ unscheduled: { kind: 'never', days: 10 } });
  });

  it('dernière sauvegarde faite à la main de plus de 30 jours : « il y a N jours », reportable', async () => {
    const c = await setup();
    await manual(c, 'unique');
    c.clock.t += 30 * DAY;
    expect(await freshness(c)).toMatchObject({ offer: false, unscheduled: null });
    c.clock.t += MIN;
    expect(await freshness(c)).toMatchObject({ unscheduled: { kind: 'old', days: 30 } });
    c.clock.t += 5 * DAY;
    expect(await freshness(c)).toMatchObject({ unscheduled: { kind: 'old', days: 35 } });
    await c.app.call('backup.reminderAnswer', { answer: 'snooze' });
    expect(await freshness(c)).toMatchObject({ unscheduled: null });
    c.clock.t += 30 * DAY;
    expect(await freshness(c)).toMatchObject({ unscheduled: { kind: 'old', days: 65 } });
    await manual(c, 'nouvelle');
    expect(await freshness(c)).toMatchObject({ unscheduled: null });
  });

  it('sauvegarde à la main datée au-delà de l’heure du poste : ignorée, le rappel reste', async () => {
    const c = await setup();
    c.clock.t += 30 * DAY;
    await manual(c, 'horloge-avancee');
    c.clock.t -= 22 * DAY;
    expect(await freshness(c)).toMatchObject({ unscheduled: { kind: 'never', days: 8 } });
  });

  it('fichier des réponses illisible : rien n’est bloqué, il vaut « aucune réponse » et se réécrit', async () => {
    const c = await setup();
    await c.app.call('backup.reminderAnswer', { answer: 'later' });
    const file = join(env.settingsDir, SCHEDULE_DIR, REMINDER_FILE);
    writeFileSync(file, '{ abîmé');
    expect(await freshness(c)).toMatchObject({ offer: true });
    await c.app.call('backup.reminderAnswer', { answer: 'later' });
    expect(await freshness(c)).toMatchObject({ offer: false });
    expect(JSON.parse(readFileSync(file, 'utf8'))).toMatchObject({ version: 1 });
  });

  it('autre espace du même poste : ses propres réponses', async () => {
    const c = await setup();
    await c.app.call('backup.reminderAnswer', { answer: 'later' });
    await c.app.call('workspace.create', { directory: join(env.workspacesDir, 'autre'), name: 'Autre Espace de travail' });
    expect(await freshness(c)).toMatchObject({ offer: true });
  });

  it('espace créé pendant que l’horloge du poste avançait : l’âge se compte depuis la première vue du poste', async () => {
    const c = await setup(400 * DAY);
    expect(await freshness(c)).toMatchObject({ offer: true, unscheduled: null });
    c.clock.t += 7 * DAY;
    expect(await freshness(c)).toMatchObject({ offer: false, unscheduled: { kind: 'never', days: 7 } });
  });

  it('une entrée abîmée du fichier des réponses ne fait pas perdre celles des autres espaces', async () => {
    const c = await setup();
    await c.app.call('backup.reminderAnswer', { answer: 'later' });
    const file = join(env.settingsDir, SCHEDULE_DIR, REMINDER_FILE);
    const id = (await c.app.call('workspace.current'))!.id;
    writeFileSync(file, JSON.stringify({ version: 1, workspaces: { [id]: { offerAnsweredAt: new Date(c.clock.t).toISOString() }, autre: { snoozedUntil: 42 } } }));
    expect(await freshness(c)).toMatchObject({ offer: false });
  });
});

describe('programmation et proposition (D-371)', () => {
  it('programmation réglée puis retirée : la proposition ne revient pas', async () => {
    const c = await setup();
    await c.app.call('backup.scheduleSet', { destination: c.dest, rhythm: { kind: 'weekly', day: 5, time: '12:00' }, keep: null, password: PW });
    await c.app.call('backup.scheduleClear');
    expect(await freshness(c)).toMatchObject({ configured: false, offer: false, unscheduled: null });
    c.clock.t += 7 * DAY;
    expect(await freshness(c)).toMatchObject({ unscheduled: { kind: 'never', days: 7 } });
  });
});

