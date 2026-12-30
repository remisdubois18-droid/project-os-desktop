/**
 * EP-14 (US-048, audit du 2026-12-11) — rappels quotidiens application « fermée », application assemblée (Electron réel, doubles de
 * développement : la notification et l'inscription au démarrage sont écrites dans des fichiers, jamais adressées au système).
 *
 * Critère d'acceptation : « un rappel d'échéance est notifié le jour J à 9 h, application lancée en arrière-plan ». Ici : lancement
 * caché (`--background`, celui de l'ouverture de session Windows), dernier espace rouvert sans fenêtre, horloge de l'écran posée à
 * 8 h 59 : rien ; 9 h : la notification (nombres seulement). Puis : la croix cache la fenêtre au lieu de quitter (message une seule
 * fois), « Fichier > Quitter » quitte, la case coupée à l'écran retire l'inscription au démarrage et la croix ferme de nouveau.
 */
import { expect, test, type ElectronApplication, type Page } from '@playwright/test';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { addDays } from '../../src/core/domain/dates';
import { isoToday, launch, reglerRappels, sandbox, type Sandbox } from './app';

// Les doubles sont des aiguillages de développement, ignorés par l'application installée (SEC-A-1).
const EMPAQUETE = !!process.env.PROJECT_OS_E2E_EXECUTABLE;
const MOTIF = 'doubles de notification et d’inscription ignorés par l’application installée';

async function api<T>(page: Page, method: string, params?: unknown): Promise<T> {
  return page.evaluate(
    async ({ method, params }) => {
      const b = (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs;
      const r = await b.invoke(method as never, params as never);
      if (!r.ok) throw new Error(`${method} : ${r.error.message}`);
      return r.data as unknown;
    },
    { method, params },
  ) as Promise<T>;
}

const lines = (file: string) => (existsSync(file) ? readFileSync(file, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l) as Record<string, unknown>) : []);
const settingsFile = (s: Sandbox) => join(s.userData, 'settings.json');
const settingsOf = (s: Sandbox) => JSON.parse(readFileSync(settingsFile(s), 'utf8')) as Record<string, unknown>;
const visible = (app: ElectronApplication) => app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]?.isVisible() ?? null);

/** Espace et projet avec une action en retard de 3 jours ; notification coupée pendant la préparation (aucun jour inscrit). */
async function prepare(s: Sandbox): Promise<void> {
  const { app, page } = await launch(s);
  await reglerRappels(page, { enabled: false });
  await page.getByLabel('Nom de l’Espace de travail').fill('Rappels');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Rappels'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Rappels');
  const p = await api<{ id: string }>(page, 'projects.create', { name: 'Projet rappels', methodKey: 'builtin.simple', fields: {} });
  await api(page, 'items.create', { projectId: p.id, typeKey: 'action', title: 'Relancer le fournisseur', fields: { echeance: addDays(isoToday(), -3) } });
  await app.close();
}

async function launchWithFakes(s: Sandbox, args: string[] = []) {
  process.env.PROJECT_OS_FAKE_NOTIFICATION = join(s.root, 'notifications.jsonl');
  process.env.PROJECT_OS_FAKE_LOGIN_ITEM = join(s.root, 'login.jsonl');
  try {
    return await launch(s, { args });
  } finally {
    delete process.env.PROJECT_OS_FAKE_NOTIFICATION;
    delete process.env.PROJECT_OS_FAKE_LOGIN_ITEM;
  }
}

test('lancement à l’ouverture de session : fenêtre cachée, espace rouvert, rien à 8 h 59, la notification à 9 h', async () => {
  test.skip(EMPAQUETE, MOTIF);
  test.setTimeout(180_000);
  const s = sandbox();
  await prepare(s);
  const notifications = join(s.root, 'notifications.jsonl');

  const { app, page } = await launchWithFakes(s, ['--background']);
  // Inscription au démarrage de la session (réglage par défaut), avec l'argument du lancement caché.
  await expect.poll(() => lines(join(s.root, 'login.jsonl'))).toEqual([{ openAtLogin: true, args: ['--background'] }]);
  // Le dernier espace est rouvert sans montrer la fenêtre.
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Rappels', { timeout: 30_000 });
  expect(await visible(app)).toBe(false);

  // Horloge de l'écran : aujourd'hui, 8 h 50 (heure locale), écran rechargé (comme au matin du jour J), PUIS notification
  // rallumée, et horloge arrêtée à 8 h 59 pile. Deux rouges intermittents sur une machine GitHub plus lente : (1) le
  // rechargement durait plus de 30 s réelles et l'horloge, qui avançait encore, passait 9 h avant le contrôle « rien à
  // 8 h 59 » ; (2) rallumée avant le rechargement, la notification pouvait accepter un tour de l'écran précédent, lancé à
  // l'heure réelle (après 9 h) avant la pose de l'horloge (hypothèse, non reproduite sur ce poste) : rallumée seulement
  // dans l'écran rechargé, sous l'horloge posée, aucun tour antérieur ne peut plus aboutir.
  const [y, m, d] = isoToday().split('-').map(Number) as [number, number, number];
  await page.clock.install({ time: new Date(y, m - 1, d, 8, 50, 0) });
  await page.reload();
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Rappels', { timeout: 30_000 });
  await expect(page.getByTestId('reminders-button')).toHaveAccessibleName('Rappels du jour : 1', { timeout: 20_000 });
  await reglerRappels(page, { enabled: true });
  expect(settingsOf(s)).toMatchObject({ reminderFrequency: 'daily', reminderHour: 9, backgroundMode: true });
  await page.clock.pauseAt(new Date(y, m - 1, d, 8, 59, 0));
  await page.clock.runFor(30_000);
  await page.waitForTimeout(2_000); // attente voulue : vérification négative : rien à 8 h 59
  expect(lines(notifications)).toEqual([]); // 8 h 59 : rien

  await page.clock.runFor(60_000); // 9 h 00
  await expect.poll(() => lines(notifications), { timeout: 20_000 }).toEqual([{ title: 'Project OS', body: '1 élément en retard' }]);
  expect(JSON.stringify(lines(notifications))).not.toContain('fournisseur'); // nombres seulement
  expect(await visible(app)).toBe(false); // toujours sans fenêtre

  // Une seule fois par jour : les minutes suivantes n'en émettent pas d'autre.
  await page.clock.runFor(5 * 60_000);
  await page.waitForTimeout(2_000); // attente voulue : vérification négative : une seule notification par jour
  expect(lines(notifications)).toHaveLength(1);
  await app.close();
});

test('la croix cache la fenêtre (message une fois), « Quitter » quitte ; case coupée : inscription retirée, la croix ferme', async () => {
  test.skip(EMPAQUETE, MOTIF);
  test.setTimeout(180_000);
  const s = sandbox();
  await prepare(s);
  const notifications = join(s.root, 'notifications.jsonl');
  // Jour déjà notifié : seules les lignes de l'arrière-plan entrent dans le fichier.
  writeFileSync(settingsFile(s), JSON.stringify({ ...settingsOf(s), desktopReminders: false }));

  let { app, page } = await launchWithFakes(s);
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Rappels', { timeout: 30_000 });
  expect(await visible(app)).toBe(true);
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]!.close());
  await expect.poll(() => visible(app)).toBe(false);
  await expect.poll(() => lines(notifications)).toEqual([
    { title: 'Project OS', body: 'Project OS reste ouvert dans la zone de notification pour vos rappels. Pour le quitter : clic droit sur son icône, puis « Quitter Project OS ».' },
  ]);
  // Réglage écrit par la partie locale (processus séparé), parfois après la notification (recette Windows du 2026-12-16).
  await expect.poll(() => settingsOf(s).backgroundNoticeShown).toBe(true);
  // Relancer l'application (seconde instance) montre la fenêtre cachée.
  await app.evaluate(({ app: a }) => a.emit('second-instance', {}, []));
  await expect.poll(() => visible(app)).toBe(true);
  // Cachée une seconde fois : plus de message.
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]!.close());
  await expect.poll(() => visible(app)).toBe(false);
  await page.waitForTimeout(1_000); // attente voulue : vérification négative : pas de second message
  expect(lines(notifications)).toHaveLength(1);

  // « Fichier > Quitter » : la fenêtre est montrée puis fermée, l'application s'arrête.
  const closed = app.waitForEvent('close');
  await app.evaluate(({ Menu }) => {
    const quit = Menu.getApplicationMenu()?.items[0]?.submenu?.items.find((i) => i.label === 'Quitter');
    quit?.click();
  });
  await closed;

  // Case coupée à l'écran : inscription au démarrage retirée, la croix ferme l'application.
  ({ app, page } = await launchWithFakes(s));
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Rappels', { timeout: 30_000 });
  await page.getByTestId('reminders-button').click();
  const settings = page.getByTestId('reminders-settings');
  const box = settings.getByLabel('Garder Project OS dans la zone de notification et le lancer à l’ouverture de session Windows');
  await expect(box).toBeChecked();
  await expect(settings.getByLabel('Heure du rappel quotidien')).toHaveValue('9');
  await box.uncheck();
  await expect.poll(() => settingsOf(s).backgroundMode).toBe(false);
  await expect.poll(() => lines(join(s.root, 'login.jsonl')).at(-1)).toEqual({ openAtLogin: false, args: ['--background'] });
  await expect(settings).toContainText('Les rappels ne s’affichent que lorsque l’application est ouverte.');
  const closedAgain = app.waitForEvent('close');
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]!.close());
  await closedAgain;
});
